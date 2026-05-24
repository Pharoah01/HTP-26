# HackThePlanet Platform — Manual Production Setup

Complete step-by-step guide for deploying to AWS EC2 manually.

---

## Prerequisites

- AWS account with EC2 access
- Domain: `hacktheplanet.in.net` pointed to Cloudflare
- Google OAuth credentials (Client ID + Secret)
- Gmail API credentials (for transactional emails)
- SSH key pair

---

## Step 1: Launch EC2

1. AWS Console → EC2 → Launch Instance
2. **OS:** Ubuntu 24.04 LTS
3. **Instance:** t3.medium (2 vCPU, 4 GB RAM) — recommended for event-day peak load
4. **Storage:** 30 GB gp3
5. **Security Group:**
   - Port 22 (SSH) → your IP only
   - Port 80 (HTTP) → 0.0.0.0/0
   - Port 443 (HTTPS) → 0.0.0.0/0
6. Create key pair → download `.pem`
7. Launch → note public IP

---

## Step 2: SSH In

```bash
chmod 400 your-key.pem
ssh -i your-key.pem ubuntu@<EC2-PUBLIC-IP>
```

---

## Step 3: System Packages

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git build-essential ufw fail2ban
```

---

## Step 4: Node.js 20

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node --version
```

---

## Step 5: PostgreSQL 16

```bash
sudo sh -c 'echo "deb http://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list'
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | sudo gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
sudo apt update
sudo apt install -y postgresql-16 postgresql-contrib-16
sudo systemctl enable postgresql
```

Create database:
```bash
sudo -u postgres psql
```
```sql
CREATE DATABASE hacktheplanet_prod;
CREATE USER htp_user WITH ENCRYPTED PASSWORD 'YOUR_DB_PASSWORD';
GRANT ALL PRIVILEGES ON DATABASE hacktheplanet_prod TO htp_user;
ALTER DATABASE hacktheplanet_prod OWNER TO htp_user;
\c hacktheplanet_prod
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO htp_user;
\q
```

---

## Step 6: Redis

```bash
sudo apt install -y redis-server
sudo systemctl enable redis-server
```

Set password:
```bash
sudo nano /etc/redis/redis.conf
```
Change:
```
requirepass YOUR_REDIS_PASSWORD
bind 127.0.0.1
```
```bash
sudo systemctl restart redis-server
```

---

## Step 7: PM2 + Nginx

```bash
sudo npm install -g pm2
sudo apt install -y nginx
sudo systemctl enable nginx
```

---

## Step 8: Clone Repo

```bash
sudo mkdir -p /app
sudo chown ubuntu:ubuntu /app
cd /app
git clone <your-repo-url> .
```

---

## Step 9: Backend Setup

```bash
cd /app/backend
npm ci --omit=dev
```

Create `.env`:
```bash
nano .env
```

Contents:
```env
NODE_ENV=production
PORT=3000

DATABASE_URL=postgresql://htp_user:YOUR_DB_PASSWORD@localhost:5432/hacktheplanet_prod
REDIS_URL=redis://:YOUR_REDIS_PASSWORD@localhost:6379

JWT_SECRET=<generate with: openssl rand -hex 64>
JWT_REFRESH_SECRET=<generate with: openssl rand -hex 64>
QR_SECRET=<generate with: openssl rand -hex 64>
COOKIE_SECRET=<generate with: openssl rand -hex 32>

FRONTEND_URL=https://hacktheplanet.in.net
BACKEND_URL=https://hacktheplanet.in.net

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=https://hacktheplanet.in.net/api/v1/auth/google/callback

GMAIL_CLIENT_ID=your_gmail_client_id
GMAIL_CLIENT_SECRET=your_gmail_client_secret
GMAIL_REFRESH_TOKEN=your_gmail_refresh_token
GMAIL_USER=your_gmail@gmail.com

SERVE_FRONTEND=true
```

Run migrations + seed:
```bash
npx prisma migrate deploy
npx prisma generate
node src/utils/seed.js
```

---

## Step 10: Frontend Build

