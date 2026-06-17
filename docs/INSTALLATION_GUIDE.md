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

## Known Issues & Fixes (Detailed Troubleshooting Log)

This section documents every error encountered during the actual deployment on 24 May 2026, in chronological order.

---

### Issue 1: Setup script prompts "Overwrite?" for GPG key

**When**: Running `./setup.sh` a second time.

**Error seen**:
```
File '/etc/apt/trusted.gpg.d/postgresql.gpg' exists. Overwrite? (y/N)
Enter new filename:
```

**Root cause**: The script used `gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg` without checking if the file already existed. On re-run, GPG prompts interactively.

**Fix**: Added existence check before importing:
```bash
if [[ ! -f /etc/apt/trusted.gpg.d/postgresql.gpg ]]; then
  curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
fi
```

**Also fixed**: Database/user creation (`CREATE DATABASE` / `CREATE USER` errors on re-run) by checking `pg_database` and `pg_roles` first.

---

### Issue 2: `setup.sh: line 356: /app/ecosystem.config.cjs: No such file or directory`

**When**: Step [9/10] of setup script.

**Error seen**:
```
./setup.sh: line 356: /app/infra/ecosystem.config.cjs: No such file or directory
```

**Root cause**: The script used `cat > "${APP_DIR}/ecosystem.config.cjs"` but the `ubuntu` user didn't have write permission to `/app` (owned by `htp`).

**Fix**: Changed all file writes to `/app` to use `sudo tee`:
```bash
sudo tee "${APP_DIR}/ecosystem.config.cjs" > /dev/null <<'PM2'
...
PM2
sudo chown "${APP_USER}:${APP_USER}" "${APP_DIR}/ecosystem.config.cjs"
```

---

### Issue 3: `P1000: Authentication failed` on Prisma migrate

**When**: Running `npx prisma migrate deploy`.

**Error seen**:
```
Error: P1000: Authentication failed against database server at localhost:5432,
the provided database credentials for `htp_user` are not valid.
```

**Root cause**: Three different passwords existed:
1. The first `setup.sh` run generated a random password and created the user (never saved)
2. The rewritten script saved a *new* random password to `/app/.credentials`
3. The `.env` file had `OwaspHTP26` as the password

PostgreSQL had password #1, `.credentials` had #2, `.env` had #3.

**Debugging**:
```bash
sudo -u postgres psql  # This works (peer auth for postgres user)
\l                     # Database exists, owned by htp_user
```

**Fix**: Set PostgreSQL to match the `.env` password:
```bash
sudo -u postgres psql -c "ALTER USER htp_user WITH ENCRYPTED PASSWORD 'OwaspHTP26';"
```

**Prevention**: Updated `setup.sh` to always sync the password:
```bash
if user exists; then
  ALTER USER with current password from credentials file
else
  CREATE USER
fi
```

---

### Issue 4: Redis `NOAUTH Authentication required` (repeated)

**When**: Starting the Node.js app.

**Error seen**:
```
ReplyError: NOAUTH Authentication required.
    at parseError (redis-parser/lib/parser.js:179:12)
```

**Root cause**: Same password mismatch pattern as PostgreSQL. Redis had a `requirepass` set by the first setup run, but `.env` had a different password. Even after updating `.env`, the Redis config had multiple `requirepass` directives (main config + include file) with the last one winning.

**Debugging**:
```bash
redis-cli ping                    # Returns error if auth required
sudo grep -r "requirepass" /etc/redis/  # Found multiple entries
```

**Fix**: Disabled Redis auth entirely (it only listens on 127.0.0.1 — already secure):
```bash
sudo sed -i 's/^requirepass/#requirepass/' /etc/redis/redis.conf.d/htp.conf
sudo sed -i 's/^requirepass/#requirepass/' /etc/redis/redis.conf
sudo systemctl restart redis-server
redis-cli ping  # PONG
```

Updated `.env`:
```
REDIS_URL=redis://localhost:6379
```

---

### Issue 5: `TypeError: OAuth2Strategy requires a clientID option`

**When**: App starts via PM2 (but works fine with `node` directly).

**Error seen**:
```
TypeError: OAuth2Strategy requires a clientID option
    at Strategy.OAuth2Strategy (passport-oauth2/lib/strategy.js:87:34)
    at configurePassport (file:///app/backend/src/config/passport.js:7:16)
    at file:///app/backend/src/app.js:135:1
```

**Root cause**: PM2 cluster mode doesn't respect `cwd` for `dotenv`. The `import 'dotenv/config'` in `server.js` resolves `.env` relative to `process.cwd()`, which in cluster mode is wherever the PM2 daemon started — NOT the `cwd` in the ecosystem config.

