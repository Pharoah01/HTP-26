# HackThePlanet Platform — AWS Infrastructure Specification

## Recommended Instance

### Primary: t3.small (Production)

| Spec | Value |
|------|-------|
| vCPU | 2 |
| RAM | 2 GB |
| Network | Up to 5 Gbps |
| Storage | 30 GB gp3 EBS |
| Cost | ~$15/month (on-demand), ~$9/month (reserved 1yr) |
| OS | Ubuntu 24.04 LTS |

**Why t3.small:**
- 500 concurrent users during event day — well within capacity
- Node.js (single-threaded + PM2 cluster) is memory-efficient
- PostgreSQL + Redis + Nginx + Node.js all fit in 2 GB comfortably
- Burstable CPU handles traffic spikes (event registration opens, QR scanning peaks)
- gp3 EBS gives 3000 IOPS baseline — more than enough for PostgreSQL

### Alternative: t3.medium (if budget allows)

| Spec | Value |
|------|-------|
| vCPU | 2 |
| RAM | 4 GB |
| Cost | ~$30/month |

Use if: running PostgreSQL with larger datasets, or expecting 1000+ concurrent users.

---

## Architecture (Single Instance)

```
Internet
    │
    ▼
Cloudflare (DNS + WAF + DDoS + CDN + SSL termination)
    │
    ▼
AWS EC2 (t3.small, Ubuntu 24.04)
    │
    ├── Nginx (reverse proxy, static files, security headers, rate limiting)
    │     ├── /* → frontend/dist/ (static SPA)
    │     └── /api/v1/* → localhost:3000 (Node.js)
    │
    ├── PM2 (process manager, 2 workers, auto-restart)
    │     └── Node.js / Express (backend API)
    │
    ├── PostgreSQL 16 (database, local socket connection)
    │
    └── Redis 7 (sessions, caching, pub/sub)
```

---

## Security Groups

| Rule | Port | Protocol | Source | Purpose |
|------|------|----------|--------|---------|
| Inbound | 22 | TCP | Your IP only | SSH access |
| Inbound | 80 | TCP | Cloudflare IPs | HTTP → HTTPS redirect |
| Inbound | 443 | TCP | Cloudflare IPs | HTTPS (API + frontend) |
| Outbound | All | All | 0.0.0.0/0 | Allow all outbound |

**Block everything else.** No direct access to PostgreSQL (5432) or Redis (6379) from outside.

Cloudflare IP ranges: https://www.cloudflare.com/ips/

---

## Storage

| Mount | Size | Type | Purpose |
|-------|------|------|---------|
| / (root) | 30 GB | gp3 | OS + application + DB |
| /var/lib/postgresql | (on root) | gp3 | Database files |
| /app | (on root) | gp3 | Application code |

For a 5-day event with 500 users, 30 GB is more than sufficient. PostgreSQL will use < 500 MB.

---

## Backup Strategy

| What | How | Frequency |
|------|-----|-----------|
| Database | `pg_dump` → gzip → S3 | Daily at 2 AM IST |
| Application | Git (source of truth) | On every deploy |
| Uploads | Sync to S3 | Daily |
| Redis | Not backed up (ephemeral cache) | — |

---

## Monitoring

| Tool | Purpose |
|------|---------|
| PM2 | Process health, restart on crash, memory/CPU |
| CloudWatch (free tier) | CPU, network, disk metrics |
| Nginx access/error logs | Request debugging |
| Application logs (Winston) | Structured JSON logs |

---

## Cost Estimate (Monthly)

| Service | Cost |
|---------|------|
| EC2 t3.small (on-demand) | $15 |
| EBS 30 GB gp3 | $2.40 |
| Data transfer (50 GB out) | $4.50 |
| Cloudflare (free plan) | $0 |
| **Total** | **~$22/month** |

With 1-year reserved instance: ~$13/month total.

---

## Scaling Notes (if needed)

If event grows beyond 1000 concurrent users:
1. Upgrade to t3.medium (4 GB RAM) — $30/month
2. Move PostgreSQL to RDS ($15/month for db.t3.micro)
3. Move Redis to ElastiCache ($13/month for cache.t3.micro)
4. Add CloudFront CDN for static assets

For a college fest, none of this is needed. Single t3.small handles it.
