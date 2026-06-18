# Hack The Planet Platform — System Architecture

## Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        CLOUDFLARE EDGE                          │
│  DNS + WAF + DDoS Protection + Turnstile + CDN + SSL/TLS        │
└────────────────────┬────────────────────────────────────────────┘
                     │
        ┌────────────┴────────────┐
        │                         │
        ▼                         ▼
┌───────────────┐        ┌────────────────────┐
│   NETLIFY     │        │    AWS EC2 (Ubuntu) │
│   Frontend    │        │                     │
│   React 18    │◄──────►│  Nginx (reverse     │
│   Tailwind    │  HTTPS │  proxy + SSL term)  │
│   Vite        │        │         │           │
└───────────────┘        │         ▼           │
                         │  PM2 / Node.js      │
                         │  Express.js API     │
                         │         │           │
                         │    ┌────┴────┐      │
                         │    │         │      │
                         │    ▼         ▼      │
                         │ PostgreSQL  Redis   │
                         │ (Prisma)   (Cache)  │
                         └────────────────────┘
```

### Single-Tunnel Mode (Alternative Deployment)

When `SERVE_FRONTEND=true` is set, Express serves the Vite production build from `frontend/dist/` as static files, with a SPA fallback for all non-API routes. This allows a single Cloudflare tunnel to serve both frontend and backend — no separate Netlify deployment needed.

```
Cloudflare Tunnel
      │
      ▼
