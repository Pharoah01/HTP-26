#!/bin/bash
# ═══════════════════════════════════════════════════════════════════════════════
# HackThePlanet Platform — Production Setup Script (Idempotent)
# Target: Ubuntu 24.04 LTS on AWS EC2 (t3.small)
# Installs: Node.js 20, PostgreSQL 16, Redis 7, Nginx, PM2
# Configures: reverse proxy, SSL (Cloudflare origin), firewall, systemd services
#
# Safe to re-run — all steps check existing state before making changes.
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

cat << 'BANNER'

  ██╗  ██╗ █████╗  ██████╗██╗  ██╗    ████████╗██╗  ██╗███████╗
  ██║  ██║██╔══██╗██╔════╝██║ ██╔╝    ╚══██╔══╝██║  ██║██╔════╝
  ███████║███████║██║     █████╔╝        ██║   ███████║█████╗
  ██╔══██║██╔══██║██║     ██╔═██╗        ██║   ██╔══██║██╔══╝
  ██║  ██║██║  ██║╚██████╗██║  ██╗       ██║   ██║  ██║███████╗
  ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝╚═╝  ╚═╝       ╚═╝   ╚═╝  ╚═╝╚══════╝

  ██████╗ ██╗      █████╗ ███╗   ██╗███████╗████████╗
  ██╔══██╗██║     ██╔══██╗████╗  ██║██╔════╝╚══██╔══╝
  ██████╔╝██║     ███████║██╔██╗ ██║█████╗     ██║
  ██╔═══╝ ██║     ██╔══██║██║╚██╗██║██╔══╝     ██║
  ██║     ███████╗██║  ██║██║ ╚████║███████╗   ██║
  ╚═╝     ╚══════╝╚═╝  ╚═╝╚═╝  ╚═══╝╚══════╝   ╚═╝


  Author: Jaswanth

BANNER

# ─── Configuration ─────────────────────────────────────────────────────────────
APP_DIR="/app"
APP_USER="htp"
DB_NAME="hacktheplanet_prod"
DB_USER="htp_user"
DOMAIN="hacktheplanet.in.net"
CREDS_FILE="${APP_DIR}/.credentials"

echo "═══════════════════════════════════════════════════════════════"
echo "  HackThePlanet Platform — Production Setup"
echo "═══════════════════════════════════════════════════════════════"
echo ""
echo "  Domain:   ${DOMAIN}"
echo "  App Dir:  ${APP_DIR}"
echo "  DB:       ${DB_NAME}"
echo "  DB User:  ${DB_USER}"
echo ""
echo "═══════════════════════════════════════════════════════════════"
echo ""

# ─── Helper Functions ──────────────────────────────────────────────────────────
log() { echo "  ✓ $1"; }
skip() { echo "  → Already done: $1"; }

# Generate or reuse credentials
if [[ -f "${CREDS_FILE}" ]]; then
  echo "  Loading existing credentials from ${CREDS_FILE}..."
  source "${CREDS_FILE}"
else
  DB_PASS="$(openssl rand -base64 24)"
  REDIS_PASS="$(openssl rand -base64 24)"
fi

# ─── [1/10] System Update ─────────────────────────────────────────────────────
echo ""
echo "[1/10] Updating system packages..."
sudo apt-get update -qq
sudo apt-get upgrade -y -qq
sudo apt-get install -y -qq curl wget gnupg2 software-properties-common \
  build-essential git ufw fail2ban unzip lsb-release
log "System packages up to date"

# ─── [2/10] Create App User ──────────────────────────────────────────────────
echo ""
echo "[2/10] Creating application user..."
if id "${APP_USER}" &>/dev/null; then
  skip "User '${APP_USER}' exists"
else
  sudo useradd -m -s /bin/bash "${APP_USER}"
  log "Created user '${APP_USER}'"
fi

sudo mkdir -p "${APP_DIR}"
sudo chown "${APP_USER}:${APP_USER}" "${APP_DIR}"
log "App directory ${APP_DIR} ready"

# ─── [3/10] Node.js 20 LTS ───────────────────────────────────────────────────
echo ""
echo "[3/10] Installing Node.js 20 LTS..."
if command -v node &>/dev/null && node --version | grep -q "^v20"; then
  skip "Node.js $(node --version) already installed"
