# Deployment Guide — HackThePlanet Platform

## Prerequisites
- AWS EC2: Ubuntu 22.04 LTS, t3.small minimum
- Node.js 20 LTS
- PostgreSQL 15
- Redis 7
- Nginx
- PM2
- Netlify account

---

## 1. EC2 Initial Setup

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install PostgreSQL 15
sudo apt install -y postgresql postgresql-contrib

# Install Redis
sudo apt install -y redis-server
sudo systemctl enable redis-server

# Install Nginx
sudo apt install -y nginx
sudo systemctl enable nginx

# Install PM2
sudo npm install -g pm2
pm2 startup systemd
```

---

## 2. PostgreSQL Setup

```bash
sudo -u postgres psql
CREATE DATABASE hacktheplanet_prod;
CREATE USER htp_user WITH ENCRYPTED PASSWORD 'OwaspHTP''26';
GRANT ALL PRIVILEGES ON DATABASE hacktheplanet_prod TO htp_user;
-- Revoke public schema access from others
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO htp_user;
\q
```

Verify connection:
```bash
psql "postgresql://htp_user:OwaspHTP'26@localhost:5432/hacktheplanet_prod"
```

---

## 3. Redis Hardening

```bash
sudo nano /etc/redis/redis.conf
```

Set these values:
```
bind 127.0.0.1
requirepass OwaspHTP'26
maxmemory 256mb
maxmemory-policy allkeys-lru
protected-mode yes
```

```bash
sudo systemctl restart redis-server
```

Verify connection:
```bash
redis-cli -a "OwaspHTP'26" ping
# Expected: PONG
```

---

## 4. Backend Deployment

```bash
# Clone / upload code
cd /app
git clone <repo> .

# Install dependencies (postinstall runs prisma generate automatically)
cd backend
npm ci --omit=dev

# Set environment variables
cp .env.example .env
nano .env  # fill all values

# Run DB migrations
npx prisma migrate deploy

# If migrating an existing deployment with sequential HTP-IDs, run once:
# node src/utils/migrateHtpIds.js

# Create uploads dir
mkdir -p uploads logs

# Start with PM2
pm2 start ../infra/ecosystem.config.cjs --env production
pm2 save
```

> **Note:** `prisma generate` runs automatically via the `postinstall` script in `package.json`. You do not need to run it manually after `npm ci`.

---

## 5. Nginx Setup

```bash
sudo cp infra/nginx/api.conf /etc/nginx/sites-available/cyberweek-api
sudo ln -s /etc/nginx/sites-available/cyberweek-api /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### SSE location block

Add this to your Nginx config for the `/api/v1/stream/` path to prevent response buffering (required for SSE to work):

```nginx
location /api/v1/stream/ {
    proxy_pass http://localhost:3000;
    proxy_buffering         off;
    proxy_cache             off;
    proxy_read_timeout      3600s;
    proxy_set_header        Connection '';
    proxy_http_version      1.1;
    chunked_transfer_encoding on;
}
```

Without this, Nginx buffers the SSE response and clients never receive events.

---

## 5a. Single-Tunnel Mode (Alternative to Nginx + Netlify)

If you are deploying via a single Cloudflare tunnel (e.g., for a local event or ngrok setup), you can skip Netlify and have Express serve the frontend build directly.

> ⚠️ **All three steps below are required.** Missing any one of them causes all frontend routes (`/`, `/dashboard`, `/auth/callback`, etc.) to return `404 Route not found`.

**Step 1 — Build the frontend:**
```bash
cd frontend
npm run build
# Output: frontend/dist/  ← must exist before starting the server
```

**Step 2 — Set the env var:**
```bash
# In backend/.env
SERVE_FRONTEND=true
```

**Step 3 — Restart the server** (nodemon does NOT auto-restart on `.env` changes):
```bash
# Kill the running process, then:
npm run dev   # development
# or
pm2 reload cyberweek-api --update-env   # production
```