Express (Node.js)
  ├── /api/v1/*  → API handlers
  └── /*         → frontend/dist/ (SPA fallback)
```

## Component Breakdown

### Frontend (Netlify or Express static)
- React 18 + Vite
- Tailwind CSS (cyberpunk dark theme)
- React Router v6
- Zustand (state management)
- Axios (API client with interceptors)
- Framer Motion (animations)
- html5-qrcode (QR scanning)
- Cloudflare Turnstile (bot protection on forms)

### Backend (AWS EC2)
- Node.js 20 LTS + Express.js
- Prisma ORM → PostgreSQL 15
- Redis 7 (ioredis)
- Passport.js (Google OAuth 2.0 + OIDC)
- JWT (access tokens, short-lived)
- HttpOnly cookie sessions (refresh tokens)
- Helmet.js (secure headers)
- express-rate-limit + Redis store
- Zod (input validation)
- Winston (structured logging)
- node-cron (scheduled jobs)
- nodemailer / Gmail API (email notifications)

### Infrastructure
- Nginx: reverse proxy, SSL termination, rate limiting, security headers
- PM2: process management, clustering, zero-downtime deploys
- Cloudflare: DNS, WAF, DDoS, CDN, Turnstile
- AWS: EC2, Security Groups, CloudWatch, S3 (assets)

## Request Flow

```
User → Cloudflare (WAF/DDoS) → Netlify (Frontend)
                                      │
                              API calls via Axios
                                      │
                              Cloudflare (WAF) → Nginx → Express
                                                              │
                                                    ┌─────────┴──────────┐
                                                    │                    │
                                                 Prisma               Redis
                                                    │                    │
                                               PostgreSQL          Cache/Sessions
```

## Security Layers

1. **Cloudflare**: WAF, DDoS, bot protection, Turnstile, rate limiting
2. **Nginx**: SSL termination, security headers, request filtering
3. **Express middleware**: Helmet, CORS, CSRF, rate limiting, input validation
4. **Application**: RBAC, JWT validation, session management, audit logging
5. **Database**: Parameterized queries (Prisma), row-level security, encryption at rest
6. **Network**: AWS Security Groups (port 22 SSH only from known IPs, 80/443 via Cloudflare only)
7. **Participant identifiers**: Cryptographically random HTP-IDs (`crypto.randomInt()`, safe charset, no sequential IDs) — prevents enumeration, count leakage, and impersonation targeting

### Trust Proxy

`app.set('trust proxy', 1)` is set in Express to correctly handle `X-Forwarded-For` headers from Cloudflare and ngrok. This is required for `express-rate-limit` to work correctly — without it, all requests appear to come from the proxy IP and rate limiting breaks (`ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`).

### Cookie SameSite Policy

Auth cookies use `SameSite=None; Secure` when `FRONTEND_URL` is not `localhost` (i.e., tunnel or production deployments where frontend and backend are on different origins). `SameSite=Strict` is used for local development.

## Email Service

Email is sent via `src/services/email.js` using one of two transports:

1. **Gmail API (preferred)** — OAuth2 via `googleapis`. No rate limits, no SMTP credentials. Requires `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_USER`.
2. **SMTP fallback** — Nodemailer SMTP transport. Requires `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.

The service auto-selects Gmail API if `GMAIL_CLIENT_ID` is set, otherwise falls back to SMTP.

**11 email templates:**
`welcome` · `registration_confirmed` · `registration_cancelled` · `waitlist_promoted` · `rsvp_request` · `team_created` · `team_invite` · `team_member_joined` · `attendance_confirmed` · `certificate_issued` · `replacement_approved`

All sent emails are logged to the `EmailLog` database table and viewable at `/admin/email-logs`.

## Real-Time Updates (SSE)

The platform uses **Server-Sent Events (SSE)** for real-time dashboard updates. SSE was chosen over WebSockets because:
- All updates are server → client only (no bidirectional need)
- Works natively through Cloudflare, Nginx, and PM2 without special configuration
- ~50 lines of infrastructure vs full socket management

### Architecture

```
QR Scan / Attendance Mark / Registration
         ↓
   Backend controller
         ↓
   Redis pub/sub publish → htp:live:event:<eventId>
         ↓
   eventBus.js subscriber receives message
         ↓
   Forwards to all connected SSE clients (res.write)
         ↓
   Frontend EventSource receives 'stats' event
         ↓
   React state updates → numbers change instantly
```

### Backend components

**`src/services/eventBus.js`** — Redis pub/sub bus with two dedicated connections (pub + sub). Manages a `Map<channel, Set<res>>` of connected SSE clients. Subscribes to Redis channels on first client connect, unsubscribes when last client disconnects.

**`src/routes/stream.js`** — Two SSE endpoints:
- `GET /api/v1/stream/event/:eventId` — ops/admin watching a specific event. Sends initial snapshot immediately, then pushes on every attendance change. Auth: `OWASPHTP26` or `ADMIN`.
- `GET /api/v1/stream/platform` — admin dashboard platform-wide totals. Auth: `ADMIN` only.
- 30-second heartbeat keeps connections alive through proxies.
- `X-Accel-Buffering: no` header disables Nginx response buffering.

**Publishers** — fire-and-forget `publish()` calls added to:
- `attendance.js` — `mark()`, `markTeamMembers()`, `markWristband()`, `markBadge()`, `override()`
- `qr.js` — after successful check-in transaction (full stats recalculation)
- `registrations.js` — after registration (capacity changes)

### Frontend components

**`src/hooks/useEventStream.js`** — Two hooks:
- `useEventStream(eventId)` — connects to `/stream/event/:eventId`, returns `{ stats, connected }`
- `usePlatformStream()` — connects to `/stream/platform`, returns `{ stats, connected }`
- Auto-reconnects on disconnect (native `EventSource` behavior)
- Token passed via `?token=` query param (EventSource cannot set headers)

**Applied to:**
- `OpsDashboard` — live stats grid with green pulsing `LIVE` / red `OFFLINE` indicator
- `AdminDashboard` — live platform totals (users, registrations, present, incidents)

### PM2 clustering note

Redis pub/sub means all PM2 workers share the same event bus — a scan processed by worker 1 pushes to SSE clients connected to worker 2. No sticky sessions required.

## HTP-ID System

Participant identifiers use a cryptographically secure randomized format.

**Format:** `HTP-YYYY-XXXX` (e.g. `HTP-2026-X7K2`)  
**Charset:** `ABCDEFGHJKMNPQRSTUVWXYZ23456789` — excludes `O`, `0`, `I`, `1`, `L`, `U`  
**Randomness:** `crypto.randomInt()` — never `Math.random()`  
**Uniqueness:** DB lookup + retry loop; DB `UNIQUE INDEX` as final guard  
**Temp IDs:** `HTP-TEMP-XXXX` for walk-in replacements — same charset, `UNIQUE INDEX` on `Replacement.tempHtpId`

**Security benefits:**
- No participant count leakage
- No enumeration via sequential guessing
- No scraping feasibility
- Reduced impersonation targeting surface

**Operational benefits:**
- Short, readable, typeable by OPS staff
- Safe charset avoids misreads on badges and wristbands
- QR-friendly (printable, scanner-friendly)
- Future-proof: automatic 6-char fallback (`HTP-2026-X7K2Q9`) requires no schema changes

**Implementation:** `src/utils/htpId.js` — `generateHtpId()`, `generateTempHtpId()`, `isValidHtpId()`, `normalizeHtpId()`

## QR Token Architecture

QR codes use a minimal opaque URI format for maximum scan reliability.

**QR content:** `htpqr://<qrId>` — 43 characters total  
**Previous format:** Full JWT (~300 chars) — too dense for reliable scanning on laptop webcams  
**Density reduction:** ~7× fewer characters → 21×21 module QR vs 41×41

**Why opaque URI:**
- Scans instantly on any camera including laptop webcams and low-light conditions
- No sensitive data in the QR itself — all validation done server-side by DB lookup
- Backward compatible — legacy JWT tokens still accepted at the scan endpoint

**QR render settings:** Error correction M, minimum 512px, black on white

**Scanner config:** fps=5, qrbox=90%, `useBarCodeDetectorIfSupported: true` (native browser API)

**Scan validation chain (server-side):**
1. Parse format (opaque URI or legacy JWT)
2. Redis revocation check (O(1))
3. 5s race-condition lock (multi-desk duplicate detection)
4. DB lookup: status, expiry, event association
5. Event lock check
6. Route by QR type → individual attendance or team roster

## UUID-Based Event URLs

Public event URLs use the event **UUID** instead of the slug to prevent information leakage.

**Before:** `/events/expert-talk` — reveals event name  
**After:** `/events/47e32672-d52f-4389-81e3-437108c799f1` — opaque UUID

### Implementation

- `GET /api/v1/events/:id` — new UUID-based detail endpoint with its own Redis cache key (`htp:event:id:<uuid>`)
- `GET /api/v1/events/slug/:slug` — legacy slug endpoint kept for admin/internal use only
- `EventCard` links to `/events/${event.id}` (UUID)
- `EventDetailPage` reads `useParams().id` and calls `eventsApi.detailById(id)`
- Slug is still stored in DB and used internally for caching and admin operations
- Admin event form auto-generates the slug from the event name — slug field is hidden from UI

## Admin Monitoring Dashboard

A new unified monitoring dashboard at `/admin/monitor` (ADMIN only) provides operational intelligence across 7 tabs:

| Tab | What it shows |
|---|---|
| **OVERVIEW** | 11 metric cards + per-event table with capacity bars |
| **PARTICIPANTS** | Searchable/filterable table, expandable rows with full profile + registrations |
| **TEAMS** | All teams with event filter, expandable member list |
| **QR MONITOR** | Active/Used/Revoked/Expired counts, high-scan-count tokens, recently revoked |
| **OPS ACTIVITY** | Action breakdown, top actors, recent 50 ops logs |
| **ANALYTICS** | Event stats table, CSS bar charts for registrations + college distribution |
| **EXPORT** | JSON/CSV download for registrations, attendance, participants, teams, incidents |

Backend endpoints at `/api/v1/monitor/*` (ADMIN only):
- `GET /overview` — extended metrics with `totals` + `events`
- `GET /participants` — paginated with search/event filter
- `GET /teams` — paginated with search/event filter
- `GET /qr` — stats + highScanTokens + recentlyRevoked
- `GET /ops-activity` — actionBreakdown + topActors + recentLogs
- `GET /analytics` — eventStats + collegeDistribution
- `GET /export` — returns JSON for client-side CSV/JSON download

## Confirmation Modals

All `window.confirm()` calls replaced with `ConfirmModal` component (`components/ui/ConfirmModal.jsx`).

Three variants: `danger` (red), `warning` (yellow), `default` (purple). Applied to:
- Dashboard: cancel registration
- TeamsPage: leave team, disband team
- AdminUsers: deactivate user
- AdminEvents: delete event

## Modal Size Prop

`Modal.jsx` now accepts a `size` prop: `sm` (384px, default), `md` (512px), `lg` (672px), `xl` (896px). The event create/edit form uses `size="lg"` for a wider layout on desktop.

## Data Flow: QR Attendance

```
Participant → QR Code (opaque URI: htpqr://<qrId>, ~43 chars, error correction M, 512px min)
                    │
OWASPHTP26 scans → Backend validates:
  1. Parse format: htpqr://<qrId> (new) or legacy JWT (backward compat)
  2. Redis revocation check (O(1))
  3. 5s race-condition lock (multi-desk duplicate detection)
  4. DB lookup: QrToken by ID — check status, expiry, event match
  5. Event lock check
  6. Route by QR type (individual vs team)
  7. Individual: load registration → mark attendance atomically
  8. Team: load roster → OPS confirms each member individually
                    │
              Mark attendance in PostgreSQL (atomic transaction)
              Redis: scan key (24h TTL)
              SSE publish: live stats update
              Emit audit log
              Return rich participant/team state
```

## Hackathon Consent System

### Purpose
The 24-Hour Hackathon (DAY5) requires signed parent/guardian consent forms from all team members before participation.

### Architecture
```
Admin uploads consent template PDF
  → stored at /uploads/consent-templates/
  → Event.consentTemplateUrl set in DB
  → Event.consentRequired = true
  ↓
Participant downloads template from event page / dashboard
  ↓
Team leader uploads signed PDF
  → stored at /uploads/consent/
  → HackathonConsent record: CONSENT_SUBMITTED
  ↓
Admin reviews (approve/reject)
  → CONSENT_APPROVED or CONSENT_REJECTED (with reason)
  → Notification sent to team leader
  ↓
If rejected: leader re-uploads corrected PDF (resubmissionCount incremented)
```

### Consent Statuses
`AWAITING_CONSENT` → `CONSENT_SUBMITTED` → `CONSENT_UNDER_REVIEW` → `CONSENT_APPROVED` / `CONSENT_REJECTED`

### Eligibility Check
During QR scan for hackathon events, the system checks `HackathonConsent.status === 'CONSENT_APPROVED'` for the team. Teams without approved consent cannot check in.

### Admin Dashboard (`/admin/hackathon`)
- Only shows DAY5 / consent-required events (not all team events)
- Eligibility metrics: teams confirmed, RSVP'd, consent approved, eligible
- Upload/replace consent template PDF
- View and review submitted consent forms

## Platform Operational Modes

Three modes stored in **Redis** (not DB) — instant activation/deactivation without server restart.

| Mode | Effect | Redis Key |
|------|--------|-----------|
| Maintenance | Blocks ALL non-SUPER_ADMIN requests (503) | `htp:platform:maintenance` |
| Registration Freeze | Blocks write operations only | `htp:platform:registration_freeze` |
| Emergency Lockdown | Read-only for all non-SUPER_ADMIN | `htp:platform:emergency_lockdown` |

**SUPER_ADMIN always bypasses** all modes.

**Disable directly (emergency recovery):**
```bash
redis-cli DEL htp:platform:maintenance
redis-cli DEL htp:platform:registration_freeze
redis-cli DEL htp:platform:emergency_lockdown
```

**Always-allowed paths** (never blocked by any mode):
- `/api/v1/auth/*` — authentication must always work
- `/health` — load balancer health checks
- `/api/v1/platform` — frontend needs to check current mode
- `/api/v1/hackathon/template/*` — consent template downloads

## Environments

| Env | Frontend | Backend | DB |
|-----|----------|---------|-----|
| dev | localhost:5173 | localhost:3000 | local postgres |
| staging | netlify preview | EC2 staging | RDS staging |
| prod | netlify prod (or Express static) | EC2 prod | RDS prod |

## Platform Governance Model

```
SUPER_ADMIN (Ultimate Authority)
├── Infrastructure: API health, Redis, PostgreSQL, Cloudflare
├── Security: audit logs, session management, force logout
├── Operations: full visibility into all notifications, all scopes
├── Moderation: role assignment, user deactivation, platform reset
├── Analytics: full forensic audit trail, entity lifecycle tracing
└── Platform lifecycle: reset levels, cache purge, notification reset

ADMIN (Operational Management)
├── Participants: user management, registration approval
├── Events: CRUD, open/close, lock/unlock
├── Attendance: override, export
├── Replacements: approve/reject
└── Monitoring: dashboard, analytics, exports

OWASPHTP26 / Mods (Event-Day Operations)
├── QR scanning and verification
├── Attendance marking
├── Replacement check-in
└── Incident creation

PARTICIPANT (Self-Service)
├── Registration, teams, QR tickets
├── Own notifications
└── Certificates
```

### Governance Principles

- **Least privilege:** Each role sees only what it needs
- **Immutable accountability:** SUPER_ADMIN actions are audit-logged like all others
- **Hidden authority:** SUPER_ADMIN role never revealed in UI (displays as ADMIN)
- **Hierarchical control:** SUPER_ADMIN > ADMIN > OWASPHTP26 > PARTICIPANT

## Notification System

Two isolated notification layers:

### Operational Notifications (privileged roles)
- Scope: `OPS`, `ADMIN`, `SUPER_ADMIN`, `GLOBAL`
- Endpoint: `GET /admin/notifications`
- Visibility: SUPER_ADMIN sees ALL, ADMIN sees OPS+ADMIN+GLOBAL, OPS sees OPS+GLOBAL
- Triggers: new registration, confirmation, incidents, attendance lock, duplicate QR, replacement request/approval, platform reset

### Participant Notifications
- Scope: per-user (stored with `userId`)
- Endpoint: `GET /profile/notifications`
- Visibility: only the target participant
- Triggers: registration confirmed, team invite, attendance confirmed, QR regenerated

### Frontend
- `NotificationBell` component in Navbar — bell icon with unread count badge
- Dropdown shows recent notifications, mark-as-read on open
- Click-outside closes dropdown
- 30-second polling interval
- Only visible to authenticated users with appropriate role

## Audit Intelligence

All audit log endpoints now include full user names:

- `GET /admin/audit-logs` — includes `actor.profile.fullName` and `targetUser.profile.fullName`
- `GET /super-admin/audit-logs` — full forensic logs with names
- `GET /admin/users/:id` — user inspector audit tab shows actor/target names
- `GET /monitor/ops-activity` — OPS activity logs include `actorName` and `targetName`

Frontend displays names with HTP-ID fallback: `fullName || htpId || 'system'`

## Session Management Architecture

Production-grade session lifecycle with role-based policies and backend enforcement.

### Token Model

```
Access Token (JWT, 15 min)
  + Refresh Token (JWT, 24 hr, rotating)
  + Redis Session State (triple-key validation)
```

### Redis Triple-Key Session State

```
htp:session:<id>       → userId (deleted on revocation)
htp:session:idle:<id>  → "1" (sliding TTL — refreshed on activity)
htp:session:abs:<id>   → "1" (fixed TTL — never refreshed)
```

Every authenticated request validates all 3 keys. Missing any → 401.

### Role-Based Session Policy

```
SUPER_ADMIN:  90 min idle / 24 hr absolute
ADMIN:       45 min idle  / 12 hr absolute
OWASPHTP26:  50 min idle  / 12 hr absolute
PARTICIPANT: 45 min idle  / 24 hr absolute
```

### Refresh Token Rotation

```
Client → POST /auth/refresh (old refresh token in cookie)
  ↓
Backend validates:
  1. JWT signature + expiry
  2. Redis session state (idle + absolute + exists)
  3. DB: token matches stored value (not reused)
  ↓
If valid:
  - Invalidate old refresh token in DB
  - Issue new refresh token + new access token
  - Refresh idle timer in Redis
  - Set new cookie
  ↓
If old token reused (theft detection):
  - Revoke entire session immediately
  - Audit log: refresh_token_reuse_detected
  - Return 401
```

### Session Warning Flow

```
Idle timer approaching expiry (60s before)
  ↓
Frontend shows warning modal with countdown
  ↓
User clicks "Stay Logged In"
  → POST /auth/refresh → resets idle timer
  ↓
User ignores / countdown reaches 0
  → Auto-logout → clear tokens → redirect to /
```

### Activity Detection

Backend: idle timer refreshed on every authenticated API call (`touchSession()`)
Frontend: `mousedown`, `keydown`, `touchstart`, `scroll` events reset the UI timer

### Session Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /auth/session` | Remaining TTLs for frontend timer |
| `GET /auth/sessions` | Active device list |
| `POST /auth/sessions/logout-others` | Revoke all except current |