else
  # Add NodeSource repo only if not present
  if [[ ! -f /etc/apt/sources.list.d/nodesource.list ]]; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  fi
  sudo apt-get install -y -qq nodejs
  log "Installed Node.js $(node --version)"
fi

echo "  Node: $(node --version)"
echo "  npm:  $(npm --version)"

# Install PM2 globally if not present
if command -v pm2 &>/dev/null; then
  skip "PM2 already installed"
else
  sudo npm install -g pm2
  log "Installed PM2"
fi

# ─── [4/10] PostgreSQL 16 ─────────────────────────────────────────────────────
echo ""
echo "[4/10] Installing PostgreSQL 16..."

# Add PostgreSQL repo only if not already configured
if [[ ! -f /etc/apt/sources.list.d/pgdg.list ]]; then
  sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
  log "Added PostgreSQL APT repository"
else
  skip "PostgreSQL APT repository already configured"
fi

# Import GPG key only if not present
if [[ ! -f /etc/apt/trusted.gpg.d/postgresql.gpg ]]; then
  curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
  log "Imported PostgreSQL GPG key"
else
  skip "PostgreSQL GPG key already present"
fi

sudo apt-get update -qq
sudo apt-get install -y -qq postgresql-16 postgresql-contrib-16

# Ensure PostgreSQL is running
sudo systemctl enable postgresql
sudo systemctl start postgresql
log "PostgreSQL 16 running"

# Create database and user (idempotent)
echo "  Creating database and user..."
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE DATABASE ${DB_NAME};"

if sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
  # User exists — ensure password matches current credentials
  sudo -u postgres psql -c "ALTER USER ${DB_USER} WITH ENCRYPTED PASSWORD '${DB_PASS}';" 2>/dev/null
else
  sudo -u postgres psql -c "CREATE USER ${DB_USER} WITH ENCRYPTED PASSWORD '${DB_PASS}';"
fi

sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};" 2>/dev/null || true
sudo -u postgres psql -c "ALTER DATABASE ${DB_NAME} OWNER TO ${DB_USER};" 2>/dev/null || true
sudo -u postgres psql -d "${DB_NAME}" -c "REVOKE ALL ON SCHEMA public FROM PUBLIC;" 2>/dev/null || true
sudo -u postgres psql -d "${DB_NAME}" -c "GRANT ALL ON SCHEMA public TO ${DB_USER};" 2>/dev/null || true
log "Database '${DB_NAME}' and user '${DB_USER}' ready"

# Harden pg_hba.conf — local connections use md5
if grep -q "local.*all.*all.*peer" /etc/postgresql/16/main/pg_hba.conf; then
  sudo sed -i "s/local   all             all                                     peer/local   all             all                                     md5/" \
    /etc/postgresql/16/main/pg_hba.conf
  sudo systemctl restart postgresql
  log "pg_hba.conf hardened to md5"
else
  skip "pg_hba.conf already configured"
fi

# ─── [5/10] Redis 7 ──────────────────────────────────────────────────────────
echo ""
echo "[5/10] Installing Redis 7..."
sudo apt-get install -y -qq redis-server

# Create config directory
sudo mkdir -p /etc/redis/redis.conf.d

# Write custom config (always overwrite to ensure correct settings)
sudo tee /etc/redis/redis.conf.d/htp.conf > /dev/null <<EOF
bind 127.0.0.1
requirepass ${REDIS_PASS}
maxmemory 256mb
maxmemory-policy allkeys-lru
protected-mode yes
tcp-keepalive 300
EOF

# Include custom config if not already included
if ! sudo grep -q "include /etc/redis/redis.conf.d/" /etc/redis/redis.conf 2>/dev/null; then
  echo "include /etc/redis/redis.conf.d/htp.conf" | sudo tee -a /etc/redis/redis.conf > /dev/null
  log "Added custom Redis config include"
else
  skip "Redis config include already present"
fi

sudo systemctl enable redis-server
sudo systemctl restart redis-server
log "Redis running with authentication"

# ─── [6/10] Nginx ─────────────────────────────────────────────────────────────
echo ""
echo "[6/10] Installing and configuring Nginx..."
sudo apt-get install -y -qq nginx
sudo systemctl enable nginx

# Create SSL directory for Cloudflare origin certificate
sudo mkdir -p /etc/ssl/cloudflare