**Debugging steps tried** (in order):
1. Changed ecosystem `cwd` to `/app/backend` — didn't help
2. Used absolute path in dotenv `config({ path: ... })` — didn't help (ES module imports are hoisted, so `app.js` evaluates before `config()` runs)
3. Tested directly: `cd /app/backend && node -e "import 'dotenv/config'; console.log(process.env.GOOGLE_CLIENT_ID)"` — **worked**
4. Tested with `--env-file`: `NODE_ENV=production node --env-file=.env src/server.js` — **worked**, health check passed

**Fix**: Use Node.js 20's native `--env-file` flag in PM2's `node_args`:
```javascript
// ecosystem.config.cjs
node_args: '--max-old-space-size=512 --env-file=/app/backend/.env',
```

This loads the `.env` at the Node.js runtime level before any JavaScript module is evaluated — bypassing all dotenv/ESM/cluster issues.

**Key insight**: In ES modules, `import` statements are statically analyzed and hoisted. You cannot have code run "before" an import. `dotenv/config` as a side-effect import works in simple cases, but PM2 cluster mode forks workers with a different `process.cwd()`, breaking the relative path resolution.

---

### Issue 6: PM2 logs showing stale errors after restart

**When**: After fixing issues and restarting PM2.

**Observed**: `pm2 logs` showed old timestamps (15:44:57) even after `pm2 restart`.

**Root cause**: The PM2 daemon was caching the old process. The app running on port 3000 was actually the `node ... &` background process started during debugging, not the PM2-managed one.

**Fix**:
```bash
pm2 kill                    # Kill daemon completely
kill <background-pid>       # Kill any manual node processes
lsof -i :3000              # Verify port is free
pm2 start /app/ecosystem.config.cjs --env production  # Fresh start
```

---

### Issue 7: 502 Bad Gateway from Cloudflare

**When**: Accessing `https://hacktheplanet.in.net/api/v1/auth/google`.

**Error seen**: Cloudflare "Bad Gateway" page with "Host Error".

**Root cause**: Nginx was proxying to `localhost:3000` but the Node.js app had crashed (due to Redis/OAuth errors above). Nginx got no response → 502.

**Fix**: Resolved the underlying app crash (Redis auth + OAuth clientID issues). Once the app started successfully on port 3000, the 502 disappeared.

**Verification**:
```bash
curl http://localhost:3000/health  # Must return 200 before Nginx will work
```

---

### Issue 8: Events page empty after deployment

**When**: Visiting `hacktheplanet.in.net/events` — page loads but no events shown.

**Root cause**: Database was empty. Migrations create tables but don't insert data.

**Fix**: Run the seed script:
```bash
cd /app/backend
node --env-file=.env src/utils/seed.js
redis-cli FLUSHALL
```

---

### Issue 9: Venue details not persisting after admin edit

**When**: Editing event in admin panel → changing Building/Floor/Room → Save → values revert.

**Error seen**: No error — the save appeared to succeed, but old values came back on reload.

**Root cause**: The `GET /events` list endpoint had a `select` that didn't include venue navigation fields:
```javascript
// BEFORE (missing venue fields)
select: { id, slug, name, description, day, date, startTime, endTime, venue,
           format, capacity, teamMinSize, teamMaxSize, isOpen, isLocked, posterUrl, tags }
```

When the admin panel loaded events, the `building`, `floor`, `room` etc. were `undefined`. The edit form showed them as empty. Saving would send `null` for those fields, overwriting the database values.

**Fix**: Added venue fields to the select:
```javascript
// AFTER
select: { ...existing fields...,
           plusCode, building, floor, room, venueInstructions, mapsUrl, reportingTime, rules }
```

---

### Issue 10: Frontend not reflecting environment variable changes

**When**: Changed `VITE_API_URL` in `/app/frontend/.env` but frontend still used old value.

**Root cause**: Vite embeds `VITE_*` variables into the JavaScript bundle at **build time**. Changing `.env` after build has no effect.

**Fix**: Rebuild after any frontend `.env` change:
```bash
cd /app/frontend
npm run build
```

---

### Issue 11: `column "htpid" does not exist` in psql

**When**: Trying to promote a user to SUPER_ADMIN via psql.

**Error seen**:
```sql
UPDATE "User" SET "role"='SUPER_ADMIN' WHERE "htpid"='HTP-2026-4SDK';
-- ERROR: column "htpid" does not exist
-- HINT: Perhaps you meant to reference the column "User.htpId"
```

**Root cause**: PostgreSQL column names are case-sensitive when quoted. Prisma creates columns with camelCase names.

**Fix**: Use exact casing:
```sql
UPDATE "User" SET "role"='SUPER_ADMIN' WHERE "htpId"='HTP-2026-4SDK';
```

---

### Issue 12: `chmod: Operation not permitted` on deploy.sh

**When**: Setup script trying to `chmod +x /app/deploy.sh`.

**Root cause**: Running as `ubuntu` user, file owned by `htp`.

**Fix**: Use sudo:
```bash
sudo chmod +x /app/deploy.sh
sudo chown htp:htp /app/deploy.sh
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
