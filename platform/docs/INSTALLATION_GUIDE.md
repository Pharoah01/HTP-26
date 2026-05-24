# HackThePlanet — Production Installation Guide

Complete step-by-step guide for deploying the platform on AWS EC2 (Ubuntu 24.04 LTS).
Includes all known issues encountered during deployment and their fixes.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [EC2 Instance Setup](#ec2-instance-setup)
3. [Run the Setup Script](#run-the-setup-script)
4. [Deploy Application Code](#deploy-application-code)
5. [Configure Environment Variables](#configure-environment-variables)
6. [Database Setup & Migrations](#database-setup--migrations)
7. [Frontend Build](#frontend-build)
8. [Start the Application with PM2](#start-the-application-with-pm2)
9. [Seed the Database](#seed-the-database)
10. [SSL & Cloudflare Configuration](#ssl--cloudflare-configuration)
11. [Promote Super Admin](#promote-super-admin)
12. [Verify Deployment](#verify-deployment)
13. [Known Issues & Fixes](#known-issues--fixes)
14. [Maintenance Commands](#maintenance-commands)

---

## Prerequisites

- AWS EC2 instance: **t3.small** (2 vCPU, 2GB RAM) minimum
- OS: **Ubuntu 24.04 LTS**
- Domain: `hacktheplanet.in.net` pointed to EC2 via Cloudflare
- Cloudflare origin certificate (for SSL)
- SSH access to the instance

---

## EC2 Instance Setup

### 1. SSH into the instance

```bash
ssh -i your-key.pem ubuntu@<ec2-public-ip>
```

### 2. Clone the repository

```bash
sudo mkdir -p /app
sudo chown ubuntu:ubuntu /app
git clone <your-repo-url> /app
cd /app
```

---

## Run the Setup Script

The setup script (`infra/setup.sh`) is **idempotent** — safe to run multiple times.

```bash
cd /app/infra
sudo ./setup.sh
```

This installs and configures:
- Node.js 20 LTS
- PostgreSQL 16
- Redis 7
- Nginx (reverse proxy with rate limiting)
- PM2 (process manager)
- UFW firewall (ports 22, 80, 443)
- Fail2Ban

**Save the credentials** displayed at the end. They're also stored in `/app/.credentials`.

---

## Deploy Application Code

If you cloned directly to `/app`, the code is already there. Otherwise:

```bash
sudo cp -r ~/app/backend /app/backend
sudo cp -r ~/app/frontend /app/frontend
sudo chown -R htp:htp /app
```

Install dependencies:

```bash
cd /app/backend
npm ci --omit=dev

cd /app/frontend
npm ci
```

---

## Configure Environment Variables

### Backend `.env`

Create `/app/backend/.env`:

```bash
sudo -u htp tee /app/backend/.env > /dev/null <<'EOF'
# --- Server ---
PORT=3000
NODE_ENV=production
BACKEND_URL=https://hacktheplanet.in.net
FRONTEND_URL=https://hacktheplanet.in.net

# --- Database ---
DATABASE_URL=postgresql://htp_user:<DB_PASSWORD>@localhost:5432/hacktheplanet_prod

# --- Redis ---
REDIS_URL=redis://localhost:6379

# --- Auth ---
JWT_SECRET=<generate with: openssl rand -hex 64>
JWT_REFRESH_SECRET=<generate with: openssl rand -hex 64>
QR_SECRET=<generate with: openssl rand -hex 64>
COOKIE_SECRET=<generate with: openssl rand -hex 32>

# --- Google OAuth ---
GOOGLE_CLIENT_ID=<your-google-client-id>
GOOGLE_CLIENT_SECRET=<your-google-client-secret>

# --- Cloudflare Turnstile ---
TURNSTILE_SECRET_KEY=<your-turnstile-secret>

# --- Storage ---
UPLOAD_DIR=./uploads
SERVE_FRONTEND=false

# --- Logging ---
LOG_LEVEL=info

# --- Email (Gmail API) ---
GMAIL_CLIENT_ID=<your-gmail-client-id>
GMAIL_CLIENT_SECRET=<your-gmail-client-secret>
GMAIL_REFRESH_TOKEN=<your-gmail-refresh-token>
GMAIL_USER=<your-email@gmail.com>
EOF
```

### Frontend `.env`

Create `/app/frontend/.env`:

```bash
sudo -u htp tee /app/frontend/.env > /dev/null <<'EOF'
VITE_API_URL=https://hacktheplanet.in.net/api/v1
VITE_GOOGLE_CLIENT_ID=<your-google-client-id>
VITE_TURNSTILE_SITE_KEY=<your-turnstile-site-key>
EOF
```

### Important Notes on Passwords

- **Database password**: Must match what PostgreSQL has. If you set it manually:
  ```bash
  sudo -u postgres psql -c "ALTER USER htp_user WITH ENCRYPTED PASSWORD 'YourPassword';"
  ```
- **Redis**: The setup script disables auth (Redis only listens on localhost). Use `redis://localhost:6379`.
- **Avoid special characters** (`+`, `/`, `@`) in passwords used in URLs — they break URL parsing.

---

## Database Setup & Migrations

### Sync the database password

If the setup script generated a random password but you want to use your own:

```bash
sudo -u postgres psql -c "ALTER USER htp_user WITH ENCRYPTED PASSWORD 'YourChosenPassword';"
```

Update `DATABASE_URL` in `/app/backend/.env` to match.

### Run migrations

```bash
cd /app/backend
npx prisma generate
npx prisma migrate deploy
```

If you get `P1000: Authentication failed`:
- The password in `DATABASE_URL` doesn't match what PostgreSQL has
- Fix with the `ALTER USER` command above

---

## Frontend Build

Vite bakes environment variables at **build time**. Always rebuild after changing `.env`:

```bash
cd /app/frontend
npm run build
```

The built files go to `/app/frontend/dist/` and are served by Nginx.

---

## Start the Application with PM2

### The ecosystem config

The PM2 config is at `/app/ecosystem.config.cjs`:

```javascript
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
    max_memory_restart: '400M',
    restart_delay: 1000,
    max_restarts: 10,
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    error_file: '/app/backend/logs/pm2-error.log',
    out_file: '/app/backend/logs/pm2-out.log',
    merge_logs: true,
    kill_timeout: 5000,
    listen_timeout: 8000,
  }],
};
```

### Critical: `--env-file` flag

PM2 cluster mode does NOT reliably pass environment variables from `dotenv`. The `--env-file=/app/backend/.env` in `node_args` uses Node.js 20's native env file loading, which runs **before any JavaScript** — this is the only reliable method.

### Start the app

```bash
cd /app/backend
pm2 start /app/ecosystem.config.cjs --env production
pm2 save
pm2 logs htp-api --lines 10
```

### Verify

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{"status":"healthy","checks":{"database":true,"redis":true},...}
```

---

## Seed the Database

```bash
cd /app/backend
node --env-file=.env src/utils/seed.js
redis-cli FLUSHALL
```

This creates the 5 events. The `FLUSHALL` clears Redis cache so the API serves fresh data.

To update event data later, edit `src/utils/seed.js` and re-run — it uses `upsert` (matched by slug).

---

## SSL & Cloudflare Configuration

### Upload Cloudflare origin certificate

```bash
sudo nano /etc/ssl/cloudflare/origin.pem   # Paste certificate
sudo nano /etc/ssl/cloudflare/origin.key   # Paste private key
sudo chmod 600 /etc/ssl/cloudflare/origin.key
sudo systemctl restart nginx
```

### Cloudflare DNS settings

- A record: `hacktheplanet.in.net` → EC2 public IP
- Proxy status: **Proxied** (orange cloud)
- SSL/TLS mode: **Full (strict)**

---

## Promote Super Admin

After logging in with Google OAuth for the first time:

```bash
cd /app/backend
node --env-file=.env src/utils/promoteSuperAdmin.js your-email@gmail.com
```

Or via psql:

```sql
sudo -u postgres psql -d hacktheplanet_prod
UPDATE "User" SET "role"='SUPER_ADMIN' WHERE "email"='your-email@gmail.com';
```

**Note**: Column names are case-sensitive in PostgreSQL when quoted. Use `"htpId"` not `"htpid"`.

---

## Verify Deployment

```bash
# Backend health
curl http://localhost:3000/health

# Events API
curl http://localhost:3000/api/v1/events

# Nginx (from outside)
curl -I https://hacktheplanet.in.net

# PM2 status
pm2 status

# Logs
pm2 logs htp-api --lines 30
```

---

## Known Issues & Fixes

### 1. Setup script prompts "Overwrite?" for GPG key

**Cause**: Script didn't check if PostgreSQL GPG key already existed.
**Fix**: The updated `setup.sh` checks `if [[ ! -f /etc/apt/trusted.gpg.d/postgresql.gpg ]]` before importing.

### 2. `P1000: Authentication failed` on Prisma migrate

**Cause**: Multiple passwords floating around — setup script generates random passwords each run, `.env` has a different one, PostgreSQL has yet another from the first run.
**Fix**: Pick one password and sync everything:
```bash
sudo -u postgres psql -c "ALTER USER htp_user WITH ENCRYPTED PASSWORD 'YourPassword';"
# Update DATABASE_URL in /app/backend/.env to match
```

### 3. Special characters in passwords break DATABASE_URL

**Cause**: `+` and `/` in base64 passwords are URL-special characters.
**Fix**: Either URL-encode them (`+` → `%2B`, `/` → `%2F`) or use a password without special characters.

### 4. Redis `NOAUTH Authentication required`

**Cause**: Redis was configured with a password by the setup script, but the `.env` had a different password (or none).
**Fix**: Disable Redis auth entirely (it only listens on localhost anyway):
```bash
sudo sed -i 's/^requirepass/#requirepass/' /etc/redis/redis.conf.d/htp.conf
sudo sed -i 's/^requirepass/#requirepass/' /etc/redis/redis.conf
sudo systemctl restart redis-server
```
Use `REDIS_URL=redis://localhost:6379` in `.env`.

### 5. `TypeError: OAuth2Strategy requires a clientID option`

**Cause**: PM2 cluster mode doesn't load `.env` files via `dotenv`. The `process.cwd()` in cluster workers doesn't match the backend directory.
**Fix**: Use Node.js 20's native `--env-file` flag in PM2's `node_args`:
```javascript
node_args: '--max-old-space-size=512 --env-file=/app/backend/.env',
```
This loads env vars at the Node.js runtime level before any JavaScript executes.

### 6. PM2 shows old logs after restart

**Cause**: PM2 daemon caches processes. Old error logs persist across restarts.
**Fix**: 
```bash
pm2 flush          # Clear all logs
pm2 kill           # Kill daemon completely
pm2 start ...      # Fresh start
```

### 7. `chmod: Operation not permitted` on deploy.sh

**Cause**: Running as non-root user on a directory owned by another user.
**Fix**: Use `sudo chmod +x /app/deploy.sh` or the setup script now uses `sudo tee` + `sudo chmod`.

### 8. Events not showing on frontend after seeding

**Cause**: Redis cache serving stale (empty) data.
**Fix**: 
```bash
redis-cli FLUSHALL
```

### 9. Venue details not updating after admin edit

**Cause**: The events list API (`GET /events`) didn't include venue navigation fields (`building`, `floor`, `room`, etc.) in its `select`. When the edit form loaded, those fields appeared empty. Saving would overwrite them with `null`.
**Fix**: Added venue fields to the `select` in `events.list` controller:
```javascript
plusCode: true, building: true, floor: true, room: true,
venueInstructions: true, mapsUrl: true, reportingTime: true,
```

### 10. Frontend not reflecting `.env` changes

**Cause**: Vite bakes `VITE_*` env vars at build time, not runtime.
**Fix**: Rebuild frontend after any `.env` change:
```bash
cd /app/frontend && npm run build
```

---

## Maintenance Commands

### Restart application
```bash
pm2 restart htp-api
```

### View logs
```bash
pm2 logs htp-api --lines 50
```

### Clear Redis cache
```bash
redis-cli FLUSHALL
```

### Deploy updates
```bash
cd /app
git pull origin main
cd backend && npm ci --omit=dev
cd ../frontend && npm ci && npm run build
cd ../backend && npx prisma migrate deploy
pm2 restart htp-api
redis-cli FLUSHALL
```

### Database access
```bash
sudo -u postgres psql -d hacktheplanet_prod
```

### Backup database
```bash
sudo -u postgres pg_dump hacktheplanet_prod > backup_$(date +%Y%m%d).sql
```

### Check service status
```bash
pm2 status                          # App
sudo systemctl status postgresql    # Database
sudo systemctl status redis-server  # Cache
sudo systemctl status nginx         # Reverse proxy
```

### Update seed data
```bash
cd /app/backend
# Edit src/utils/seed.js with new values
node --env-file=.env src/utils/seed.js
redis-cli FLUSHALL
```

---

## Architecture Summary

```
Internet → Cloudflare (DNS + SSL) → EC2:443 (Nginx)
                                        ├── /api/v1/*  → localhost:3000 (PM2 cluster × 2)
                                        │                   ├── PostgreSQL 16 (localhost:5432)
                                        │                   └── Redis 7 (localhost:6379)
                                        └── /*         → /app/frontend/dist (static SPA)
```

| Component | Port | Config |
|-----------|------|--------|
| Nginx | 80, 443 | `/etc/nginx/sites-available/hacktheplanet` |
| Node.js API | 3000 | `/app/ecosystem.config.cjs` |
| PostgreSQL | 5432 | `/etc/postgresql/16/main/` |
| Redis | 6379 | `/etc/redis/redis.conf.d/htp.conf` |

---

## File Locations

| File | Purpose |
|------|---------|
| `/app/backend/.env` | Backend environment variables |
| `/app/frontend/.env` | Frontend build-time variables |
| `/app/ecosystem.config.cjs` | PM2 process configuration |
| `/app/deploy.sh` | One-command deploy script |
| `/app/.credentials` | Generated passwords (chmod 600) |
| `/etc/ssl/cloudflare/origin.pem` | SSL certificate |
| `/etc/ssl/cloudflare/origin.key` | SSL private key |
| `/etc/nginx/sites-available/hacktheplanet` | Nginx config |
| `/etc/redis/redis.conf.d/htp.conf` | Redis custom config |
| `/etc/fail2ban/jail.local` | Fail2Ban rules |