# Nginx site config (always overwrite to keep in sync)
sudo tee /etc/nginx/sites-available/hacktheplanet > /dev/null <<'NGINX'
# Rate limiting zone
limit_req_zone $binary_remote_addr zone=api:10m rate=30r/s;
limit_req_zone $binary_remote_addr zone=auth:10m rate=5r/s;

server {
    listen 80;
    server_name hacktheplanet.in.net;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name hacktheplanet.in.net;

    # Cloudflare Origin Certificate
    ssl_certificate     /etc/ssl/cloudflare/origin.pem;
    ssl_certificate_key /etc/ssl/cloudflare/origin.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;

    # Security headers
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;

    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml;
    gzip_min_length 1000;

    # Client body size (for file uploads)
    client_max_body_size 10M;

    # API proxy
    location /api/v1/ {
        limit_req zone=api burst=50 nodelay;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection '';
        proxy_read_timeout 30s;
        proxy_send_timeout 30s;
    }

    # Auth endpoints (stricter rate limit)
    location /api/v1/auth/ {
        limit_req zone=auth burst=10 nodelay;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection '';
    }

    # SSE (Server-Sent Events) — no buffering
    location /api/v1/stream/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
        chunked_transfer_encoding on;
        add_header X-Accel-Buffering no;
    }

    # Frontend static files (SPA)
    location / {
        root /app/frontend/dist;
        try_files $uri $uri/ /index.html;

        # Cache static assets aggressively
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }
}
NGINX

# Enable site
sudo ln -sf /etc/nginx/sites-available/hacktheplanet /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

# Only test and restart if SSL certs exist, otherwise just validate syntax
if [[ -f /etc/ssl/cloudflare/origin.pem && -f /etc/ssl/cloudflare/origin.key ]]; then
  sudo nginx -t && sudo systemctl restart nginx
  log "Nginx configured and restarted with SSL"
else
  log "Nginx configured (SSL certs not yet uploaded — restart after adding them)"
fi

# ─── [7/10] Firewall (UFW) ───────────────────────────────────────────────────
echo ""
echo "[7/10] Configuring firewall..."
sudo ufw default deny incoming
sudo ufw default allow outgoing

# Add rules only if not already present
sudo ufw allow 22/tcp   2>/dev/null || true
sudo ufw allow 80/tcp   2>/dev/null || true
sudo ufw allow 443/tcp  2>/dev/null || true

# Enable without interactive prompt
echo "y" | sudo ufw enable 2>/dev/null || true
log "Firewall active (SSH, HTTP, HTTPS allowed)"

# ─── [8/10] Fail2Ban ─────────────────────────────────────────────────────────
echo ""
echo "[8/10] Configuring Fail2Ban..."
sudo tee /etc/fail2ban/jail.local > /dev/null <<EOF
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 5

[sshd]
enabled = true
port = ssh
filter = sshd
logpath = /var/log/auth.log
maxretry = 3

[nginx-limit-req]
enabled = true
port = http,https
filter = nginx-limit-req
logpath = /var/log/nginx/error.log
maxretry = 10
EOF

sudo systemctl enable fail2ban
sudo systemctl restart fail2ban
log "Fail2Ban configured"

# ─── [9/10] PM2 Ecosystem Config ─────────────────────────────────────────────
echo ""
echo "[9/10] Creating PM2 ecosystem config..."
sudo tee "${APP_DIR}/ecosystem.config.cjs" > /dev/null <<'PM2'
module.exports = {
  apps: [{
    name: 'htp-api',
    script: 'src/server.js',
    cwd: '/app/backend',
    instances: 2,
    exec_mode: 'cluster',
    node_args: '--max-old-space-size=512 --env-file=/app/backend/.env',
    env_production: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
    // Restart policies
    max_memory_restart: '400M',
    restart_delay: 1000,
    max_restarts: 10,
    // Logging
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    error_file: '/app/backend/logs/pm2-error.log',
    out_file: '/app/backend/logs/pm2-out.log',
    merge_logs: true,
    // Graceful shutdown
    kill_timeout: 5000,
    listen_timeout: 8000,
  }],
};
PM2
sudo chown "${APP_USER}:${APP_USER}" "${APP_DIR}/ecosystem.config.cjs"
log "PM2 ecosystem config written"

