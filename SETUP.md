# HackThePlanet Platform — Setup Guide

## Prerequisites

- Node.js 20 LTS
- PostgreSQL 15
- Redis 7

## 1. Clone & Install

```bash
git clone <repo-url>
cd platform

# Backend
cd backend
npm install
cd ..

# Frontend
cd frontend
npm install
cd ..
```

## 2. Database Setup

```bash
sudo -u postgres psql
```

```sql
CREATE DATABASE hacktheplanet_prod;
CREATE USER htp_user WITH ENCRYPTED PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE hacktheplanet_prod TO htp_user;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT ALL ON SCHEMA public TO htp_user;
\q
```

## 3. Redis Setup

```bash
# Install and start Redis
sudo systemctl start redis-server

# Set a password (edit /etc/redis/redis.conf):
# requirepass your_redis_password
sudo systemctl restart redis-server
```

## 4. Environment Variables

```bash
cd backend
cp .env.example .env
```

Fill in all values. Generate secrets with:

```bash
openssl rand -hex 64  # for JWT_SECRET, JWT_REFRESH_SECRET, QR_SECRET
openssl rand -hex 32  # for COOKIE_SECRET
```

For the frontend:

```bash
cd frontend
cp .env.example .env
```

## 5. Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project (or use existing)
3. Enable **Google+ API** and **Gmail API**
4. Go to **Credentials** → Create **OAuth 2.0 Client ID** (Web application)
5. Add authorized redirect URIs:
   - `https://your-backend-url/api/v1/auth/google/callback`
   - `https://developers.google.com/oauthplayground` (for Gmail refresh token)
6. Copy Client ID and Secret to `.env`

## 6. Gmail API Setup (for emails)

1. Go to [OAuth Playground](https://developers.google.com/oauthplayground)
2. Settings (gear icon) → Check "Use your own OAuth credentials"
3. Enter your Gmail Client ID and Secret
4. Step 1: Select scope `https://mail.google.com/` → Authorize
5. Step 2: Exchange code for tokens → Copy the **Refresh Token**
6. Add to `.env`: `GMAIL_REFRESH_TOKEN=<your-token>`

## 7. Run Migrations

```bash
cd backend
npx prisma migrate deploy
npx prisma generate
```

## 8. Promote Super Admin

After first login via Google OAuth:

```bash
cd backend
node src/utils/promoteSuperAdmin.js your-email@gmail.com
```

Or via psql:

```sql
UPDATE "User" SET role = 'SUPER_ADMIN' WHERE email = 'your-email@gmail.com';
```

## 9. Build Frontend

```bash
cd frontend
npm run build
```

## 10. Start Development Server

```bash
cd backend
npm run dev
```

The platform is now accessible at `http://localhost:3000` (or your tunnel URL).

## 11. Cloudflare Tunnel (optional, for HTTPS)

```bash
cloudflared tunnel --url http://localhost:3000
```

Set the tunnel URL as both `BACKEND_URL` and `FRONTEND_URL` in `.env`.
Set `SERVE_FRONTEND=true`.
Restart the server.

## Role Hierarchy

| Role | Access |
|------|--------|
| SUPER_ADMIN | Infrastructure, security, platform reset, RBAC, diagnostics |
| ADMIN | Participant management, events, registrations, attendance, exports |
| OWASPHTP26 | QR scanning, attendance marking, replacements, incidents |
| PARTICIPANT | Self-service: register, teams, QR tickets, certificates |

## Key Commands

```bash
# Development
cd backend && npm run dev

# Build frontend
cd frontend && npm run build

# Run migrations
cd backend && npx prisma migrate deploy

# Seed events
cd backend && node src/utils/seed.js

# Promote super admin
cd backend && node src/utils/promoteSuperAdmin.js <email>

# Migrate HTP-IDs (one-time, if upgrading from sequential)
cd backend && node src/utils/migrateHtpIds.js
```