Confirm it worked — the startup log must show:
```
info: Serving frontend from dist/
```
If that line is absent, `SERVE_FRONTEND` is not being read or `frontend/dist/` does not exist.

When `SERVE_FRONTEND=true`, Express:
- Serves `frontend/dist/` as static files with 1-hour cache headers
- Falls back to `frontend/dist/index.html` for all non-API routes (SPA support)
- Requires `FRONTEND_URL` to be set to the tunnel URL (not localhost) so cookies use `SameSite=None; Secure`

**Trust proxy** must be enabled (it is by default in `app.js` via `app.set('trust proxy', 1)`) for Cloudflare and ngrok to pass the correct client IP to `express-rate-limit`.

### Common single-tunnel failure modes

| Symptom | Cause | Fix |
|---------|-------|-----|
| All routes return `404 Route not found` | `SERVE_FRONTEND=true` missing or server not restarted | Add var, rebuild frontend, restart server |
| `/auth/callback` returns `404` | Same as above — Express not serving SPA fallback | Same fix |
| Login redirects to wrong URL | `FRONTEND_URL` set to localhost instead of tunnel URL | Set `FRONTEND_URL` to the tunnel URL |
| Cookies not sent cross-origin | `FRONTEND_URL` is localhost but tunnel is used | Set `FRONTEND_URL` to tunnel URL to trigger `SameSite=None; Secure` |
| Static files served but API calls fail | `VITE_API_URL` not set in `frontend/.env` | Set `VITE_API_URL=/api/v1` (relative) or full tunnel URL |

---

## 5b. Email Configuration

The platform sends transactional emails via `src/services/email.js`. Two transports are supported:

### Option A: Gmail API (Recommended)

No rate limits, no SMTP credentials. Uses OAuth2.

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → Enable **Gmail API**
2. Create OAuth2 credentials (Desktop app or Web app)
3. Use the OAuth2 Playground or a one-time script to obtain a refresh token with `https://mail.google.com/` scope
4. Set env vars:

```bash
GMAIL_CLIENT_ID=your_client_id
GMAIL_CLIENT_SECRET=your_client_secret
GMAIL_REFRESH_TOKEN=your_refresh_token
GMAIL_USER=your_gmail_address@gmail.com
```

### Option B: SMTP Fallback

Used automatically if `GMAIL_CLIENT_ID` is not set.

```bash
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your_smtp_username
SMTP_PASS=your_smtp_password
SMTP_FROM="HackThePlanet <noreply@hacktheplanet.in.net>"
```

All sent emails are logged to the `EmailLog` database table and viewable at `/admin/email-logs`.

---

## 6. SSL (Cloudflare Origin Certificate)

1. In Cloudflare dashboard → SSL/TLS → Origin Server → Create Certificate
2. Save cert to `/etc/ssl/cyberweek/origin.pem`
3. Save key to `/etc/ssl/cyberweek/origin.key`
4. Set SSL mode to **Full (Strict)** in Cloudflare

---

## 7. AWS Security Groups

| Port | Protocol | Source | Purpose |
|------|----------|--------|---------|
| 22 | TCP | Your IP only | SSH |
| 80 | TCP | Cloudflare IPs | HTTP redirect |
| 443 | TCP | Cloudflare IPs | HTTPS API |

Block all other inbound traffic.

---

## 8. Frontend Deployment (Netlify)

```bash
cd frontend
cp .env.example .env
# Fill VITE_API_URL, VITE_TURNSTILE_SITE_KEY

# Deploy via Netlify CLI
npm install -g netlify-cli
netlify deploy --prod --dir=dist
```

Or connect GitHub repo in Netlify dashboard with:
- Build command: `npm run build`
- Publish directory: `dist`
- Environment variables: set in Netlify UI

---

## 9. Cloudflare Setup

1. Add domain → point nameservers to Cloudflare
2. DNS: `api.cyberweek.example.com` → EC2 Elastic IP (Proxied)
3. WAF: Enable managed rules
4. Rate limiting: 100 req/min per IP on `/api/*`
5. Turnstile: Create widget → copy site key + secret key to env vars
6. SSL: Full (Strict) mode

