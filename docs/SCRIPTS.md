# HackThePlanet Platform — Scripts Documentation

Step-by-step guide for every infrastructure script.

---

## Table of Contents

1. [setup.sh — Server Provisioning](#1-setupsh--server-provisioning)
2. [deploy.sh — Zero-Downtime Deploy](#2-deploysh--zero-downtime-deploy)
3. [backup.sh — Automated Backups](#3-backupsh--automated-backups)
4. [restore.sh — Database Restore](#4-restoresh--database-restore)
5. [rollback.sh — Deployment Rollback](#5-rollbacksh--deployment-rollback)
6. [ecosystem.config.cjs — PM2 Configuration](#6-ecosystemconfigcjs--pm2-configuration)
7. [hacktheplanet.conf — Nginx Configuration](#7-hacktheplanetconf--nginx-configuration)
8. [logrotate.conf — Log Rotation](#8-logrotateconf--log-rotation)
9. [crontab.conf — Scheduled Jobs](#9-crontabconf--scheduled-jobs)
10. [Operational Commands Reference](#10-operational-commands-reference)

---

## 1. setup.sh — Server Provisioning

**Location:** `infra/setup.sh`  
**Run as:** root (sudo)  
**Run when:** First time setting up a fresh EC2 instance  
**Duration:** ~5 minutes

### Prerequisites

- Fresh Ubuntu 24.04 LTS EC2 instance
- SSH access as root or sudo user
- Internet connectivity

### How to Run

```bash
# Upload to server
scp infra/setup.sh ubuntu@<ec2-ip>:~/

# SSH into server
ssh ubuntu@<ec2-ip>

# Run
chmod +x setup.sh
sudo ./setup.sh
```

### What It Does (Step by Step)

| Step | Action | Details |
|------|--------|---------|
| 1 | System update | `apt update && apt upgrade`, installs curl, git, build-essential, ufw, fail2ban |
| 2 | Create app user | Creates `htp` user, creates `/app` directory |
| 3 | Install Node.js 20 | Via NodeSource repository, installs PM2 globally |
| 4 | Install PostgreSQL 16 | Creates database `hacktheplanet_prod`, user `htp_user` with random password |
| 5 | Install Redis 7 | Binds to localhost, sets random password, 256MB memory limit |
| 6 | Install Nginx | Full reverse proxy config with rate limiting, SSL, security headers, SPA fallback |
| 7 | Configure UFW | Allows only ports 22, 80, 443. Denies everything else. |
| 8 | Configure Fail2Ban | SSH brute-force protection (3 attempts → 1hr ban), Nginx rate limit jail |
| 9 | Create PM2 config | 2 cluster workers, memory limits, log paths, restart policies |
| 10 | Create deploy script | `/app/deploy.sh` for future deployments |

### Output

At the end, the script prints:
- Database connection URL
- Redis connection URL
- Generated passwords (save these immediately)
- Next steps checklist

### After Running

```bash
# 1. Upload Cloudflare origin certificate
sudo nano /etc/ssl/cloudflare/origin.pem   # paste cert
sudo nano /etc/ssl/cloudflare/origin.key   # paste key
sudo systemctl restart nginx

# 2. Clone your repo
sudo -u htp git clone <repo-url> /app/.

# 3. Create backend/.env
sudo -u htp nano /app/backend/.env
# Paste the DATABASE_URL and REDIS_URL from setup output
# Add all other env vars (Google OAuth, JWT secrets, etc.)

# 4. First deploy
sudo -u htp /app/deploy.sh

# 5. Save PM2 state
sudo -u htp pm2 save

# 6. Promote super admin
cd /app/backend
sudo -u htp node src/utils/promoteSuperAdmin.js your-email@gmail.com
```

---

## 2. deploy.sh — Zero-Downtime Deploy

**Location:** `/app/deploy.sh` (created by setup.sh)  
**Run as:** htp user  
**Run when:** Every time you push new code to production

### How to Run

```bash
ssh ubuntu@<ec2-ip>
sudo -u htp /app/deploy.sh
```

### What It Does (Step by Step)

| Step | Action | Details |
|------|--------|---------|
| 1 | Pull code | `git pull origin main` |
| 2 | Backend deps | `npm ci --omit=dev` (clean install, production only) |
| 3 | Frontend build | `npm ci` + `npm run build` → outputs to `frontend/dist/` |
| 4 | Migrations | `npx prisma migrate deploy` (applies pending migrations) |
| 5 | Restart | `pm2 reload ecosystem.config.cjs --env production` (zero-downtime) |

### Zero-Downtime Mechanism

PM2 `reload` (not `restart`) does a rolling restart:
1. Starts new worker with new code
2. Waits for it to be ready (listen_timeout: 8s)
3. Sends SIGINT to old worker
4. Old worker finishes current requests (kill_timeout: 5s)
5. Old worker exits
6. Repeats for next worker

At no point are zero workers running — traffic is always served.

### If Deploy Fails

```bash
# Check what went wrong
pm2 logs htp-api --lines 50

# If it's a migration issue, restore from backup
sudo -u htp /app/infra/restore.sh

# If it's a code issue, rollback
sudo -u htp /app/infra/rollback.sh
```

---

## 3. backup.sh — Automated Backups

**Location:** `infra/backup.sh`  
**Run as:** htp user (or via cron)  
**Run when:** Daily (automated) or before risky operations

### How to Run

```bash
# Manual backup
sudo -u htp /app/infra/backup.sh

# Verify backup exists
ls -lh /app/backups/db/
```

### What It Does (Step by Step)

| Step | Action | Details |
|------|--------|---------|
| 1 | PostgreSQL dump | `pg_dump` → gzip → `/app/backups/db/db_YYYYMMDD_HHMMSS.sql.gz` |
| 2 | Redis snapshot | `BGSAVE` → copies `dump.rdb` → `/app/backups/redis/` |
| 3 | Uploads archive | `tar -czf` → `/app/backups/uploads/` |
| 4 | Cleanup | Deletes backups older than 7 days |

### Output

```
═══ Backup complete ═══
  Timestamp: 20260520_020000
  Location:  /app/backups
  Total size: 12M
  Retention: 7 days
```

### Automated Schedule

The crontab runs this daily at 2:00 AM IST:
```
0 2 * * * /app/infra/backup.sh >> /app/backend/logs/backup.log 2>&1
```

### Install Cron

```bash
sudo -u htp crontab /app/infra/crontab.conf
```

---

## 4. restore.sh — Database Restore

**Location:** `infra/restore.sh`  
**Run as:** htp user (with sudo for PostgreSQL)  
**Run when:** After a failed migration or data corruption

### How to Run

```bash
sudo /app/infra/restore.sh
```

### What It Does (Step by Step)

| Step | Action | Details |
|------|--------|---------|
| 1 | List backups | Shows all available `.sql.gz` files with sizes |
| 2 | Prompt filename | You type the backup filename to restore |
| 3 | Confirm | Must type `RESTORE` to proceed (destructive operation) |
| 4 | Stop app | `pm2 stop all` — prevents writes during restore |
| 5 | Drop database | Drops and recreates `hacktheplanet_prod` |
| 6 | Restore | `gunzip` → `psql` — loads the backup |
| 7 | Restart app | `pm2 reload` — brings the app back online |

### Important Notes

- This is a **destructive operation** — it drops the entire database
- Always take a fresh backup before restoring an older one
- The app is offline during restore (typically 10-30 seconds)
- Redis cache is NOT restored (it rebuilds automatically)

### Example Session

```
Available backups:
─────────────────────────────────────
-rw-r--r-- 1 htp htp 2.1M May 20 02:00 db_20260520_020000.sql.gz
-rw-r--r-- 1 htp htp 1.9M May 19 02:00 db_20260519_020000.sql.gz

Enter backup filename: db_20260519_020000.sql.gz

WARNING: This will DROP and recreate the database.
Type 'RESTORE' to confirm: RESTORE

[1/4] Stopping application...
[2/4] Dropping and recreating database...
[3/4] Restoring from backup...
[4/4] Restarting application...

═══ Restore complete ═══
```

---

## 5. rollback.sh — Deployment Rollback

**Location:** `infra/rollback.sh`  
**Run as:** htp user  
**Run when:** A deploy introduced a bug and you need to revert quickly

### How to Run

```bash
sudo -u htp /app/infra/rollback.sh
```

### What It Does (Step by Step)

| Step | Action | Details |
|------|--------|---------|
| 1 | Find commits | Shows current commit and the one before it |
| 2 | Confirm | Must type `yes` to proceed |
| 3 | Revert code | `git checkout HEAD~1 -- .` (reverts all files to previous commit) |
| 4 | Reinstall deps | `npm ci --omit=dev` (in case package.json changed) |
| 5 | Restart | `pm2 reload` — zero-downtime restart with old code |

### Important Notes

- This does NOT rollback database migrations
- If the issue was caused by a migration, use `restore.sh` instead
- The rollback is to the immediately previous commit only
- For deeper rollbacks, use `git checkout <specific-commit> -- .` manually

### When to Use What

| Situation | Use |
|-----------|-----|
| New code has a bug, DB is fine | `rollback.sh` |
| Migration broke the schema | `restore.sh` (from pre-deploy backup) |
| Need to undo multiple deploys | Manual `git checkout <commit>` + `deploy.sh` |
| Platform reset went wrong | `restore.sh` |

---

## 6. ecosystem.config.cjs — PM2 Configuration

**Location:** `infra/ecosystem.config.cjs`  
**Installed to:** `/app/ecosystem.config.cjs` (by setup.sh)

### Configuration Explained

```javascript
{
  name: 'htp-api',           // Process name in PM2
  script: 'backend/src/server.js',  // Entry point
  cwd: '/app',              // Working directory
  instances: 2,             // 2 cluster workers (matches t3.small 2 vCPU)
  exec_mode: 'cluster',    // Cluster mode for zero-downtime reloads
  node_args: '--max-old-space-size=512',  // 512MB heap limit per worker

  // Restart policies
  max_memory_restart: '400M',  // Restart if worker exceeds 400MB RSS
  restart_delay: 1000,         // Wait 1s between restart attempts
  max_restarts: 10,            // Give up after 10 consecutive crashes

  // Logging
  error_file: '/app/backend/logs/pm2-error.log',
  out_file: '/app/backend/logs/pm2-out.log',
  merge_logs: true,            // Merge all worker logs into one file

  // Graceful shutdown
  kill_timeout: 5000,          // 5s to finish current requests before SIGKILL
  listen_timeout: 8000,        // 8s for new worker to bind port
}
```

### Common PM2 Commands

```bash
# View status
pm2 status

# View logs (live)
pm2 logs htp-api

# View logs (last 100 lines)
pm2 logs htp-api --lines 100

# Restart (hard — brief downtime)
pm2 restart htp-api

# Reload (zero-downtime — rolling restart)
pm2 reload htp-api

# Stop
pm2 stop htp-api

# Monitor (CPU, memory, event loop)
pm2 monit

# Flush logs
pm2 flush

# Save current process list (survives reboot)
pm2 save
```

---

## 7. hacktheplanet.conf — Nginx Configuration

**Location:** `infra/nginx/hacktheplanet.conf`  
**Installed to:** `/etc/nginx/sites-available/hacktheplanet`

### Rate Limiting Zones

| Zone | Rate | Applied To |
|------|------|-----------|
| `api_general` | 30 req/s per IP | All `/api/v1/*` routes |
| `api_auth` | 5 req/s per IP | `/api/v1/auth/*` (login, refresh) |
| `api_qr` | 10 req/s per IP | `/api/v1/qr/*` (scanning) |

### Route Mapping

| Path | Destination | Special Config |
|------|-------------|----------------|
| `/api/v1/auth/*` | Express :3000 | Strict rate limit (5/s) |
| `/api/v1/qr/*` | Express :3000 | QR rate limit (10/s) |
| `/api/v1/stream/*` | Express :3000 | No buffering (SSE) |
| `/api/v1/*` | Express :3000 | General rate limit (30/s) |
| `/health`, `/ready`, `/live` | Express :3000 | No rate limit, no access log |
| `/*` | `/app/frontend/dist/` | Static files + SPA fallback |

### Security Headers Injected

| Header | Value |
|--------|-------|
| X-Frame-Options | DENY |
| X-Content-Type-Options | nosniff |
| Referrer-Policy | strict-origin-when-cross-origin |
| HSTS | max-age=31536000; includeSubDomains; preload |
| Permissions-Policy | camera=(), microphone=(), geolocation=() |

### Installing

```bash
sudo cp infra/nginx/hacktheplanet.conf /etc/nginx/sites-available/hacktheplanet
sudo ln -sf /etc/nginx/sites-available/hacktheplanet /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

---

## 8. logrotate.conf — Log Rotation

**Location:** `infra/logrotate.conf`  
**Installed to:** `/etc/logrotate.d/hacktheplanet`

### What It Rotates

| Log Path | Rotation | Retention |
|----------|----------|-----------|
| `/app/backend/logs/*.log` | Daily | 14 days |
| `/var/log/nginx/access.log` | Daily | 14 days |
| `/var/log/nginx/error.log` | Daily | 14 days |

### Features

- Compresses old logs (gzip)
- Signals PM2 to reopen log files after rotation
- Signals Nginx to reopen log files after rotation
- Skips empty files
- Creates new files with correct permissions

### Installing

```bash
sudo cp infra/logrotate.conf /etc/logrotate.d/hacktheplanet

# Test (dry run)
sudo logrotate -d /etc/logrotate.d/hacktheplanet

# Force run (test for real)
sudo logrotate -f /etc/logrotate.d/hacktheplanet
```

---

## 9. crontab.conf — Scheduled Jobs

**Location:** `infra/crontab.conf`

### Jobs

| Schedule | Command | Purpose |
|----------|---------|---------|
| `0 2 * * *` | `/app/infra/backup.sh` | Daily database backup at 2 AM |
| `0 */6 * * *` | `pm2 flush` | Clear PM2 logs every 6 hours |

### Installing

```bash
# As htp user
sudo -u htp crontab /app/infra/crontab.conf

# Verify
sudo -u htp crontab -l
```

---

## 10. Operational Commands Reference

### Daily Operations

```bash
# Check app status
pm2 status

# View recent logs
pm2 logs htp-api --lines 50

# Check disk space
df -h

# Check memory
free -h

# Check active connections
ss -tuln | grep -E '(3000|5432|6379|443)'
```

### Deployment

```bash
# Standard deploy
sudo -u htp /app/deploy.sh

# Rollback last deploy
sudo -u htp /app/infra/rollback.sh

# Manual backup before risky operation
sudo -u htp /app/infra/backup.sh
```

### Troubleshooting

```bash
# App won't start
pm2 logs htp-api --err --lines 100

# Nginx errors
sudo tail -f /var/log/nginx/error.log

# Database connection issues
sudo -u postgres psql -c "SELECT count(*) FROM pg_stat_activity;"

# Redis issues
redis-cli -a <password> ping
redis-cli -a <password> info memory

# Check if port 3000 is listening
ss -tlnp | grep 3000

# Check PM2 process details
pm2 describe htp-api
```

### Emergency

```bash
# Force restart everything
pm2 kill
pm2 start /app/ecosystem.config.cjs --env production
pm2 save

# Restart Nginx
sudo systemctl restart nginx

# Restart PostgreSQL
sudo systemctl restart postgresql

# Restart Redis
sudo systemctl restart redis-server

# Full system restart (last resort)
sudo reboot
```

### SSL Certificate Renewal

Cloudflare origin certificates last 15 years. If you need to replace:

```bash
# Replace certificate files
sudo nano /etc/ssl/cloudflare/origin.pem
sudo nano /etc/ssl/cloudflare/origin.key

# Test config
sudo nginx -t

# Reload
sudo systemctl reload nginx
```

### Database Operations

```bash
# Connect to database
psql -U htp_user hacktheplanet_prod

# Check database size
psql -U htp_user hacktheplanet_prod -c "SELECT pg_size_pretty(pg_database_size('hacktheplanet_prod'));"

# Check table sizes
psql -U htp_user hacktheplanet_prod -c "SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) FROM pg_catalog.pg_statio_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 10;"

# Run migrations manually
cd /app/backend && npx prisma migrate deploy

# Open Prisma Studio (dev only)
cd /app/backend && npx prisma studio
```

### Monitoring Health

```bash
# Quick health check
curl -s http://localhost:3000/health | jq .

# Readiness check
curl -s http://localhost:3000/ready | jq .

# Liveness check
curl -s http://localhost:3000/live | jq .
```

---

## File Locations Summary

| File | Server Path | Purpose |
|------|-------------|---------|
| `setup.sh` | Run once, then delete | Initial server provisioning |
| `deploy.sh` | `/app/deploy.sh` | Zero-downtime deployments |
| `backup.sh` | `/app/infra/backup.sh` | Database + Redis + uploads backup |
| `restore.sh` | `/app/infra/restore.sh` | Database restore from backup |
| `rollback.sh` | `/app/infra/rollback.sh` | Revert to previous deployment |
| `ecosystem.config.cjs` | `/app/ecosystem.config.cjs` | PM2 process configuration |
| `hacktheplanet.conf` | `/etc/nginx/sites-available/hacktheplanet` | Nginx reverse proxy |
| `logrotate.conf` | `/etc/logrotate.d/hacktheplanet` | Log rotation policy |
| `crontab.conf` | Installed via `crontab` command | Scheduled backup + log flush |