```bash
cd /app/frontend
nano .env
```
```
VITE_API_URL=/api/v1
```
```bash
npm ci
npm run build
```

---

## Step 11: Start PM2

```bash
cd /app
pm2 start backend/src/server.js --name htp-api -i 2 --node-args="--max-old-space-size=512"
pm2 save
pm2 startup
# Run the command it prints (sudo env PATH=... pm2 startup ...)
```

Verify:
```bash
pm2 status
curl http://localhost:3000/health
```

---

## Step 12: Nginx

```bash
sudo cp /app/infra/nginx/hacktheplanet.conf /etc/nginx/sites-available/hacktheplanet
sudo ln -sf /etc/nginx/sites-available/hacktheplanet /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx
```

---

## Step 13: SSL (Cloudflare Origin Certificate)

1. Cloudflare → SSL/TLS → Origin Server → Create Certificate
2. Save cert and key:

```bash
sudo mkdir -p /etc/ssl/cloudflare
sudo nano /etc/ssl/cloudflare/origin.pem   # paste certificate
sudo nano /etc/ssl/cloudflare/origin.key   # paste private key
sudo systemctl restart nginx
```

---

## Step 14: Cloudflare DNS

1. A record: `hacktheplanet.in.net` → EC2 public IP (Proxied orange cloud)
2. SSL mode: Full (Strict)

---

## Step 15: Firewall

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

---

## Step 16: Promote Super Admin

```bash
cd /app/backend
node src/utils/promoteSuperAdmin.js your-email@gmail.com
```

---

## Step 17: Verify

1. Open `https://hacktheplanet.in.net`
2. Login with Google
3. Check all pages work
4. Go to `/admin` — verify admin panel
5. Test QR generation + scanning

---

## Production Code Changes Checklist

Before deploying, verify these are set correctly:

| Item | Dev Value | Production Value |
|------|-----------|-----------------|
| `NODE_ENV` | `development` | `production` |
| `FRONTEND_URL` | `http://localhost:5173` or tunnel URL | `https://hacktheplanet.in.net` |
| `BACKEND_URL` | `http://localhost:3000` or tunnel URL | `https://hacktheplanet.in.net` |
| `GOOGLE_CALLBACK_URL` | localhost or tunnel | `https://hacktheplanet.in.net/api/v1/auth/google/callback` |
| `SERVE_FRONTEND` | `true` (single tunnel) | `true` |
| `frontend/.env` VITE_API_URL | full tunnel URL | `/api/v1` (relative) |

### Google OAuth — Update Authorized Redirect URIs

In Google Cloud Console → Credentials → your OAuth client:
- Add: `https://hacktheplanet.in.net/api/v1/auth/google/callback`
- Remove any localhost/tunnel URLs (or keep for dev)

### Google OAuth — Update Authorized JavaScript Origins

- Add: `https://hacktheplanet.in.net`

### Gmail API — Verify Refresh Token

If you generated the Gmail refresh token with a different redirect URI, it should still work. But verify by checking if welcome emails send after first user signup.

---

## Future Deploys

```bash
cd /app
git pull
cd backend && npm ci --omit=dev && npx prisma migrate deploy && cd ..
cd frontend && npm ci && npm run build && cd ..
pm2 reload htp-api
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Site shows "502 Bad Gateway" | `pm2 status` — check if app is running. `pm2 logs htp-api` for errors |
| Login redirects to wrong URL | Check `FRONTEND_URL` and `GOOGLE_CALLBACK_URL` in `.env` |
| Cookies not working | `FRONTEND_URL` must match the actual domain (not localhost) |
| Static files not loading | Verify `frontend/dist/` exists and Nginx root points to it |
| Database connection refused | Check `DATABASE_URL` password and that PostgreSQL is running |
| Redis auth error | Check `REDIS_URL` password matches what's in `redis.conf` |
| SSL error | Verify Cloudflare SSL mode is "Full (Strict)" and origin cert is installed |
| PM2 not starting on reboot | Run `pm2 startup` and follow the printed command |