---

## 10. Zero-Downtime Deploy

```bash
cd /app/backend
git pull
npm ci --omit=dev
npx prisma migrate deploy
# If any users have sequential HTP-IDs from before the 2026-05-17 migration:
# node src/utils/migrateHtpIds.js
pm2 reload cyberweek-api --update-env
```

> **Note on `.env` changes:** nodemon (dev) and PM2 (prod) do not automatically reload when `.env` is modified. Always use `pm2 reload ... --update-env` in production, or kill and restart nodemon in development, after any `.env` change.

### Post-deploy: Promote Super Admin

After first deployment, promote your account to SUPER_ADMIN:

```bash
cd /app/backend
node src/utils/promoteSuperAdmin.js your-email@gmail.com
```

This is required for: role management, platform reset, registration approval, user deactivation, and all `/super-admin/*` routes.

---

## 11. Monitoring

```bash
pm2 monit              # real-time process monitor
pm2 logs cyberweek-api # tail logs
sudo tail -f /var/log/nginx/error.log
```

---

## 12. Backup

```bash
# PostgreSQL daily backup (add to cron)
pg_dump -U cyberweek cyberweek_prod | gzip > /backups/db_$(date +%Y%m%d).sql.gz

# Cron: 0 2 * * * /usr/bin/pg_dump ...
```

---

## 13. Environment Variables Reference

All variables go in `backend/.env`. Copy from `backend/.env.example` as a starting point.

### Core

| Variable | Required | Description |
|----------|----------|-------------|
| `NODE_ENV` | ✅ | `production` / `development` |
| `PORT` | ✅ | Express listen port (default `3000`) |
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `REDIS_URL` | ✅ | Redis connection string |
| `JWT_SECRET` | ✅ | Access token signing secret |
| `JWT_REFRESH_SECRET` | ✅ | Refresh token signing secret |
| `QR_SECRET` | ✅ | QR token signing secret |
| `SESSION_SECRET` | ✅ | Express session secret |
| `FRONTEND_URL` | ✅ | Frontend origin (e.g. `https://hacktheplanet.in.net`). Controls `SameSite` cookie policy — non-localhost triggers `SameSite=None; Secure`. |

### Google OAuth

| Variable | Required | Description |
|----------|----------|-------------|
| `GOOGLE_CLIENT_ID` | ✅ | Google OAuth2 client ID |
| `GOOGLE_CLIENT_SECRET` | ✅ | Google OAuth2 client secret |
| `GOOGLE_CALLBACK_URL` | ✅ | OAuth callback URL |

### Email — Gmail API (preferred)

| Variable | Required | Description |
|----------|----------|-------------|
| `GMAIL_CLIENT_ID` | ✅* | Gmail API OAuth2 client ID |
| `GMAIL_CLIENT_SECRET` | ✅* | Gmail API OAuth2 client secret |
| `GMAIL_REFRESH_TOKEN` | ✅* | Gmail API OAuth2 refresh token |
| `GMAIL_USER` | ✅* | Gmail address to send from |

*Required if using Gmail API transport. If absent, SMTP fallback is used.

### Email — SMTP Fallback

| Variable | Required | Description |
|----------|----------|-------------|
| `SMTP_HOST` | ✅* | SMTP server hostname |
| `SMTP_PORT` | ✅* | SMTP port (typically `587` or `465`) |
| `SMTP_USER` | ✅* | SMTP username |
| `SMTP_PASS` | ✅* | SMTP password |
| `SMTP_FROM` | ✅* | From address (e.g. `"HackThePlanet <noreply@hacktheplanet.in.net>"`) |

*Required if `GMAIL_CLIENT_ID` is not set.

### Deployment Options

| Variable | Required | Description |
|----------|----------|-------------|
| `SERVE_FRONTEND` | ❌ | Set to `true` to serve `frontend/dist/` as static files from Express (single-tunnel mode). Omit for separate Netlify deployment. |