# PM2 startup (auto-start on reboot) — only if not already configured
if [[ ! -f /etc/systemd/system/pm2-${APP_USER}.service ]]; then
  sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u "${APP_USER}" --hp "/home/${APP_USER}"
  log "PM2 startup configured"
else
  skip "PM2 startup already configured"
fi

# ─── [10/10] Deploy Script ────────────────────────────────────────────────────
echo ""
echo "[10/10] Creating deploy helper script..."
sudo tee "${APP_DIR}/deploy.sh" > /dev/null <<'DEPLOY'
#!/bin/bash
set -euo pipefail

echo "═══ HackThePlanet Deploy ═══"
cd /app

# Pull latest code
echo "[1/5] Pulling latest code..."
git pull origin main

# Backend dependencies
echo "[2/5] Installing backend dependencies..."
cd backend
npm ci --omit=dev
cd ..

# Frontend build
echo "[3/5] Building frontend..."
cd frontend
npm ci
npm run build
cd ..

# Database migrations
echo "[4/5] Running database migrations..."
cd backend
npx prisma migrate deploy
cd ..

# Restart application
echo "[5/5] Restarting application..."
pm2 reload ecosystem.config.cjs --env production

echo "═══ Deploy complete ═══"
DEPLOY
sudo chmod +x "${APP_DIR}/deploy.sh"
sudo chown "${APP_USER}:${APP_USER}" "${APP_DIR}/deploy.sh"
log "Deploy script ready at ${APP_DIR}/deploy.sh"

# ─── Save Credentials ─────────────────────────────────────────────────────────
if [[ ! -f "${CREDS_FILE}" ]]; then
  sudo tee "${CREDS_FILE}" > /dev/null <<EOF
# HackThePlanet credentials — generated $(date -Iseconds)
# Keep this file secure. chmod 600.
DB_PASS="${DB_PASS}"
REDIS_PASS="${REDIS_PASS}"
EOF
  sudo chmod 600 "${CREDS_FILE}"
  sudo chown "${APP_USER}:${APP_USER}" "${CREDS_FILE}"
  log "Credentials saved to ${CREDS_FILE}"
fi

# ─── Output Summary ───────────────────────────────────────────────────────────
echo ""
echo "═══════════════════════════════════════════════════════════════"
echo "  SETUP COMPLETE"
echo "═══════════════════════════════════════════════════════════════"
echo ""
echo "  Database:"
echo "    Name:     ${DB_NAME}"
echo "    User:     ${DB_USER}"
echo "    Password: ${DB_PASS}"
echo "    URL:      postgresql://${DB_USER}:${DB_PASS}@localhost:5432/${DB_NAME}"
echo ""
echo "  Redis:"
echo "    Password: ${REDIS_PASS}"
echo "    URL:      redis://:${REDIS_PASS}@localhost:6379"
echo ""
echo "  Application:"
echo "    Directory: ${APP_DIR}"
echo "    User:      ${APP_USER}"
echo "    PM2 Config: ${APP_DIR}/ecosystem.config.cjs"
echo "    Deploy:     ${APP_DIR}/deploy.sh"
echo ""
echo "  ─── NEXT STEPS ───"
echo ""
echo "  1. Upload Cloudflare origin certificate:"
echo "     sudo nano /etc/ssl/cloudflare/origin.pem"
echo "     sudo nano /etc/ssl/cloudflare/origin.key"
echo "     sudo systemctl restart nginx"
echo ""
echo "  2. Clone your repo:"
echo "     sudo -u ${APP_USER} git clone <repo-url> ${APP_DIR}/."
echo ""
echo "  3. Create backend/.env with the credentials above"
echo ""
echo "  4. Run first deploy:"
echo "     sudo -u ${APP_USER} ${APP_DIR}/deploy.sh"
echo ""
echo "  5. Save PM2 process list:"
echo "     sudo -u ${APP_USER} pm2 save"
echo ""
echo "  6. Promote super admin:"
echo "     cd ${APP_DIR}/backend"
echo "     node src/utils/promoteSuperAdmin.js your-email@gmail.com"
echo ""
echo "═══════════════════════════════════════════════════════════════"
echo ""
echo "  Credentials also saved to: ${CREDS_FILE}"
echo "  (Re-running this script will reuse the same passwords)"
echo ""
echo "═══════════════════════════════════════════════════════════════"
