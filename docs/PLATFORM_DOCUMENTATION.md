# HackThePlanet Platform — System Documentation

**Stack:** Node.js/Express · Prisma/PostgreSQL · Redis · React/Vite · Zustand  
**Roles:** `SUPER_ADMIN` · `ADMIN` · `OWASPHTP26` (Mods) · `PARTICIPANT`  
**Last updated:** 2026-06-18 (Single RSVP + Hackathon Consent + Platform Modes)

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Authentication & Sessions](#2-authentication--sessions)
3. [User & Profile System](#3-user--profile-system)
4. [Event Management](#4-event-management)
5. [Registration System](#5-registration-system)
6. [Team System](#6-team-system)
7. [QR Ticketing & Scanning](#7-qr-ticketing--scanning)
8. [Attendance Tracking](#8-attendance-tracking)
9. [Replacement Workflow](#9-replacement-workflow)
10. [Certificate System](#10-certificate-system)
11. [Incident Management](#11-incident-management)
12. [Admin Controls](#12-admin-controls)
13. [Ops Dashboard & Tools](#13-ops-dashboard--tools)
14. [Audit Logging](#14-audit-logging)
15. [Frontend Pages & Routes](#15-frontend-pages--routes)
16. [Shared Components & Utilities](#16-shared-components--utilities)
17. [Background Jobs](#17-background-jobs)
18. [API Reference](#18-api-reference)
19. [Security Architecture](#19-security-architecture)
20. [Feature Status Matrix](#20-feature-status-matrix)
21. [Planned / Not Yet Implemented](#21-planned--not-yet-implemented)

---

## 1. Architecture Overview

```
Browser (React/Vite)
    │
    ├── /api/v1  ──►  Express (Node.js)
    │                     │
    │                     ├── Prisma ORM ──► PostgreSQL
    │                     ├── Redis (sessions, QR revocation, caches)
    │                     └── Local disk (uploaded assets)
    │
    └── Static assets (Vite build / Netlify)
```

**Key design decisions:**
- JWT access tokens (short-lived) + HttpOnly refresh cookie (7-day rotation)
- Redis used for: session cache, QR revocation (O(1) lookup), attendance cache, event cache, rate limiting
- All mutating routes validated with Zod schemas
- Every sensitive action written to `AuditLog` with actor, target, IP, user-agent, metadata
- All database IDs are UUIDs — no sequential/guessable identifiers exposed
- All route params validated as UUIDs before reaching controllers
- Open redirect protection on all query parameters globally
- HSTS enforced (1 year, includeSubDomains, preload)
- Asset uploads: extension derived from MIME type, path traversal prevented

---

## 2. Authentication & Sessions

### Flow
1. User clicks "Login with Google" → `GET /api/v1/auth/google`
2. Google OAuth callback → `GET /api/v1/auth/google/callback`
3. Backend creates `Session` with role-based TTLs, issues JWT access token + HttpOnly refresh cookie
4. Frontend stores access token in Zustand (persisted to localStorage)
5. Every API request sends `Authorization: Bearer <token>`
6. On 401, axios interceptor auto-calls `POST /auth/refresh` → rotates both tokens
7. Backend validates session state (idle + absolute + revocation) on every request via Redis

### Token Model
- **Access token:** JWT, 15-minute TTL, stateless, contains `sub`, `role`, `sid`
- **Refresh token:** JWT, 24-hour TTL, rotating (old token invalidated on each refresh)
- **Storage:** Refresh token in HttpOnly Secure cookie (path-restricted to `/api/v1/auth`)

### Session State (Redis Triple-Key)
- `htp:session:<id>` — session exists (userId stored). Deleted on revocation.
- `htp:session:idle:<id>` — sliding idle timer. Refreshed on every authenticated API call.
- `htp:session:abs:<id>` — absolute expiry. Never refreshed. Forces re-auth.

### Role-Based Session Policy

| Role | Idle Timeout | Absolute Max |
|------|-------------|--------------|
| SUPER_ADMIN | 90 minutes | 24 hours |
| ADMIN | 45 minutes | 12 hours |
| OWASPHTP26 | 50 minutes | 12 hours |
| PARTICIPANT | 45 minutes | 24 hours |

### Refresh Token Rotation
- Every refresh invalidates the old token in DB and issues a new pair
- Reuse of an old (already-rotated) token triggers immediate session revocation
- This detects token theft — if an attacker replays a stolen refresh token after the legitimate user has already refreshed, the entire session is killed

### Session Warning Modal
- 60 seconds before idle expiry → warning modal with countdown
- "Stay Logged In" → calls `/auth/refresh`, resets idle timer
- Countdown reaches 0 → auto-logout, redirect to homepage
- Activity during warning does NOT reset timer (must explicitly click button)

### Session Revocation
- Manual logout → revokes current session
- Logout other devices → `POST /auth/sessions/logout-others`
- Force logout all → SUPER_ADMIN via `/super-admin/force-logout`
- User deactivation → next API call returns 401
- Token reuse → automatic revocation + audit log

### Device Tracking
Each session stores: IP address, User-Agent, creation timestamp. Users can view active sessions via `GET /auth/sessions` and terminate others.

### Profile gate
- New users are redirected to `/profile/complete` before accessing any participant features
- `requireProfile` middleware enforces this on registration and team routes

---

## 3. User & Profile System

### User fields
- `htpId` — cryptographically random unique ID in format `HTP-YYYY-XXXX` (e.g. `HTP-2026-X7K2`)
- `role` — `SUPER_ADMIN` | `ADMIN` | `OWASPHTP26` | `PARTICIPANT`
- `isActive` — deactivation flag (SUPER_ADMIN-controlled)
- `profileComplete` — gate for participant features

### HTP-ID system
- **Format:** `HTP-YYYY-XXXX` — year prefix + 4-character random segment
- **Charset:** `ABCDEFGHJKMNPQRSTUVWXYZ23456789` — excludes visually ambiguous characters `O`, `0`, `I`, `1`, `L`, `U`
- **Randomness:** `crypto.randomInt()` — never `Math.random()`
- **Uniqueness:** DB check + retry loop (up to 10 attempts); falls back to 6-char segment automatically
- **DB constraint:** `UNIQUE INDEX` on `User.htpId` + `CHECK CONSTRAINT` enforcing format on new rows
- **Temp IDs:** Walk-in replacements get `HTP-TEMP-XXXX` — same charset, same uniqueness guarantee, stored in `Replacement.tempHtpId` with its own `UNIQUE INDEX`
- **Audit:** Every HTP-ID assignment logged to `AuditLog` with `metadata.htpId`, `metadata.source`, `metadata.note`
- **Migration:** All 8 existing sequential IDs (`HTP-2026-0001` etc.) were migrated to randomized format via `src/utils/migrateHtpIds.js`

### Profile types
**STUDENT:** fullName, phone, city, yearOfStudy, department, collegeName  
**PROFESSIONAL:** fullName, phone, city, designation, organization

### Admin user controls
- Search by name/email/HTP-ID
- Assign any role
- Deactivate / reactivate account (blocks login)
- User type badge (Student / Professional) shown inline on each user card

---

## 4. Event Management

### 5 events (one per day)
| Day | Event | Format |
|-----|-------|--------|
| DAY1 | Expert Talk | INDIVIDUAL |
| DAY2 | Masterclass | INDIVIDUAL |
| DAY3 | CSS Battle | TEAM (1–2) |
| DAY4 | CTF | TEAM (2–4) |
| DAY5 | 24-Hour Hackathon | TEAM (2–4) |

### Event states
- `isOpen` — controls whether participants can register
- `isLocked` — controls whether attendance can be marked (ops cannot scan when locked)

### Admin controls
- Toggle open/close per event (instant, Redis cache invalidated — busts both `htp:event:<slug>` and `htp:events:list`)
- Toggle attendance lock per event
- Full CRUD via frontend form at `/admin/events` (create and edit both work) and API

### Caching
- Event list: Redis TTL 5 minutes
- Event detail: Redis TTL 5 minutes
- Cache invalidated on any mutation

---

## 5. Registration System (RSVP-Driven Architecture)

### Philosophy
- Registration does NOT equal attendance
- Registration expresses interest
- Actual attendance is determined through RSVP confirmation
- Registrations never close automatically — waitlist absorbs overflow

### Flow
1. Participant views event detail page
2. For TEAM events: must create or join a team first
3. Clicks "Register" → `POST /registrations` with `{ eventId, teamId? }`
4. Backend checks: event open, not paused, no duplicate, team required for TEAM format
5. If `confirmed_count < capacity` → status = `CONFIRMED` (immediate)
6. If `confirmed_count >= capacity` → status = `WAITLISTED` (with position)
7. Confirmation email sent immediately for CONFIRMED registrations

### Capacity Model
- Registrations NEVER close due to capacity
- Under capacity → CONFIRMED
- Over capacity → WAITLISTED (with `waitlistPosition`)
- `registrationPaused` flag allows SUPER_ADMIN to temporarily halt registrations

### Registration Statuses (Full Lifecycle)
```
CONFIRMED → RSVP_PENDING → RSVP_CONFIRMED → CHECKED_IN → ATTENDED
                          → RSVP_DECLINED
WAITLISTED → (promoted) → RSVP_PENDING → ...
CANCELLED (participant withdrew)
REJECTED (admin action)
NO_SHOW (post-event: confirmed but didn't check in)
```

### RSVP System (Single Round, Manual, SUPER_ADMIN Only)

The system uses a **single RSVP round** triggered manually by SUPER_ADMIN from `/admin/rsvp`:

- SUPER_ADMIN clicks "Trigger RSVP"
- All CONFIRMED → `RSVP_PENDING`
- Participants receive "Confirm Your Attendance" email (no internal jargon)
- Participant dashboard shows "Action Required" with "I Will Attend" / "Cannot Attend"
- Confirm → `RSVP_CONFIRMED`
- Decline → `RSVP_DECLINED` → auto-promotes from waitlist

For **team events**, the team leader responds on behalf of the team. They can mark individual members as absent (partial team confirmation).

### Participant-Facing Language
Participants never see: "RSVP", "waitlist", "capacity"
They see: "Action Required", "I Will Attend", "Cannot Attend"

### RSVP Deadline
- Single deadline per event: `rsvpDeadline` (configurable via admin panel)
- Displayed in admin RSVP metrics panel
- Non-response handling is manual (SUPER_ADMIN decides)

### Waitlist Auto-Promotion
Triggered automatically when:
- A participant declines RSVP
- A participant cancels registration
- A participant is banned (cascade)
- Event capacity is increased

Promoted participants move to `RSVP_PENDING` and receive a notification email.

### Admin RSVP Panel (`/admin/rsvp`)
- Event selector tabs
- Metrics grid: capacity, registered, confirmed, waitlisted, RSVP states, expected attendance
- RSVP info (triggered date, deadline)
- Actions (SUPER_ADMIN only): Trigger RSVP, Send Reminders, Extend Deadline, Promote Waitlist, Close Waitlist, Export CSV
- Per-participant status management with force-status override

### CSV Export
`GET /rsvp/export/:eventId` — downloads full registration data including:
HTP_ID, Name, Email, Phone, Type, College, Department, Year, Team, Status, Registered_At, RSVP_Response, RSVP_At, Waitlist_Position, Promoted_From_Waitlist_At, Attendance

### Event Capacities
| Event | Capacity |
|-------|----------|
| Expert Talk | 160 participants |
| Masterclass | 160 participants |
| CSS Battle | 160 participants (teams of 1-2) |
| CTF | 160 participants (teams of 2-4) |
| Hackathon | 160 participants (teams of 2-4) |

---

## 6. Team System

### Flow
1. Leader creates team: `POST /teams` with `{ name, eventId }`
2. Leader shares invite code (UUID) with teammates
3. Teammate joins: `POST /teams/join` with `{ inviteCode }` OR accepts email invite
4. Each member then registers for the event individually with `teamId`

### Invite methods
- **Direct code** — share the UUID invite code; teammate enters it on `/teams` page
- **Email invite** — leader sends invite via email field; invitee sees it on `/teams` page under "📬 Team Invites". An email notification is sent to the invitee via the email service.

### Email notifications sent
- `team_created` — sent to leader on team creation
- `team_invite` — sent to invitee when leader invites by email
- `team_member_joined` — sent to leader when a member joins

### Invite upsert
Re-inviting a user after their previous invite was rejected or expired uses an upsert operation instead of a plain create, preventing a P2002 unique constraint crash.

### Leader-only actions
- Invite by email
- Remove member
- Dissolve team

### Constraints
- One team per user per event
- Team size enforced by `teamMaxSize` on event
- Invite expires after 48 hours

---

## 7. QR Ticketing & Scanning

### Two QR layers

The platform issues two distinct QR types that coexist:

| Type | Who holds it | What scanning it does |
|------|-------------|----------------------|
| **Individual QR** | Each participant | Marks that specific person present, returns team context |
| **Team QR** | Team leader (any member can view) | Loads full team roster — OPS confirms each member individually |

Scanning a Team QR **never** auto-marks anyone present. Attendance always remains individual-level.

### Individual QR generation
- Participant visits `/my-qr/:eventId` after confirmed registration
- Backend returns `htpqr://<qrId>` — a 43-character opaque URI, not a JWT
- QR rendered client-side via `qrcode` library (black on white, error correction **M**, minimum 512px)
- Page shows event name, team name, and a Team QR tab for team events

### Team QR generation
- Available to any team member via `/my-qr/:eventId` → Team QR tab
- Backend endpoint: `GET /qr/team/:teamId/:eventId`
- Returns `htpqr://<qrId>` — same opaque format
- Requires confirmed team registration for the event
- Does not expose any member identities in the QR content

### QR scan flow (ops)
```
Scan QR
  │
  ├── Parse format:
  │     htpqr://<qrId>  → new opaque format (DB lookup by ID)
  │     <jwt>           → legacy JWT (backward compat, still supported)
  │
  ├── Redis revocation check (O(1)) → ❌ QR_REVOKED
  ├── 5s race-condition lock (multi-desk) → ⚠️ DUPLICATE_ACTIVE_SCAN
  ├── DB: QrToken lookup by ID — check status, expiry → ❌ QR_INVALID / QR_EXPIRED
  ├── Event association check → ❌ QR_WRONG_EVENT
  ├── Event isLocked → 🔒 EVENT_LOCKED
  ├── Detect QR type from DB (individual vs team)
  │
  ├── qrType === 'individual'
  │     ├── Load registration from QrToken.registrationId
  │     ├── Registration not CONFIRMED → ❌ REGISTRATION_INVALID
  │     ├── Attendance already PRESENT → ⚠️ ALREADY_CHECKED_IN (200, not error)
  │     └── All checks pass → ✅ VERIFIED
  │           ├── Atomic transaction: QrToken.status = USED, Attendance = PRESENT
  │           ├── Redis: scan key (24h TTL)
  │           ├── AuditLog: SCAN with scanMethod, desk
  │           ├── SSE publish: live stats update
  │           └── Return participant + team roster context
  │
  └── qrType === 'team'
        └── Load team from linked registration → load full roster
              ├── AuditLog: SCAN with TEAM_ROSTER_LOADED
              └── Return roster — OPS confirms each member individually
```

### Scan result screens (ops UI)

**✅ PARTICIPANT VERIFIED (green)** — individual QR
- Name, HTP-ID, college, user type
- Team roster with per-member present/absent status (team events)
- All-event attendance history
- Buttons: Issue Wristband, Issue Badge, Scan Next

**TEAM ROSTER (purple)** — team QR
- Full member list with tap-to-toggle attendance
- Leader absent warning if applicable
- Present/absent summary bar
- Button: Confirm Attendance (marks each member individually), Skip

**⚠️ ALREADY CHECKED IN (yellow)**
- Name, HTP-ID, check-in timestamp, verified-by
- Team context
- Wristband/badge issuance still available
- Button: Scan Next

**🚫 DUPLICATE QR DETECTED (red)**
- Shown when same QR is active at another desk within 5 seconds
- Indicates possible QR sharing or replay attempt
- Button: Scan Next

**🚫 ACCESS DENIED / 🔒 LOCKED (red/purple)**
- Error reason (revoked, wrong event, locked)
- Button: Scan Next

### QR token security
- QR content is `htpqr://<qrId>` — 43 characters, no JWT, no UUIDs, no metadata in the QR itself
- All validation (expiry, revocation, event match, registration status) done server-side by DB lookup
- Token hash (`randomBytes(32)`) stored in DB — the QR content never contains sensitive data
- Legacy JWT tokens still accepted for backward compatibility (printed QRs from before the migration)
- `audience: 'ops'` on JWT tokens — rejected if presented to non-ops endpoints
- Regenerate available to participants themselves (not admin-only)

### QR revocation
- Admin revokes via `POST /qr/revoke/:tokenId`
- Revocation cached in Redis immediately for O(1) scan-time check
- Revoked QR shows ACCESS DENIED on next scan

---

## 8. Attendance Tracking

### Mark methods
1. **QR scan** (primary) — ops scans participant QR at event entrance
2. **Manual mark** (fallback) — ops searches participant in lookup, clicks "Mark Present"
3. **Admin override** — admin can set any status with a reason

### Attendance statuses
`ABSENT` → `PRESENT` → `REPLACED` / `EXCUSED`

### Wristband & Badge
- Issued per attendance record
- Tracked as boolean flags: `wristbandIssued`, `badgeIssued`
- Can be issued from QR scanner screen or participant lookup
- Stored in DB — persists across sessions/logins

### Event lock
- When `event.isLocked = true`, ops cannot mark attendance or scan QR
- Admin can lock/unlock at any time
- Locked state shown on ops dashboard

---

## 9. Replacement Workflow

### Use case
A registered participant cannot attend. A replacement (from pool or walk-in) takes their spot.

### Flow
```
Request replacement (participant/admin)
  ↓
Admin reviews → Approve or Reject
  ↓
If approved with email: replacement user assigned
If approved as walk-in: temp HTP-ID generated (`HTP-TEMP-XXXX` — randomized, unique)
  ↓
Ops checks in replacement: POST /replacements/ops/:id/checkin
  ↓
Original participant: attendance.status = REPLACED
Replacement participant: attendance.status = PRESENT
```

### Replacement statuses
`REQUESTED` → `APPROVED` / `REJECTED` → `COMPLETED`

### Admin replacement page
- Shows pending replacement requests
- Approve with optional replacement email (existing user) or generate temp HTP-ID (walk-in)
- Reject with reason

---

## 10. Certificate System

### Current state
- Admin triggers bulk generation: `POST /admin/certificates/generate` with `{ eventId }`
- Creates `Certificate` records for all PRESENT attendees
- `certNumber` format: `CERT-HTP-XXXX`
- Public verification: `GET /certificates/verify/:certNumber`
- Participant views certificates on `/certificates` page

> ⚠️ **PDF/file generation not implemented** — `fileUrl` is always `null`. Certificate records are created in DB but no actual file is generated. Certificates are emailed to participants 5 days after the event via the `certificate_issued` email template. There is no download link on the certificates page.

### Planned post-event flow
1. Admin generates certificates (5 days after event)
2. `certificate_issued` email sent to each eligible participant
3. PDF/image generation and `fileUrl` population is a future enhancement

---

## 11. Incident Management

### Create (ops)
- `POST /ops/incidents` with `{ title, description, severity, eventId? }`
- Severities: `LOW` | `MEDIUM` | `HIGH` | `CRITICAL`
- Logged to `Incident` table with reporter ID

### Manage (admin)
- `GET /admin/incidents` — list all incidents
- `PATCH /admin/incidents/:id/resolve` — mark resolved
- Frontend page at `/admin/incidents` — view all incidents, resolve button per incident

---

## 12. Admin Controls

### Dashboard (`/admin`)
- Platform metrics: total users, registrations, attendance, incidents
- Per-event capacity bars (registered vs capacity)
- Navigation to all admin sub-pages

### Users (`/admin/users`)
- Search by name/email/HTP-ID
- Assign role (ADMIN / OWASPHTP26 / PARTICIPANT)
- Deactivate account

### Events (`/admin/events`)
- Toggle registration open/close per event
- Toggle attendance lock per event
- Create new events via full form (name, slug, description, day, format, date/startTime/endTime, venue, capacity, team min/max size, tags, rules JSON)
- Edit existing events via the same form

### Attendance (`/admin/attendance`)
- Per-event attendance list
- Override attendance status with reason (inline modal — `OverrideModal` component)

### Replacements (`/admin/replacements`)
- View replacement requests with status filter tabs: All / REQUESTED / APPROVED / REJECTED / COMPLETED
- Approve via `ApproveModal` (assign user by email or generate temp HTP-ID)
- Reject via `RejectModal` with reason

### Audit Logs (`/admin/audit-logs`)
- Paginated 50 entries per page with prev/next controls
- Filter by action (19 types) and resource (10 types) via dropdowns
- Clear filters button

### Users (`/admin/users`)
- Search by name/email/HTP-ID
- Assign role (ADMIN / OWASPHTP26 / PARTICIPANT)
- Deactivate or reactivate account
- Paginated 30 users per page with prev/next controls

### Email Logs (`/admin/email-logs`)
- View all sent emails logged to `EmailLog` table
- Filter by type, status, or search term
- Paginated 50 entries per page
- Expandable rows to view full email metadata

### Incidents (`/admin/incidents`)
- View all incidents with severity and status
- Resolve button per incident

### Hackathon Consent Management (`/admin/hackathon`)
- Only shows the hackathon event (DAY5) — not all team events
- Eligibility dashboard: capacity, total teams, confirmed, waitlisted, RSVP confirmed, consent approved, pending review, eligible teams
- Consent template upload: SUPER_ADMIN can upload the consent PDF template that participants download and sign
- View/download submitted consent forms
- Approve/reject consent submissions with notes and rejection reasons
- Filter tabs: All / SUBMITTED / APPROVED / REJECTED / AWAITING_CONSENT

### Platform Controls (`/admin/platform`) — SUPER_ADMIN only
Three operational modes stored in Redis (not DB):
- **Maintenance Mode** — blocks ALL non-SUPER_ADMIN API requests (503). Disable via `redis-cli DEL htp:platform:maintenance`
- **Registration Freeze** — blocks write operations for non-SUPER_ADMIN
- **Emergency Lockdown** — read-only for all non-SUPER_ADMIN

### Email Campaigns (`/admin/campaigns`)
- Create, schedule, and send bulk emails
- Filter recipients by event, status, team, etc.
- Track sent/failed counts per campaign

---

## 13. Mods Dashboard & Tools

> **Terminology note:** The `OWASPHTP26` role is displayed as **"Mods"** throughout the UI (nav label, page kickers, dashboard titles). Backend role code and all routes remain unchanged (`OWASPHTP26`, `/ops/*`).

### Dashboard (`/ops`)
- Select event from dropdown
- Live stats: confirmed, present, absent, replaced, wristbanded, pending replacements
- Lock status indicator
- Links to QR Scanner and Participant Lookup

### QR Scanner (`/ops/scan`)
- Camera-based QR scanning (html5-qrcode, environment-facing camera)
- QR rendered to canvas with error correction level **M**, minimum 512px, black on white
- Scanner config: fps=5, qrbox=90% of viewport, `useBarCodeDetectorIfSupported: true` (native browser API on Chrome/Android)
- Camera starts on "Start Scanning" button; stops automatically on first successful decode
- No manual Stop button during normal ops — only an emergency exit while camera is live
- "📷 Scan Next" button on every result screen restarts the camera immediately
- Full verification screens (see Section 7)
- Issue wristband and badge from scan result screen
- Incident escalation from `DuplicateActiveScanScreen`
- Replacement request from `TeamRosterScreen` (absent member flow)

### Participant Lookup (`/ops/lookup`)
- Search by name, HTP-ID, or email (debounced 300ms)
- Shows all registrations per participant
- Mark Present button (for manual/fallback check-in)
- Issue Wristband button per attendance record
- **Walk-in registration** — participants with no confirmed registrations show a "+ Walk-In Registration" button. Clicking `POST /ops/walk-in` registers the participant and marks them PRESENT atomically. A `registration_confirmed` email is sent.
- Optimistic UI with error rollback
- Error messages shown inline

---

## 13b. Real-Time Updates (SSE)

The platform uses **Server-Sent Events (SSE)** for live dashboard updates without polling.

### Why SSE over WebSockets

| | SSE | WebSocket |
|---|---|---|
| Direction | Server → Client | Bidirectional |
| Protocol | HTTP/1.1 | Requires WS upgrade |
| Cloudflare | Works natively | Needs special config |
| PM2 clustering | Works with Redis pub/sub | Requires sticky sessions |
| Complexity | ~50 lines | Full socket management |

All dashboard updates are server → client only, making SSE the right fit.

### Data flow

```
QR Scan / Attendance Mark / Registration
         ↓
   Backend controller (qr.js / attendance.js / registrations.js)
         ↓
   publish(CHANNELS.event(eventId), { type: 'stats', ...counts })
         ↓
   Redis pub/sub → htp:live:event:<eventId>
         ↓
   eventBus.js subscriber → forwards to all connected SSE res objects
         ↓
   Frontend EventSource receives 'stats' event
         ↓
   React state updates → numbers change instantly, no page refresh
```

### Backend

**`src/services/eventBus.js`**
- Two dedicated Redis connections (pub + sub — Redis requires separate connections)
- `publish(channel, payload)` — publishes JSON to a Redis channel
- `subscribe(channel, res)` / `unsubscribe(channel, res)` — manages SSE client registry
- Channels: `htp:live:event:<eventId>` and `htp:live:platform`

**`src/routes/stream.js`** — SSE endpoints:
- `GET /api/v1/stream/event/:eventId` — per-event stats (OWASPHTP26 + ADMIN)
- `GET /api/v1/stream/platform` — platform totals (ADMIN only)
- Sends initial DB snapshot immediately on connect
- 30-second heartbeat comment line keeps connections alive through Nginx/Cloudflare
- `X-Accel-Buffering: no` disables Nginx response buffering

**Auth:** Token passed via `?token=<jwt>` query param since `EventSource` cannot set headers. The `authenticate` middleware accepts this for SSE routes.

**Publishers added to:**
- `attendance.js` — `mark()`, `markTeamMembers()`, `markWristband()`, `markBadge()`, `override()`
- `qr.js` — after successful check-in (full stats recalculation)
- `registrations.js` — after registration (capacity changes)

### Frontend

**`src/hooks/useEventStream.js`**
- `useEventStream(eventId)` → `{ stats, connected }` — per-event stream
- `usePlatformStream()` → `{ stats, connected }` — platform stream
- Native `EventSource` auto-reconnects on disconnect
- Cleans up connection on component unmount

**Applied to:**
- `OpsDashboard` — live stats grid; green pulsing `LIVE` / red `OFFLINE` indicator in header
- `AdminDashboard` — live platform totals; same indicator

### PM2 clustering

Redis pub/sub bridges all PM2 worker processes. A scan processed by worker 1 pushes to SSE clients connected to worker 2. No sticky sessions required.

### Nginx config (production)

Add to the `/api/v1/stream/` location block:
```nginx
location /api/v1/stream/ {
    proxy_pass http://localhost:3000;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    proxy_set_header Connection '';
    proxy_http_version 1.1;
    chunked_transfer_encoding on;
}
```

---

## 14. Audit Logging

Every significant action is logged with:
- `actorId` — who performed the action
- `targetUserId` — who was affected (if applicable)
- `action` — one of 20 enum values
- `resource` + `resourceId` — what was affected
- `metadata` — JSON with additional context
- `ipAddress` + `userAgent` — request metadata

### Logged actions
`CREATE` · `READ` · `UPDATE` · `DELETE` · `LOGIN` · `LOGOUT` · `SCAN` · `APPROVE` · `REJECT` · `REVOKE` · `OVERRIDE` · `EXPORT` · `ASSIGN_ROLE` · `MARK_ATTENDANCE` · `GENERATE_CERT` · `REPLACEMENT_REQUEST` · `REPLACEMENT_APPROVE` · `INCIDENT_CREATE` · `INCIDENT_RESOLVE` (19 action types)

---

## 15. Frontend Pages & Routes

| Route | Access | Description |
|-------|--------|-------------|
| `/` | Public | Homepage: hero, countdown, DNA-style event timeline, CTA |
| `/events` | Public | All events grid |
| `/events/:id` | Public | Event detail (UUID-based), team create/join, register |
| `/rules` | Public | HTP 2026 Rules & Regulations |
| `/contact` | Public | Contact info |
| `/sponsors` | Public | Sponsors page |
| `/auth/callback` | Public | OAuth redirect handler |
| `/dashboard` | Participant | Registrations, QR links, team summary, certificates, hackathon consent card |
| `/profile/complete` | Participant | One-time profile form |
| `/profile/edit` | Participant | Edit profile fields (phone, city, college, etc.) |
| `/teams` | Participant | Team management: create, join, invite, respond |
| `/my-qr/:eventId` | Participant | QR ticket display |
| `/certificates` | Participant | Certificate list |
| `/hackathon-consent` | Participant | Hackathon consent form upload/status page |
| `/ops` | OWASPHTP26 | Mods dashboard with live stats |
| `/ops/scan` | OWASPHTP26 | QR scanner with full verification screens |
| `/ops/lookup` | OWASPHTP26 | Participant search, manual check-in, walk-in registration |
| `/admin` | ADMIN | Admin dashboard with metrics |
| `/admin/users` | ADMIN | User management (paginated 30/page) |
| `/admin/events` | ADMIN | Event CRUD form + open/lock controls + registration approval |
| `/admin/attendance` | ADMIN | Attendance override |
| `/admin/replacements` | ADMIN | Replacement approval (status filter tabs) |
| `/admin/audit-logs` | ADMIN | Audit log viewer (paginated 50/page, filterable, shows full names) |
| `/admin/monitor` | ADMIN | Monitoring dashboard (7 tabs: overview, participants, teams, QR, OPS activity, analytics, export) |
| `/admin/incidents` | ADMIN | Incident management |
| `/admin/email-logs` | ADMIN | Email log viewer (paginated 50/page, filterable) |
| `/admin/rsvp` | ADMIN | RSVP management: metrics, trigger RSVP, send reminders, extend deadline, promote/close waitlist, export CSV |
| `/admin/campaigns` | ADMIN | Email campaign management |
| `/admin/hackathon` | ADMIN | Hackathon consent management (template upload, review submissions) |
| `/admin/sponsors` | SUPER_ADMIN | Sponsor management (CRUD) |
| `/admin/platform` | SUPER_ADMIN | Platform mode controls (maintenance, freeze, lockdown) |
| `/admin/reset` | SUPER_ADMIN | Platform reset (3 levels + notification reset) |

---

## 16. Shared Components & Utilities

### Frontend `utils/`

| File | Purpose |
|------|---------|
| `sanitize.js` | `sanitizeText` — strips `<>`, `javascript:` URIs, event handler attributes. `sanitizeDisplay` — safe null-safe display. `sanitizeEmail` — lowercase + strip invalid chars. Used in all components rendering user-supplied data. |
| `format.js` | IST-aware date/time formatters (`formatDate`, `formatDateTime`, `formatTime`). `formatHtpId`, `formatCertNumber` for consistent display. |
| `validators.js` | Client-side validation: `isValidEmail`, `isValidPhone` (Indian 10-digit), `isValidHtpId` (HTP-YYYY-NNNN), `isValidUuid`, `isNonEmpty`, `maxLength`. |

### Frontend `components/ui/`

| Component | Description |
|-----------|-------------|
| `Modal.jsx` | Accessible modal — Escape key closes, click-outside closes, `role="dialog"` + `aria-modal`. Used by `OverrideModal`. |
| `Badge.jsx` | Generic badge with `variant` prop: `green`, `red`, `yellow`, `purple`, `default`. |
| `Spinner.jsx` | Animated loading spinner with `role="status"` and `aria-label`. Sizes: `sm` (default), `lg`. |
| `StatusBadge.jsx` | Maps all system statuses to correct color classes: registration, attendance, QR, incident, replacement statuses. |
| `CyberSelect.jsx` | Custom portal-based dropdown replacing all native `<select>` elements. Uses `createPortal` to avoid overflow clipping. Applied to: ProfileEditPage, ProfileCompletePage, TeamsPage, OpsQrScanner, OpsDashboard, OpsLookup, AdminAttendance, AdminAuditLogs, AdminEvents, AdminUsers. |

### Frontend `components/auth/`

| Component | Description |
|-----------|-------------|
| `LoginGuard.jsx` | Redirects unauthenticated users to `/`. Stores intended path in `sessionStorage` for post-login redirect. Redirects incomplete profiles to `/profile/complete`. |
| `RoleGuard.jsx` | Renders children only if `user.role` is in the `roles` array. Accepts optional `fallback` prop; defaults to redirect to `/dashboard`. |

### Frontend `components/events/`

| Component | Description |
|-----------|-------------|
| `EventCard.jsx` | Reusable event card with sanitized output, poster image, open/closed badge, format and capacity. Links to `/events/:slug`. |
| `EventStatusBadge.jsx` | Shows open/closed + locked state for an event inline. |

### Frontend `components/admin/`

| Component | Description |
|-----------|-------------|
| `MetricCard.jsx` | Reusable metric display card with label, pixel value, optional sub-text. Used in `AdminDashboard`. |
| `OverrideModal.jsx` | Reusable attendance override modal — status selector (PRESENT/ABSENT/EXCUSED), required reason textarea, error display. Uses `Modal.jsx`. |

### Frontend `components/operational/`

| Component | Description |
|-----------|-------------|
| `ScanResult.jsx` | Full scan result display for QR scanner — renders VERIFIED (green), ALREADY_CHECKED_IN (yellow), DENIED (red/purple) screens with sanitized participant data, team info, wristband/badge action buttons. |
| `ParticipantCard.jsx` | Reusable participant card for ops lookup — shows name, HTP-ID, college, all registrations with attendance status, wristband/badge/mark-present action buttons. Uses `StatusBadge`. |

---

## 17. Background Jobs

### `jobs/cleanup.js`

Runs on server startup and every 1 hour via `setInterval`.

**Jobs:**

| Job | Action |
|-----|--------|
| `cleanExpiredSessions` | Deletes sessions where `expiresAt < now` OR `revokedAt IS NOT NULL` |
| `expireQrTokens` | Updates `QrToken.status` from `ACTIVE` → `EXPIRED` where `expiresAt < now` |
| `detectNoShows` | For locked events: marks `RSVP_CONFIRMED`/`CONFIRMED` with no attendance as `NO_SHOW` |

**Available but not auto-run (manual SUPER_ADMIN trigger):**

| Job | Action |
|-----|--------|
| `autoDeclineExpiredRsvp` | Declines `RSVP_PENDING` past deadline, promotes waitlist |

**Wired in:** `server.js` calls `startCleanupJobs()` after Redis ping succeeds.

**Failure handling:** Errors are logged but do not crash the server or affect request handling.

---

## 18. API Reference

### Base URL
`/api/v1`

### Auth
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/auth/google` | — | Initiate Google OAuth |
| GET | `/auth/google/callback` | Passport | OAuth callback |
| POST | `/auth/refresh` | — | Refresh access token |
| POST | `/auth/logout` | ✓ | Revoke session |
| GET | `/auth/me` | ✓ | Current user + profile |

### Events
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/events` | — | List all (cached) |
| GET | `/events/:slug` | — | Detail (cached) |
| POST | `/events` | ADMIN | Create |
| PATCH | `/events/:id` | ADMIN | Update |
| DELETE | `/events/:id` | ADMIN | Delete |
| PATCH | `/events/:id/open` | ADMIN | Toggle registration open |
| PATCH | `/events/:id/lock` | ADMIN | Toggle attendance lock |

### Registrations
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/registrations` | ✓ + profile | Register for event |
| GET | `/registrations/me` | ✓ | My registrations |
| DELETE | `/registrations/:id` | ✓ | Cancel |
| GET | `/registrations/admin` | ADMIN | All registrations (paginated) |
| PATCH | `/registrations/admin/:id/status` | ADMIN | Update status |

### Teams
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/teams` | ✓ + profile | Create team |
| GET | `/teams/me` | ✓ | My team |
| GET | `/teams/invites/me` | ✓ | My pending invites |
| POST | `/teams/join` | ✓ + profile | Join by invite code |
| POST | `/teams/:id/invite` | ✓ | Invite by email |
| POST | `/teams/invites/:id/respond` | ✓ | Accept/decline invite |
| DELETE | `/teams/:id/members/:userId` | ✓ (leader) | Remove member |
| DELETE | `/teams/:id` | ✓ (leader) | Dissolve team |

### QR
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/qr/me/:eventId` | ✓ | Get/generate individual QR token |
| GET | `/qr/team/:teamId/:eventId` | ✓ (member) | Get/generate team QR token |
| POST | `/qr/regenerate/:eventId` | ✓ | Regenerate own QR (participant-accessible) |
| POST | `/qr/scan` | OWASPHTP26 | Scan QR — handles both individual and team tokens |
| POST | `/qr/revoke/:tokenId` | ADMIN | Revoke QR |

### Attendance
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/attendance/me` | ✓ | My attendance |
| GET | `/attendance/ops/:eventId` | OWASPHTP26 | Event attendance list |
| POST | `/attendance/ops/mark` | OWASPHTP26 | Mark present/absent |
| POST | `/attendance/ops/wristband/:id` | OWASPHTP26 | Issue wristband |
| POST | `/attendance/ops/badge/:id` | OWASPHTP26 | Issue badge |
| PATCH | `/attendance/admin/:id/override` | ADMIN | Override with reason |
| PATCH | `/attendance/admin/:eventId/lock` | ADMIN | Lock/unlock |

### Replacements
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/replacements` | ✓ | Request replacement |
| GET | `/replacements/admin` | ADMIN | List all |
| PATCH | `/replacements/admin/:id/approve` | ADMIN | Approve |
| PATCH | `/replacements/admin/:id/reject` | ADMIN | Reject |
| POST | `/replacements/ops/:id/checkin` | OWASPHTP26 | Check in replacement |

### Admin
| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/users` | List users (search, filter, paginated) |
| GET | `/admin/users/:id` | User detail |
| PATCH | `/admin/users/:id/role` | Assign role |
| PATCH | `/admin/users/:id/deactivate` | Deactivate |
| GET | `/admin/audit-logs` | Audit logs (filterable) |
| GET | `/admin/metrics` | Platform stats |
| GET | `/admin/incidents` | List incidents |
| PATCH | `/admin/incidents/:id/resolve` | Resolve incident |
| POST | `/admin/certificates/generate` | Bulk generate certs |
| PATCH | `/admin/certificates/:id/revoke` | Revoke cert |
| GET | `/admin/certificates` | List certs |

### Ops
| Method | Path | Description |
|--------|------|-------------|
| GET | `/ops/dashboard/:eventId` | Live event stats |
| GET | `/ops/participants/lookup` | Search participants |
| POST | `/ops/incidents` | Create incident |

### Certificates
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/certificates/me` | ✓ | My certificates |
| GET | `/certificates/verify/:certNumber` | — | Public verify |

---

## 19. Security Architecture

### URL & Route Security

| Layer | Implementation |
|-------|---------------|
| Route param validation | `validateUuidParams(...names)` middleware on every `/:id` param across all route files — returns 400 for non-UUID values before hitting controllers |
| Slug validation | Event slugs validated as `^[a-z0-9-]+$` — no path traversal characters |
| Open redirect prevention | Global middleware in `app.js` rejects `?redirect=`, `?next=`, `?url=` pointing off-origin |
| Body validation | Zod schemas on all mutating routes via `validate(schema)` middleware |
| Query validation | `validateQuery(schema)` available and applied on routes accepting query params |

### Token Security

| Token | Algorithm | Expiry | Revocation |
|-------|-----------|--------|------------|
| Access token | JWT (HS256), issuer + audience validated | 15 minutes | Implicit (short TTL) + backend session validation |
| Refresh token | JWT (HS256), separate secret, rotating | 24 hours | DB invalidation on rotation + Redis session deletion |
| QR token | JWT (HS256), `QR_SECRET`, issuer `hacktheplanet-qr`, audience `ops` | 30 days | Redis revocation cache (O(1)) + DB status |

**Refresh token rotation:** Every refresh invalidates the old token. Reuse of a stale token → immediate session revocation (theft detection).

**Backend-enforced session validation:** Every authenticated request checks 3 Redis keys (session exists + idle not expired + absolute not expired). Frontend timers are UX only — not security.

**QR content (new format):** `htpqr://<qrId>` — 43 characters, opaque URI. No JWT, no UUIDs, no metadata in the QR image itself. All validation done server-side by DB lookup.

**Legacy JWT payload (backward compat):** `{ sub: userUUID, htpId, eid: eventUUID, qid: qrUUID, rid: regUUID, qrType: 'individual', ver: 2, iss, exp }` — still accepted for any printed QRs from before the migration.

### Transport & Header Security (Helmet)

| Header | Value |
|--------|-------|
| HSTS | `max-age=31536000; includeSubDomains; preload` |
| CSP | `default-src 'self'`, no inline scripts, no frames, no objects |
| Referrer-Policy | `strict-origin-when-cross-origin` |
| X-Frame-Options | `DENY` (via helmet) |
| X-Content-Type-Options | `nosniff` (via helmet) |

### RBAC Enforcement

Every protected route has server-side middleware — frontend role checks are UI-only and never trusted:

| Middleware | Applied to |
|-----------|-----------|
| `authenticate` | All non-public routes |
| `isAdmin` | All `/admin/*` routes + QR regenerate/revoke |
| `isOps` | All `/ops/*` routes + QR scan + attendance ops |
| `requireProfile` | Registration + team creation/join |
| `validateUuidParams` | All routes with `:id`, `:eventId`, `:tokenId`, `:attendanceId`, `:userId` params |

### Replay & Enumeration Prevention

| Attack | Mitigation |
|--------|-----------|
| QR replay | Redis key `htp:qr:scan:{qrId}` set on first scan (24h TTL); duplicate scan returns 200 with ALREADY_CHECKED_IN state |
| QR revocation | Redis key `htp:qr:revoked:{qrId}` checked before DB on every scan |
| ID enumeration | All IDs are UUIDs; HTP-IDs are cryptographically random (not sequential); generic error messages (404 not 403 for ownership failures) |
| Brute force | Redis-backed rate limiting: 200 req/15min global, 20 req/15min auth, 60 req/min QR scan |
| Path traversal | Asset filenames are `UUID.ext` where ext is derived from MIME type, not client filename |

### Audit Trail

Every sensitive action logs: `actorId`, `targetUserId`, `action` (20 types), `resource`, `resourceId`, `metadata`, `ipAddress`, `userAgent`. Failures in audit logging are caught and logged separately — they never break the main request flow.

---

## 20. Feature Status Matrix

| Feature | Status | Notes |
|---------|--------|-------|
| Google OAuth login | ✅ Complete | |
| JWT + refresh token rotation | ✅ Complete | |
| Role-based access control | ✅ Complete | 3 roles, middleware-enforced |
| Profile completion gate | ✅ Complete | |
| Event CRUD (API) | ✅ Complete | |
| Event create/edit frontend form | ✅ Complete | Full form at `/admin/events` |
| Event open/lock toggle | ✅ Complete | Admin UI + backend |
| Registration with capacity check | ✅ Complete | |
| Registration cancel button (UI) | ✅ Complete | Dashboard — hidden if already attended |
| Waitlist auto-promotion | ✅ Complete | Triggered on cancellation; promotion email sent |
| Team create/join/invite | ✅ Complete | Email invites sent via email service |
| Team invite upsert (re-invite fix) | ✅ Complete | Prevents P2002 on re-invite after rejection/expiry |
| QR token generation | ✅ Complete | Opaque URI `htpqr://<qrId>`, `randomBytes(32)` hash in DB, Redis revocation |
| QR canvas render (not img tag) | ✅ Complete | Error correction **M**, minimum 512px, black on white |
| QR scanning with rich result screens | ✅ Complete | 5 screens: verified/team-roster/duplicate/already-checked-in/denied |
| QR scanner config (optimized) | ✅ Complete | fps=5, qrbox=90%, `useBarCodeDetectorIfSupported`, decode logging |
| QR payload density fix | ✅ Complete | JWT replaced with `htpqr://<qrId>` — 43 chars vs ~300 chars, scans on any camera |
| QR backward compat | ✅ Complete | Legacy JWT tokens still accepted at scan endpoint |
| QR scanner flow fix | ✅ Complete | Camera auto-stops on decode; no manual stop during normal ops; "Scan Next" restarts |
| OPS verify-then-confirm flow | ✅ Complete | Scan verifies identity only; OPS presses "Mark Present" explicitly; no auto-mark |
| CSV export (flat with personal details) | ✅ Complete | Backend returns pre-flattened rows; frontend extracts correct array from response |
| BigInt serialization fix | ✅ Complete | `Number()` wrapper on `$queryRaw` COUNT results |
| OPS scanner responsive UI overhaul | ✅ Complete | Shared components, circular status icons, progress bars, loading spinners, mobile-first |
| Individual QR system | ✅ Complete | Per-participant, opaque `htpqr://<qrId>` URI, team context on scan |
| Team QR system | ✅ Complete | `GET /qr/team/:teamId/:eventId` — roster screen, no auto-mark |
| QR regenerate (participant-accessible) | ✅ Complete | Was admin-only, now any authenticated participant can regenerate own QR |
| Duplicate active scan detection | ✅ Complete | 5s Redis race-condition lock; `DUPLICATE_ACTIVE_SCAN` screen in OPS UI |
| Wristband issuance on duplicate scan | ✅ Complete | `AlreadyCheckedInScreen` now shows wristband/badge buttons |
| Attendance mark (QR + manual) | ✅ Complete | |
| Walk-in registration | ✅ Complete | `POST /ops/walk-in`; OpsLookup button for unregistered participants |
| Wristband issuance (scanner + lookup) | ✅ Complete | |
| Badge issuance (scanner + lookup) | ✅ Complete | Both OpsQrScanner and OpsLookup |
| Admin attendance override | ✅ Complete | Inline modal with status selector + reason field |
| Replacement workflow | ✅ Complete | Request → approve → ops check-in |
| Replacement modals (no browser prompt) | ✅ Complete | ApproveModal + RejectModal |
| Replacement status filter tabs | ✅ Complete | All/REQUESTED/APPROVED/REJECTED/COMPLETED |
| Walk-in temp HTP-ID | ✅ Complete | Randomized `HTP-TEMP-XXXX`, unique-indexed, audit-logged |
| Secure randomized HTP-ID system | ✅ Complete | `crypto.randomInt()`, safe charset, DB uniqueness retry, format validation |
| HTP-ID migration (sequential → random) | ✅ Complete | `migrateHtpIds.js` — all 8 existing users migrated, audit-logged |
| HTP-ID format validation (API) | ✅ Complete | `htpIdSchema` Zod schema in `validate.js`; enforced on team invite endpoint |
| User type badge in Admin Users | ✅ Complete | Student (purple) / Professional (yellow) badge inline on user card |
| Incident creation (ops) | ✅ Complete | Via `POST /ops/incidents` |
| Incident management page (admin) | ✅ Complete | `/admin/incidents` — view all, resolve |
| Audit logging | ✅ Complete | 19 action types |
| Audit log filter UI | ✅ Complete | Action (19 types) + resource (10 types) dropdowns, clear button |
| Pagination controls (UI) | ✅ Complete | AdminUsers (30/page), AdminAuditLogs (50/page) |
| Certificate generation (DB records) | ✅ Complete | No PDF file generation |
| Certificate public verification | ✅ Complete | |
| Email notification system | ✅ Complete | Gmail API (OAuth2) + SMTP fallback; 10 templates; DB logging |
| Email logs admin page | ✅ Complete | `/admin/email-logs` — filter, paginated 50/page, expandable rows |
| Asset upload (admin) | ✅ Complete | Local disk |
| Rate limiting | ✅ Complete | Auth + QR scan |
| Input validation (Zod) | ✅ Complete | All mutating routes |
| UUID param validation on all routes | ✅ Complete | `validateUuidParams` on every `/:id` param |
| Open redirect prevention | ✅ Complete | Global middleware in `app.js` |
| HSTS + security headers | ✅ Complete | Helmet — 1yr HSTS, CSP, Referrer-Policy |
| CSP font fix | ✅ Complete | `fonts.googleapis.com` in styleSrc, `fonts.gstatic.com` in fontSrc |
| Asset path traversal prevention | ✅ Complete | Extension from MIME type, path check |
| Trust proxy | ✅ Complete | `app.set('trust proxy', 1)` for Cloudflare/ngrok |
| Cookie SameSite logic | ✅ Complete | `SameSite=None; Secure` for tunnel/prod; `Strict` for localhost |
| Single-tunnel mode | ✅ Complete | `SERVE_FRONTEND=true` — Express serves Vite build as static files |
| Participant lookup (ops) | ✅ Complete | |
| Ops dashboard live stats | ✅ Complete | |
| Admin dashboard metrics | ✅ Complete | |
| Admin user management | ✅ Complete | |
| Admin user reactivation | ✅ Complete | `PATCH /admin/users/:id/reactivate` |
| Admin replacement approval UI | ✅ Complete | |
| CyberSelect component | ✅ Complete | Portal-based dropdown; replaces all native `<select>` elements |
| Avatar dropdown navbar | ✅ Complete | Profile avatar far-right; dropdown with Edit Profile + Logout |
| Profile edit required fields | ✅ Complete | All writable fields required in ProfileEditPage |
| Team name validation | ✅ Complete | Leet-speak normalization, banned list, reserved names, SQL injection patterns |
| YearOfStudy enum migration | ✅ Complete | `Int` → `YearOfStudy` enum (`YEAR_I`–`YEAR_IV`) |
| Redis cache fix (toggleOpen/toggleLock) | ✅ Complete | Busts both `htp:event:<slug>` and `htp:events:list` |
| Prisma postinstall | ✅ Complete | `"postinstall": "prisma generate"` in backend package.json |
| Rules & Regulations page | ✅ Complete | `/rules` public page; added to navbar |
| QR token expiry background job | ✅ Complete | `jobs/cleanup.js` — runs hourly |
| Session cleanup job | ✅ Complete | `jobs/cleanup.js` — runs hourly |
| Shared UI components (Modal, Badge, Spinner, StatusBadge, CyberSelect) | ✅ Complete | `components/ui/` |
| Auth guard components (LoginGuard, RoleGuard) | ✅ Complete | `components/auth/` |
| Event display components (EventCard, EventStatusBadge) | ✅ Complete | `components/events/` |
| Admin components (MetricCard, OverrideModal) | ✅ Complete | `components/admin/` |
| Operational components (ScanResult, ParticipantCard) | ✅ Complete | `components/operational/` |
| Frontend security utils (sanitize, format, validators) | ✅ Complete | `utils/` — XSS prevention, input validation |
| Multi-team membership fix | ⚠️ Partial | `myTeam` still returns first team; event-scoped fix pending |
| Google avatarUrl saved from OAuth | ✅ Complete | Saved on every login via passport config |
| participantStore (shared Zustand) | ✅ Complete | Dashboard + Teams share state; mutations trigger refresh |
| Leave team (non-leader) | ✅ Complete | `POST /teams/:id/leave` + Leave button in TeamsPage |
| Profile edit page | ✅ Complete | `/profile/edit` — editable fields, read-only identity |
| Avatar in Navbar + Dashboard | ✅ Complete | Google photo shown; fallback initial letter |
| Team sync to Dashboard | ✅ Complete | participantStore.refresh() called after create/join/leave |
| Certificate PDF generation | ❌ Not built | Certificates emailed 5 days after event; no download link |
| Real-time ops dashboard (SSE) | ✅ Complete | `useEventStream` hook; OpsDashboard + AdminDashboard; LIVE/OFFLINE indicator |
| Real-time ops dashboard (websocket) | ❌ Not built | Deliberately excluded — SSE covers all needs |
| Offline verification mode | ❌ Not built | Deliberately excluded |
| Device authorization | ❌ Not built | Deliberately excluded |
| Attendance undo flow | ❌ Not built | Override covers this |
| Post-event data freeze (EVENT_CLOSED) | ❌ Not built | Admin lock covers this |
| Abuse/duplicate scan detection | ❌ Not built | Redis idempotency exists |
| Reissue wristband/badge flow | ❌ Not built | Near-term |

---

## 21. Planned / Not Yet Implemented

### Deliberately excluded (out of scope for a 5-day college fest)

| Feature | Reason |
|---------|--------|
| Offline verification mode | Requires service worker + sync queue — weeks of work, overkill for campus event |
| Device authorization / trusted devices | Overkill for a small ops team on a single campus |
| Real-time WebSocket ops dashboard | SSE (now implemented) covers all real-time needs without WebSocket complexity |
| API abuse detection scoring | Redis rate limiting already covers this adequately |
| Team merge/recovery | Admin can handle edge cases manually via DB |
| Backend recovery SOP | Infrastructure/ops runbook, not application code |
| Pre-event email confirmation | Email service now integrated; confirmation emails sent automatically |
| Duplicate simultaneous scan detection (multi-desk) | Redis idempotency key already prevents double-marking |
| Attendance undo with admin approval workflow | Admin override (already built) covers this use case |
| Post-event data freeze (EVENT_CLOSED state) | Admin can lock attendance manually; formal state machine not needed |
| Abuse escalation levels (severity → auto-revoke) | Manual incident + QR revoke flow is sufficient |
| Certificate correction request flow | Admin can regenerate manually; no submission form needed |

### Post-event (implement after event day)

| Feature | What's needed |
|---------|--------------|
| Certificate PDF generation | Integrate `pdfkit` or `canvas`; populate `fileUrl` on `Certificate` records; currently certificates are emailed 5 days after event with no download link |

### Near-term improvements

| Feature | What's needed |
|---------|--------------|
| Multi-team fix | Filter `myTeam` by event context so users in multiple team events see the right team |
| Reissue wristband/badge | Increment reissue counter, log admin action, allow re-issuance after loss |

---

## 22. Bug Fixes & Architectural Corrections

### Dashboard / Team Sync (Fixed 2026-05-15)

**Bug:** Team created in `/teams` page did not appear in `/dashboard` — each page used isolated local state.

**Fix:** Created `participantStore.js` (Zustand) shared between `DashboardPage` and `TeamsPage`. All mutations (create, join, leave, dissolve) call `participantStore.refresh()` which re-fetches registrations, team, and certificates atomically. Dashboard now reflects team state immediately without page reload.

### Google Avatar Not Saved (Fixed 2026-05-15)

**Bug:** `avatarUrl` field existed in `Profile` schema but was never populated — Google profile photo was never saved.

**Fix:** `passport.js` now calls `prisma.profile.updateMany({ data: { avatarUrl } })` on every login using `profile.photos[0].value` from Google OAuth. Avatar shown in Navbar (with initial-letter fallback) and Dashboard identity card.

### No Leave Team Option (Fixed 2026-05-15)

**Bug:** Non-leader team members had no way to leave a team — only the leader could dissolve it.

**Fix:** Added `POST /teams/:id/leave` endpoint with ownership check (leaders must dissolve instead). Leave button shown in `TeamsPage` for non-leaders only.

### No Profile Edit Access (Fixed 2026-05-15)

**Bug:** Profile could only be set once at `/profile/complete` — no way to update phone, city, college, department, etc.

**Fix:** Created `ProfileEditPage` at `/profile/edit`. Editable fields: phone, city, yearOfStudy, department, collegeName (student) or designation, organization (professional). Read-only: email, HTP-ID, fullName (from Google). Calls existing `PATCH /profile` endpoint.

### QR Color Unreadable by Camera (Fixed 2026-05-15)

**Bug:** QR code was rendered purple on dark background (`#6f35ff` on `#0a0714`). Camera-based decoders require dark modules on light background.

**Fix:** Changed QR color to `dark: '#000000', light: '#ffffff'` — standard black on white.

### `window.prompt()` in Admin Attendance Override (Fixed 2026-05-15)

**Bug:** Admin attendance override used `window.prompt()` dialogs — blocked by some browsers, no validation, poor UX.

**Fix:** Replaced with inline modal (`OverrideModal` component) with status selector and required reason textarea.

### `attendance.id` Missing from Ops Lookup (Fixed 2026-05-15)

**Bug:** `ops/participants/lookup` select did not include `attendance.id` or `event.id`, causing `markWristband(undefined)` → Prisma P2025 crash.

**Fix:** Added `id: true` to both `attendance` and `event` selects in `ops.js` lookup query.

### `isLocked` Missing from Events List (Fixed 2026-05-15)

**Bug:** `events.list` controller select omitted `isLocked`, so lock toggle buttons always showed "Unlocked" regardless of DB state.

**Fix:** Added `isLocked: true` to the list select in `events.js` controller.

### Scanner Callback Deadlock (Fixed 2026-05-15)

**Bug:** `html5-qrcode` scan callback called `await stopScanner()` before `processQr()`. Since `stop()` is called from within the callback it's executing, this caused a deadlock — scanner never stopped, `processQr` never ran, `processingRef` was set so all subsequent frames were ignored.

**Fix:** Callback is now synchronous — sets `processingRef`, fires `stopScanner()` and `processQr()` without awaiting inside the callback.

---

## Changelog — 2026-05-17 (Session 4)

### RBAC: SUPER_ADMIN Role

- Added `SUPER_ADMIN` to Role enum (Prisma schema + migration)
- `isSuperAdmin` middleware — strictest access guard
- `isAdmin` now includes SUPER_ADMIN: `requireRole('SUPER_ADMIN', 'ADMIN')`
- `isOps` now includes SUPER_ADMIN: `requireRole('SUPER_ADMIN', 'ADMIN', 'OWASPHTP26')`
- Platform reset moved to `/super-admin/reset` — SUPER_ADMIN only
- New `/super-admin/*` routes: health, force-logout, cache-purge, roles, audit-logs
- Role assignment protection: only SUPER_ADMIN can assign/remove SUPER_ADMIN role
- ADMIN cannot see SUPER_ADMIN exists in the UI (hidden from role dropdown)
- `promoteSuperAdmin.js` utility script for CLI promotion
- Frontend: all admin routes allow `['SUPER_ADMIN', 'ADMIN']`, reset page `['SUPER_ADMIN']` only
- Navbar shows Admin + Mods links for SUPER_ADMIN

### Registration Approval Workflow

- Registrations now create as `PENDING` (not auto-CONFIRMED)
- Admin/Super-Admin must explicitly approve → changes to CONFIRMED
- Confirmation email sent only on approval (not on registration)
- Per-event registration approval panel on Events page (SUPER_ADMIN only)
- Filter tabs: PENDING, CONFIRMED, REJECTED, WAITLISTED, CANCELLED
- Quick actions on ALL statuses (can re-confirm, move from waitlist, etc.)
- `EventRegistrations` component — expandable per-event, lazy-loaded

### Replacement Flow (enhanced)

- When admin approves with email: creates temp user account, profile, team membership, registration
- Replacement person gets `HTP-TEMP-XXXX` ID and email notification
- Added to team automatically, registration set to CONFIRMED
- Replacement details side panel — slide-over with full info (original user, replacement user, temp ID, reason, timeline)
- Replacement requests restricted to MODS/ADMIN only (not team leaders)
- `listAll` endpoint enriched with event name, full user details

### Notification System (foundation)

- `Notification` model in Prisma schema (scope, category, priority, title, message, metadata)
- `notifications.js` service: `notifyOps()`, `notifyAdmin()`, `notifySuperAdmin()`, `notifyGlobal()`
- Hierarchical visibility: OPS sees OPS+GLOBAL, ADMIN sees OPS+ADMIN+GLOBAL, SUPER_ADMIN sees all
- `GET /admin/notifications` endpoint — role-filtered
- `NotificationBell` component in Navbar — bell icon with unread badge, dropdown, 30s polling
- Only visible to privileged roles (hidden for PARTICIPANT)
- Replacement requests trigger `notifyAdmin()` automatically

### OPS Scanner Improvements

- Scan does NOT auto-mark attendance — OPS must press "Mark Present" explicitly
- "Marked by" shows full name (not UUID) on duplicate scan screen
- Attendance lock enforcement — scanner shows "locked" message, disables scanning
- "Issue Badge" renamed to "Issue Stickers" globally
- Team roster screen: proper layout with registered members, toggle attendance, summary, replacement flow
- Replacement form: added email field for existing platform users
- Back buttons on all OPS pages

### Frontend Architecture

- Lazy loading: all non-critical pages use `React.lazy()` + `Suspense`
- `select-none` on body — no text selection globally (inputs exempt)
- All dragging disabled globally (`* { -webkit-user-drag: none }`)
- Back buttons on 14 pages (participant, ops, admin)
- Copy HTP-ID on click in ParticipantCard and Dashboard
- QR canvas responsive fix (fits container, never overflows)

### Participant Dashboard

- Cancel button: only team leader can cancel team registrations
- Copy HTP-ID: styled code block with tap-to-copy
- Responsive: full-width buttons on mobile, stacked layout

### MyQrPage

- Team events: show ONLY team QR (no individual tab)
- Individual events: show only individual QR
- Regenerate button removed (admin-only via API)

### Backend Restrictions

- Walk-in registration restricted to INDIVIDUAL events only
- Phone validation: 10-digit Indian mobile (`/^[6-9]\d{9}$/`)
- OPS activity feed: LOGIN/LOGOUT filtered out
- BigInt serialization fix in monitor analytics
- CSV export: backend returns pre-flattened rows with all personal details
- Frontend export: fixed data extraction (`r.data.data.data`)

### Platform Reset (SUPER_ADMIN only)

- Moved from `/admin/reset` to `/super-admin/reset`
- Danger Zone link only visible to SUPER_ADMIN in admin dashboard
- Three reset levels: PARTICIPANT_RESET, OPERATIONAL_RESET, FULL_EVENT_RESET

### Admin User Inspector

- Slide-over panel opens on user card click
- 6 tabs: Overview, Registrations, Attendance, Teams, QR, Audit
- Role-aware actions: SUPER_ADMIN sees deactivate/reactivate, ADMIN sees "Report" only
- SUPER_ADMIN role hidden from ADMIN view
- Inline role selector and deactivate removed from user list cards

### Setup & Deployment

- Root `.gitignore` created
- `backend/.env.example` updated with all current variables
- `frontend/.env.example` created
- `SETUP.md` — complete setup guide

---

## Changelog — 2026-05-17 (Session 3)

### Root Cause: QR Decode Failures

**Problem:** Camera preview worked, scanner initialized, but QR codes were not being decoded consistently — especially on laptop webcams, Firefox/Linux, and low-light conditions.

**Root cause:** The QR content was a full JWT (~300 characters). At error correction H, this produces a 41×41 module QR code — too dense for reliable decoding on low-resolution cameras. Simple test strings like "HELLO" scanned instantly; the JWT never decoded.

### Fixes Applied

#### 1. QR Payload: JWT → Opaque URI (`htpqr://<qrId>`)
- **Before:** QR encoded a full JWT (~300 chars) containing 5 UUIDs + metadata
- **After:** QR encodes `htpqr://<qrId>` — 43 characters total
- **Density reduction:** ~7× fewer characters → 21×21 module QR vs 41×41 → scans on any camera
- **Security:** All validation (expiry, revocation, event match, registration status) done server-side by DB lookup. Nothing sensitive is in the QR itself.
- **Backward compat:** Legacy JWT tokens still accepted at `POST /qr/scan` — any printed QRs from before this change continue to work.
- **Files changed:** `backend/src/controllers/qr.js` — `getMyQr()`, `getTeamQr()`, `regenerate()`, `scan()`

#### 2. QR Render Quality
- **Error correction:** H → **M** (15% redundancy vs 30% — less dense, still survives partial obstruction)
- **Minimum size:** 512px (was `canvas.offsetWidth || 320`)
- **File changed:** `frontend/src/pages/participant/MyQrPage.jsx`

#### 3. Scanner Decoder Configuration
- **fps:** 10 → **5** (more CPU per frame → better decode reliability)
- **qrbox:** 75% → **90%** of viewport (larger target area)
- **`useBarCodeDetectorIfSupported: true`** — uses native browser `BarcodeDetector` API on Chrome/Android (hardware-accelerated, dramatically faster than JS decoder)
- **Decode logging:** `console.log('QR DETECTED:', ...)` on success; frame failure logged at 2% sample rate
- **File changed:** `frontend/src/pages/ops/OpsQrScanner.jsx`

#### 4. Scanner Flow Fix
- **Before:** `display: none` on the camera viewport div — `html5-qrcode` couldn't measure it, video never rendered
- **After:** `height: 0` when not scanning (div stays in DOM with real layout), `height: auto / minHeight: 300` when scanning
- **Before:** `setScanning(true)` called after `scanner.start()` — div had zero dimensions when `start()` ran
- **After:** `setScanning(true)` called first → React re-renders div with real dimensions → `useEffect` detects `scanning && pendingStart` → calls `_doStart()`
- **Before:** Manual "Stop Scanner" button always visible during scanning
- **After:** Camera auto-stops on first decode. "Stop Camera" only shown as emergency exit. Every result screen has a prominent "📷 Scan Next" button that restarts the camera.

#### 5. OPS Scan Flow: Verify-Then-Confirm (Not Auto-Mark)
- **Before:** Scanning a QR automatically marked the participant as PRESENT — no OPS confirmation step.
- **After:** Scan only **verifies identity** (checks registration, loads participant info). OPS must explicitly press "✓ Mark Present" to confirm attendance.
- **Correct flow:** Scan QR → Verify identity → OPS presses "Mark Present" → Attendance stored → Wristband/Badge available.
- **Backend:** `_handleIndividualQrScan` no longer calls `prisma.attendance.upsert()`. It only updates `QrToken.lastScannedAt` and returns participant info with `registrationId` for the frontend to use.
- **Frontend:** `VerifiedScreen` shows "Mark Present" as the primary action. Wristband/Badge buttons only appear after marking. `handleMarkPresent()` calls `attendanceApi.mark()` and stores the returned `attendanceId` in screen state.

#### 6. "Marked by" Display Fix
- **Before:** `AlreadyCheckedInScreen` showed "Verified by: 0cdb4102…" — a truncated UUID.
- **After:** Backend resolves the marker's full name from their profile. Frontend shows "Marked by: Elavarasan Thandapani" (or HTP-ID as fallback).
- **Backend:** `_handleIndividualQrScan` ALREADY_CHECKED_IN response now includes `markedBy: fullName` instead of `verifiedBy: uuid`.

#### 7. QR Canvas Responsive Fix
- **Before:** QR rendered at minimum 512px — overflowed container on narrow viewports.
- **After:** `renderQr` uses `Math.min(Math.max(offsetWidth, 200), 512)` — fits container, never overflows, never goes below 200px.
- Canvas element has `max-w-full` class to prevent overflow.

#### 8. OPS Scanner UI/UX Overhaul
- **Layout:** `max-w-md` container (448px) with `px-3 sm:px-4` padding, `pb-8` bottom spacing.
- **Shared components:** `StatusRow`, `ParticipantCard`, `ActionBtn` — consistent visual language across all screens.
- **Status icons:** Circular 40×40 badges with colored borders instead of raw emoji — distinct visual identity per state.
- **Buttons:** Loading spinner animation instead of `...` text. Proper disabled states.
- **Team roster:** Progress bar showing present/total ratio. `active:scale-[0.98]` on toggle buttons for tactile mobile feedback.
- **Visual hierarchy:** Identity card → team context → event history → status checklist → actions. Clear separation between information and actions.

#### 9. BigInt Serialization Fix (`monitor.js` analytics)
- **Error:** `TypeError: Do not know how to serialize a BigInt` — crashed the server on `/monitor/analytics`.
- **Cause:** `prisma.$queryRaw` with `COUNT(*)` returns PostgreSQL `bigint` → JavaScript `BigInt` → `JSON.stringify` throws.
- **Fix:** Wrapped `registrationTrend` results in `Number(r.count)` before returning.

#### 10. CSV Export Fix (Flat Columns with Personal Details)
- **Before:** CSV exported `[object Object]` for every row — the frontend was calling `toCSV` on the API response wrapper `{ data, filename, type, total }` instead of the actual data array.
- **Two bugs fixed:**
  1. **Backend:** Export endpoint returned raw Prisma objects with nested relations (`profile`, `event`, `team`, `attendance`). Now returns pre-flattened rows with all personal details as top-level keys.
  2. **Frontend:** `handleExport()` extracted `r.data.data` (the export payload object) instead of `r.data.data.data` (the actual rows array).
- **CSV columns now include:** `htpId, email, fullName, phone, userType, collegeName, department, yearOfStudy, designation, organization, city, eventName, eventDay, teamName, registrationStatus, registeredAt, attendanceStatus, wristbandIssued, badgeIssued, checkedInAt`
- **Participants export also includes:** `role, isActive, profileComplete, createdAt, lastLoginAt, registeredEvents, attendedEvents`

---

## Changelog — 2026-05-17 (Session 2)

### Bug Fixed

#### Single-Tunnel Mode: All Routes Returning 404 (Fixed 2026-05-17)

**Root cause chain:**
1. Both `BACKEND_URL` and `FRONTEND_URL` were set to the same Cloudflare tunnel URL (single-tunnel mode).
2. `SERVE_FRONTEND=true` was missing from `backend/.env` — Express never loaded the static file middleware.
3. Without that middleware, Express had no handler for `/`, `/dashboard`, `/auth/callback`, or any other frontend route.
4. All non-API requests fell through to the 404 handler → `NOT_FOUND: Route not found`.
5. nodemon only watches `.js`/`.json` files by default — it does **not** restart when `.env` changes. Adding the variable had no effect until a manual process restart.

**Fix:**
- Added `SERVE_FRONTEND=true` to `backend/.env`.
- Built the frontend: `cd frontend && npm run build`.
- Killed the running nodemon/node processes and restarted with `npm run dev`.
- Server logs now show `Serving frontend from dist/` on startup confirming the middleware is active.

**Prevention:** When using a single Cloudflare tunnel (same URL for `BACKEND_URL` and `FRONTEND_URL`), `SERVE_FRONTEND=true` is **required**. See Section 5a of DEPLOYMENT.md. After any `.env` change, always restart the server manually — nodemon will not pick it up automatically.

### Features Added

#### 1. Dual QR Architecture (Individual + Team)
- **Individual QR:** `GET /qr/me/:eventId` — returns `htpqr://<qrId>` opaque URI, marks that person present on scan, returns team roster context.
- **Team QR:** `GET /qr/team/:teamId/:eventId` — team-level token, loads full roster on scan, never auto-marks anyone present.
- **Token security:** Payload uses short field names (`eid`, `qid`, `rid`, `tid`), `audience: 'ops'`, `ver: 2`. Token stored as `randomBytes(32)` hash in DB.
- **QR regenerate:** Now participant-accessible (was incorrectly admin-only).
- **MyQrPage:** Shows event name, team name, and a Team QR tab for team events with a clear warning about roster-only behaviour.

#### 2. OPS Scanner — New Screens and States
- **`TeamRosterScreen`** — replaces `PartialTeamScreen`. Handles all team QR states: `TEAM_ROSTER`, `TEAM_ALL_PRESENT`, `TEAM_NONE_PRESENT`, `TEAM_PARTIAL`, `TEAM_LEADER_ABSENT`. Per-member tap-to-toggle with confirm button.
- **`DuplicateActiveScanScreen`** — new screen for `DUPLICATE_ACTIVE_SCAN` state. Shows which desk has the active lock. Flags possible replay attack.
- **`AlreadyCheckedInScreen`** — now shows team context and wristband/badge issuance buttons (previously only showed "Scan Next").
- **`VerifiedScreen`** — now shows full team member roster with present/absent status when an individual QR is scanned on a team event.
- **Toast messages** updated with operational prefixes (`✓`, `⚠`, `🚫`).

---

## Changelog — 2026-05-17

### Features Added

#### 1. Secure Randomized HTP-ID Architecture
- **Problem:** Sequential IDs (`HTP-2026-0001`) leaked participant count, enabled enumeration, and were trivially predictable.
- **Format:** `HTP-YYYY-XXXX` — year prefix + 4-character cryptographically random segment. Example: `HTP-2026-X7K2`.
- **Charset:** `ABCDEFGHJKMNPQRSTUVWXYZ23456789` — 32 characters, excludes `O`, `0`, `I`, `1`, `L`, `U` for visual clarity on badges and wristbands.
- **Randomness:** `crypto.randomInt()` exclusively — `Math.random()` never used.
- **Uniqueness:** DB lookup + retry loop (10 attempts at 4-char, 10 at 6-char fallback). DB `UNIQUE INDEX` is the final enforcement layer.
- **Future scaling:** Automatic fallback to 6-char segment (`HTP-2026-X7K2Q9`) requires no schema changes.
- **Temp IDs:** `HTP-TEMP-XXXX` for walk-in replacements — same charset, same uniqueness guarantee, `UNIQUE INDEX` on `Replacement.tempHtpId`.
- **Validation:** `htpIdSchema` Zod schema exported from `middleware/validate.js` — validates format, rejects invalid chars, normalizes to uppercase. Applied to team invite endpoint.
- **Audit logging:** Every HTP-ID assignment (new user) and temp ID creation logged to `AuditLog` with full metadata.
- **Utilities:** `isValidHtpId()`, `isValidTempHtpId()`, `normalizeHtpId()` exported from `utils/htpId.js`.

#### 2. HTP-ID Migration (Existing Users)
- **Script:** `src/utils/migrateHtpIds.js` — standalone Node.js script, safe to re-run (idempotent).
- **Result:** All 8 existing sequential IDs migrated to randomized format. Zero sequential IDs remain.
- **Audit trail:** Each migration logged to `AuditLog` with `oldValue`, `newValue`, `reason: sequential_to_randomized_migration`.
- **FK safety:** All other tables reference `User.id` (UUID), not `htpId` — zero cascade impact.

#### 3. DB Migration (`20260517_secure_htp_id`)
- `UNIQUE INDEX` on `Replacement.tempHtpId` (partial, `WHERE NOT NULL`)
- Fast lookup `INDEX` on `Replacement.tempHtpId`
- `CHECK CONSTRAINT` on `User.htpId` enforcing new format (`NOT VALID` — applies to new rows only)

#### 4. User Type Badge in Admin Users
- **Frontend:** `AdminUsers.jsx` now shows a `Student` (purple) or `Professional` (yellow) badge inline next to each user's name.
- **Data:** `userType` was already returned by `GET /admin/users` — no API change needed.
- **Fallback:** Users who haven't completed their profile show no badge.

---

## Changelog — 2026-05-15 (Session 2)

### Features Added

#### 1. Year of Study Dropdown
- **Schema:** `Profile.yearOfStudy` changed from `Int?` to `YearOfStudy` enum (`YEAR_I`–`YEAR_IV`).
- **Migration:** `20260515_year_of_study_enum` — converts existing int values to enum.
- **Backend:** `controllers/profile.js` validates enum on `complete` and `update`.
- **Frontend:** `ProfileCompletePage` and `ProfileEditPage` now use `<select>` dropdowns instead of number inputs.

#### 2. Strict Event Capacity Enforcement
- **Backend:** `controllers/registrations.js` uses server-authoritative `EVENT_CAPACITIES` map (DAY1–DAY5). Registration runs inside `$transaction` with team-size-aware slot counting. Throws `CAPACITY_EXCEEDED` error with remaining count.
- **Error handler:** `middleware/errorHandler.js` catches `CAPACITY_EXCEEDED` → 409 with `remaining` field.
- **New endpoint:** `GET /api/v1/registrations/capacity/:eventId` — public, returns `{ capacity, confirmed, remaining, isFull, isOpen }`.
- **Frontend:** `EventDetailPage` shows color-coded capacity bar (green/amber/red) using `event.confirmedCount` from enriched API response.

#### 3. Team Name Validation
- **Backend:** `utils/teamName.js` — banned words list, regex allowlist, normalization pipeline, length rules (3–40 chars).
- **Backend:** `controllers/teams.js` `create()` validates name and performs case-insensitive duplicate check via normalization.
- **Frontend:** `TeamsPage` validates team name client-side in real-time with matching rules.

#### 4. Team Leader Disband (Transactional)
- **Backend:** `controllers/teams.js` `dissolve()` runs full `$transaction`: revokes active QR tokens, cancels team registrations, expires pending invites, deletes team, creates audit log.
- **Frontend:** `TeamsPage` shows `DisbandModal` with explicit warning listing all consequences. Replaces bare `confirm()`.

#### 5. Admin Reactivation
- **Backend:** `controllers/admin.js` `reactivate()` endpoint. Route: `PATCH /api/v1/admin/users/:id/reactivate`.
- **Frontend:** `AdminUsers` shows Reactivate button for inactive users, Deactivate for active.

#### 6. Disable Image Dragging
- **CSS:** `img { -webkit-user-drag: none; user-drag: none; user-select: none; }` in `index.css`.
- **HTML:** `<body ondragstart="return false">` in `index.html`.

#### 7. Sponsor Page
- **New page:** `SponsorsPage.jsx` — title sponsor hero, tier grids (Platinum/Gold/Silver/Tech/Community/Media), dual-direction infinite marquees, become-a-sponsor CTA.
- **New component:** `SponsorMarquee.jsx` — infinite CSS marquee with mask fade edges.
- **CSS:** `@keyframes marqueeLeft/Right` in `index.css`.
- **Route:** `/sponsors` added to `App.jsx`. Sponsors link added to `Navbar`.

#### 8. OPS Auditability
- **Backend:** `controllers/ops.js` `myActivity()` — today's action counts grouped by type + 20 most recent logs.
- **Route:** `GET /api/v1/ops/my-activity`.
- **Frontend:** `OpsDashboard` shows "My OPS Activity" panel with today's counts grid and recent actions log.

#### 9. Events Controller Capacity Enrichment
- **Backend:** `controllers/events.js` `list()` now runs a `groupBy` query to attach `confirmedCount` to each event. `detail()` attaches `confirmedCount` via a separate count query. Both invalidate Redis cache on write.

#### 10. Poster-Centric EventCard Redesign
- **Component:** `EventCard.jsx` fully rewritten — `poster-wrap` with 3:4 aspect ratio, scanline overlay, zoom-on-hover, capacity bar, category badge, closed overlay.
- **CSS:** `.event-poster-card`, `.poster-wrap`, `.poster-img`, `.poster-scanline`, `.poster-placeholder` added to `index.css`.
- **EventsPage:** Simplified to use `EventCard` component. Skeleton loaders match poster aspect ratio.

#### 11. Toast Notification System
- **Hook:** `hooks/useToast.js` — Zustand store with `add/remove/clear`. Auto-dismiss (configurable), persistent for CRITICAL/SECURITY_ALERT types.
- **Component:** `components/ui/ToastContainer.jsx` — renders stacked toasts bottom-right, 7 severity types with distinct colors/animations.
- **CSS:** Full toast system in `index.css` — glassmorphism background, glow borders, `toastIn` slide animation, `toastPulse` for CRITICAL, `toastSecPulse` for SECURITY_ALERT, reduced-motion support.
- **Wired into:** `RootLayout` (global), `TeamsPage`, `DashboardPage`, `EventDetailPage`, `AdminUsers`, `AdminIncidents`.
- **Replaced:** All `alert()` and bare `confirm()` calls across participant, admin, and ops pages.

### Bugs Fixed

#### `alert()`/`confirm()` Calls Across Frontend (Fixed 2026-05-15)
**Bug:** Multiple pages used native `alert()` and `confirm()` — blocked by some browsers, no cyberpunk styling, poor UX.
**Fix:** All replaced with `useToast` hook calls. Destructive confirmations use `window.confirm` as interim (modal-based confirmation already implemented for team disband via `DisbandModal`).

#### Duplicate `btn-danger` CSS Definition (Fixed 2026-05-15)
**Bug:** `btn-danger` was defined twice in `index.css` — once in the original components layer and once appended during session 1.
**Fix:** Removed the duplicate appended definition; the original `.btn`-based definition is canonical.

#### `EventDetailPage` Missing `useEffect`/`useState` Import (Fixed 2026-05-15)
**Bug:** After refactor, `useEffect` and `useState` were missing from imports.
**Fix:** Added `import { useEffect, useState } from 'react'` to `EventDetailPage.jsx`.

---

## Changelog — 2026-05-19 (Session 5)

### SUPER_ADMIN Governance Architecture (Finalized)

The platform governance model is now fully formalized with SUPER_ADMIN as the absolute platform authority:

**Role Hierarchy (final):**
| Role | Authority |
|------|-----------|
| `SUPER_ADMIN` | Ultimate platform governance — infrastructure, security, audit, moderation, analytics, platform lifecycle |
| `ADMIN` | Operational management — participants, events, registrations, attendance, exports |
| `OWASPHTP26` | Event-day operational staff — QR scanning, attendance marking, replacements, incidents |
| `PARTICIPANT` | Self-service — register, teams, QR tickets, certificates |

**SUPER_ADMIN visibility:**
- ALL operational notifications (OPS, ADMIN, GLOBAL scopes)
- ALL participant notification events
- ALL infrastructure and security alerts
- ALL audit logs (unfiltered forensic access via `/super-admin/audit-logs`)
- Full entity lifecycle tracing

**SUPER_ADMIN authority:**
- Override any operational state (attendance, registrations, teams)
- Revoke QR tokens, invalidate sessions, force logout all users
- Modify any user data, assign/revoke roles
- Platform reset (3 levels + notification reset)
- Cache purge, infrastructure health monitoring

**Security principles enforced:**
- Least privilege hierarchy
- Immutable audit logging (SUPER_ADMIN actions are logged like all others)
- SUPER_ADMIN bypasses restrictions, NOT accountability
- SUPER_ADMIN role never revealed in UI — always displays as "ADMIN"

### Notification System (Enhanced)

**SUPER_ADMIN notification visibility:**
- Sees ALL notifications regardless of scope (OPS, ADMIN, SUPER_ADMIN, GLOBAL, PARTICIPANT)
- Complete operational intelligence across the entire platform

**Notification reset:**
- Separate `NOTIFICATION_RESET` action available in SUPER_ADMIN panel
- Endpoint: `POST /super-admin/reset-notifications` with confirmation phrase
- Clears all notification records from database
- Audit logged with count of cleared notifications

**Notification triggers (comprehensive):**
- New registration (notifies SUPER_ADMIN)
- Registration confirmed (notifies SUPER_ADMIN + participant)
- Replacement request/approval
- Incident creation
- Attendance lock changes
- Duplicate QR detection
- Platform reset actions

### Audit Logs — Full Name Display

**Backend changes:**
- `GET /admin/audit-logs` — actor and targetUser now include `profile.fullName`
- `GET /admin/users/:id` — user inspector audit logs include `profile.fullName` for actor/target
- `GET /super-admin/audit-logs` — full forensic logs include `profile.fullName`
- `GET /monitor/ops-activity` — recent logs response includes `actorName` and `targetName` fields
- Auth middleware (`authenticate`) now includes `profile.fullName` in `req.user` for all routes

**Frontend changes:**
- `AdminAuditLogs.jsx` — summary row shows actor/target full name (fallback to HTP-ID)
- `AdminAuditLogs.jsx` — expanded detail shows "Actor Name" and "Target Name" fields
- `AdminMonitor.jsx` (OPS Activity tab) — recent logs table shows full names
- `UserInspector.jsx` (Audit tab) — shows actor/target names with arrow notation

**Notification messages:**
- Registration notifications now include participant's full name instead of UUID slice
- Format: "Registration confirmed for Elavarasan Thandapani" instead of "Registration confirmed for 6c502223"

### Registration Approval Workflow (Clarified)

- Registrations create as `PENDING` — only SUPER_ADMIN confirms
- SUPER_ADMIN can re-confirm status at any time (WAITLISTED → CONFIRMED, etc.)
- Status changes are fully reversible by SUPER_ADMIN
- `SUPER_ADMIN` text never shown in any approval UI

### Navbar & UI Fixes

**Desktop navbar:** Unchanged — public links + auth links + bell + avatar dropdown

**Mobile navbar:**
- Hamburger opens ONLY public links (Events, Sponsors, Rules, Contact)
- Avatar opens account menu separately
- Clicking profile/dashboard from public nav closes the hamburger menu
- Notification bell click-outside closes dropdown (like any standard website)
- All dropdowns close on click-outside

**Schedule page:** Removed — replaced by DNA-style zigzag timeline on homepage

**Homepage timeline:**
- Zigzag/DNA-style layout with alternating left/right cards
- Hover effects: fade, scale, subtle glow
- Responsive: stacks vertically on mobile
- Replaces the separate `/schedule` route entirely

### Responsiveness Improvements

- Mobile-first fixes across 15+ files
- `select-none` on body, all dragging disabled
- Lazy loading via `React.lazy()` + `Suspense` on all non-critical pages
- Copy HTP-ID function on participant dashboard
- CSV export fixed (flat columns with personal details)
- BigInt serialization fix in monitor analytics

### npm Audit Fixes

**Updated dependencies (backend):**
- `express` → 4.22.2
- `cookie-parser` → 1.4.7
- `compression` → 1.8.1
- `morgan` → 1.10.1
- `nodemailer` → 8.0.7
- `express-validator` → 7.3.2

**Remaining (non-actionable):**
- 3 moderate vulnerabilities in Prisma CLI dev tooling (`@hono/node-server`) — not in production runtime. Fixing requires downgrading Prisma to 6.x (breaking change). Safe to ignore.

### Platform Reset (Enhanced)

- Three reset levels: `PARTICIPANT_RESET`, `OPERATIONAL_RESET`, `FULL_EVENT_RESET`
- Separate `NOTIFICATION_RESET` — clears all notifications independently
- All require confirmation phrase "RESET HTP PLATFORM"
- SUPER_ADMIN only — not accessible to ADMIN
- Clears Redis caches, notifications, and relevant DB tables transactionally
- Every reset action is audit logged with metadata


---

## Changelog — 2026-05-20 (Session 6)

### Production-Grade Session Management Architecture

Complete rewrite of the authentication lifecycle with enterprise-grade security practices.

#### Role-Based Session Policy

| Role | Idle Timeout | Absolute Max Lifetime |
|------|-------------|----------------------|
| SUPER_ADMIN | 5 minutes | 6 hours |
| ADMIN | 15 minutes | 12 hours |
| OWASPHTP26 (OPS) | 20 minutes | 12 hours |
| PARTICIPANT | 45 minutes | 24 hours |

#### Backend-Enforced Session Validation (Redis Triple-Key)

Every session is tracked with 3 independent Redis keys:

| Key | Purpose | Behavior |
|-----|---------|----------|
| `htp:session:<id>` | Session exists (stores userId) | Deleted on revocation |
| `htp:session:idle:<id>` | Sliding idle timer | Refreshed on every authenticated API call |
| `htp:session:abs:<id>` | Absolute expiry | Never refreshed — forces re-auth |

Every authenticated request validates all 3 keys. If any is missing → 401 Unauthorized.

#### Rotating Refresh Tokens

- Every `/auth/refresh` call invalidates the old refresh token and issues a new one
- Old token stored in DB is overwritten — reuse of a stale token is detected
- Token reuse triggers immediate session revocation (theft detection)
- New access token + new refresh token issued atomically

#### Session Warning Modal (Frontend)

- 60 seconds before idle expiry → cyberpunk-styled warning modal appears
- Animated countdown timer
- "Stay Logged In" button → refreshes token, resets idle timer
- "Logout" button or countdown reaches 0 → auto-logout, redirect to homepage
- During warning state, background activity does NOT reset the timer

#### Activity Detection

Meaningful events only (not mousemove spam):
- `mousedown` — actual clicks
- `keydown` — actual typing
- `touchstart` — mobile taps
- `scroll` — page scrolling

Each of these resets the idle timer both frontend (UX) and backend (via API call → `touchSession()`).

#### New Auth Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/auth/session` | AUTH | Remaining idle/absolute TTLs for frontend timer |
| GET | `/auth/sessions` | AUTH | Active device list (IP, user-agent, timestamp) |
| POST | `/auth/sessions/logout-others` | AUTH | Revoke all sessions except current |

#### Session Revocation Support

- Manual logout → revokes current session
- Logout other devices → revokes all except current
- Force logout all (SUPER_ADMIN) → revokes all sessions platform-wide
- User deactivation → session rejected on next API call
- Token reuse detection → immediate revocation

#### Device Session Tracking

Each session stores:
- IP address
- User-Agent string
- Creation timestamp
- Last activity (via Redis idle key TTL)

Users can view active sessions via `GET /auth/sessions` and terminate others.

#### Security Controls

| Control | Implementation |
|---------|---------------|
| Token rotation | Every refresh rotates both tokens |
| Replay prevention | Old refresh token invalidated in DB |
| Theft detection | Reuse of old token → revoke entire session |
| Backend enforcement | Redis validates idle + absolute on every request |
| Sliding timeout | Idle timer refreshed on meaningful API activity |
| Absolute cap | Forces re-auth regardless of activity |
| Secure cookies | HttpOnly, Secure, SameSite, path-restricted |
| Session isolation | Each device gets independent session |

### Replacement Flow Fixes

- Removed dead password generation (platform uses Google OAuth only)
- Email to replacement participants now says "Login with Google" instead of sending credentials
- Temp HTP-ID (`HTP-TEMP-XXXX`) auto-upgrades to permanent `HTP-2026-XXXX` on first Google login
- Upgrade is audit-logged with old and new IDs

### Email System Cleanup

**Emails that ARE sent (essential only):**
- Welcome (profile completion)
- Registration Confirmed (admin approval)
- Certificate Issued (post-event)
- Replacement Approved (temp user instructions)

**Emails REMOVED (notification-only now):**
- Registration Cancelled → in-app notification
- Waitlist Promoted → in-app `notifyParticipant()`
- Team Created → nothing (user is on the page)
- Team Invite → in-app `notifyParticipant()`
- Team Member Joined → never called
- Attendance Confirmed → never called

### Email Template Redesign

- Switched from CSS classes to inline styles (Gmail/Outlook compatible)
- Table-based layout for cross-client rendering
- Reusable helper functions: `card()`, `row()`, `btn()`, `note()`, `htpIdBlock()`, `badge()`
- System font stack (Segoe UI, Roboto) for body, monospace for IDs
- Gradient dividers, proper label/value alignment
- No emojis in subject lines
- Consistent dark theme matching the website

### Phone Number Uniqueness

- `Profile.phone` now has a `@unique` constraint in Prisma schema
- Migration normalizes existing phones (strips `+91` prefix) and deduplicates
- Backend validates uniqueness before save (both complete and update)
- Returns `409 CONFLICT: "This phone number is already registered with another account"`

### Input Validation (Frontend)

All input fields now have proper constraints:
- HTP-ID invite: `maxLength={15}`, auto-uppercase, `.slice(0, 15)`
- Phone: digits only, `maxLength={10}`, `inputMode="numeric"`, strips non-numeric
- Full Name: `maxLength={100}`
- City: `maxLength={100}`
- College Name: `maxLength={150}`
- Department: `maxLength={100}`
- Designation: `maxLength={100}`
- Organization: `maxLength={150}`
- Email: `maxLength={100}`, `type="email"`

### Sponsors Page

- Title Sponsor: CloudSEK (logo from CDN, white by default, original colors on hover)
- Platinum Sponsor: "Coming Soon" placeholder with dashed border
- Voucher Sponsor: TryHackMe (logo from CDN)
- Removed all "partners" references — only 3 sponsor tiers
- Marquee strip shows all sponsors with white→color hover effect

### Homepage "How It Works" Section

- 5-step visual guide placed after hero, before timeline
- Responsive: 5 columns on desktop, 2 columns on tablet, 1 column on mobile
- Numbered circles with dashed connector line on desktop
- Hover effects on each step card

### Navbar Fixes

- Desktop avatar dropdown: only shows "Edit Profile" + "Logout" (no duplicate nav links)
- Mobile avatar dropdown: shows full menu (Dashboard, Teams, Admin, Mods, Edit Profile, Logout)
- Eliminates overlap between nav buttons and dropdown on large screens


---

## Changelog — 2026-05-21 (Session 7)

### Event Brochure Posters

- All 5 events now have poster images stored in `frontend/public/brochures/`
- Poster URLs seeded into DB via `seed.js` (field: `event.posterUrl`)
- Event cards on `/events` page show full poster images
- Event detail page shows poster with `object-cover` (fills container on all screens)
- Redis cache (`htp:events:list`) must be cleared after seeding for changes to reflect

**Poster mapping:**
| Event | File |
|-------|------|
| Expert Talk | `/brochures/Expert-tak.jpeg` |
| Masterclass | `/brochures/masterclass.jpeg` |
| CSS Battle | `/brochures/css-battle.jpeg` |
| Wargames CTF | `/brochures/Wargames-CTF.jpeg` |
| ZeroX Hackathon | `/brochures/Zero-X-Hackathon.jpeg` |

### Event Names Updated

- "24-Hour Hackathon" → **ZeroX Hackathon**
- "CTF (Capture The Flag)" → **Wargames CTF**
- Updated in: seed.js, EventTimeline.jsx, database

### EventCard Redesign (Poster-First)

- Cards now show poster only (3:4 aspect ratio, `object-cover`)
- Category badge always visible (top-left)
- Status badge always visible (top-right: Open/Full/Closed)
- On hover (desktop): bottom overlay slides up with event name, date, venue, capacity, "Open Details" button
- On mobile: overlay always visible (no hover on touch devices)
- Poster zooms slightly on hover (`scale-105`)
- Text shadow on event title for readability over poster
- Keyboard accessible via `:focus-within`
- Removed: full info panel below poster, capacity bar, RegStatusPill component

### QR Token Unique Constraint Fix

- `getTeamQr()` now catches P2002 (unique constraint) gracefully
- If a QR token already exists for the registration, fetches it instead of crashing
- No logic change — same behavior for the user, server no longer crashes

### Notification Message Fix

- "registered for event" → "registered for Expert Talk" (includes actual event name)
- Added `name: true` to event select in registration controller

### UI Text Professionalism Pass

**Removed AI-sounding patterns:**
- "OWASP SIST presents - HACKTHEPLANET" → "5-day cybersecurity event series by OWASP SIST"
- "These organisations power the next generation..." → "The organisations behind Hack The Planet 2026"
- "Your journey from sign-up to event day in 5 steps" → "Sign up to event day in 5 steps"
- "Open Event Directory" → "View Events"
- "Contact Team" → "Contact"
- "Register your team now" → "Join HTP 2026"
- Step descriptions shortened (removed verbose explanations)

**Removed internal terminology from UI:**
- "Participant Dashboard" → "Dashboard"
- "Participant" kicker → "Teams"
- "One-time setup" → "Account"
- "Achievements" → "Certificates"
- "Event Directory" → "HTP 2026"

**Error messages professionalized:**
- All participant-facing errors shortened to 2-4 words
- No internal system details exposed
- Examples: "Phone number already in use", "Team name taken", "Already registered", "Not authorized"

### Sponsors Page

- CloudSEK logo: white by default, original colors on hover (CSS `brightness-0 invert`)
- TryHackMe logo: same treatment in marquee
- Removed verbose marketing copy
- Shortened benefit bullets: "Brand Exposure, Talent Access, Community Reach"

### Input Validation (Frontend)

- HTP-ID invite: `maxLength={15}`, auto-uppercase
- Phone: digits only, `maxLength={10}`, `inputMode="numeric"`
- All text fields: appropriate `maxLength` values
- Phone uniqueness enforced (backend + DB constraint)

### Navbar

- Desktop dropdown: only "Edit Profile" + "Logout" (no duplicate nav links)
- Mobile dropdown: full menu


### Team Roster — Per-Member Wristband/Stickers + "Marked By" Attribution

**Backend (`loadTeamRoster`):**
- Each team member now includes `markedBy` (full name of OPS who marked them) and `markedAt` (timestamp)
- Resolved by looking up `attendance.markedById` → user profile

**Frontend (TeamRosterScreen):**

After confirming attendance (or re-scanning when all present):
- Per-member cards show: name, HTP-ID, "Marked by: [OPS name]", time
- Per-member "Wristband" and "Stickers" buttons (disappear once issued)
- Read-only when all members already present (no override, no toggle)
- Absent members still show "Replace" button

**Re-scan behavior (all present):**
- Header shows "ALL PRESENT" instead of "ATTENDANCE CONFIRMED"
- Toggle buttons disabled — attendance cannot be edited
- Shows who marked each member and when
- Wristband/stickers still issuable if not yet done

**Partial team check-in:**
- Attendance is always per-individual, never per-team
- Present members get checked in immediately
- Late members check in when they arrive (individual QR or lookup)
- No team-wide blocking — present members go in, late members follow


### Sponsors CRUD (Admin Panel)

**Database:**
- `Sponsor` model: name, tier, logoUrl, website, tagline, description, sortOrder, isActive
- Tiers: title, platinum, gold, voucher, community
- Migration seeds 3 initial sponsors (CloudSEK, Coming Soon, TryHackMe)

**API:**
| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/sponsors` | PUBLIC | Active sponsors (sorted by sortOrder) |
| GET | `/sponsors/admin` | ADMIN | All sponsors including inactive |
| POST | `/sponsors/admin` | ADMIN | Create sponsor |
| PATCH | `/sponsors/admin/:id` | ADMIN | Update sponsor |
| DELETE | `/sponsors/admin/:id` | ADMIN | Delete sponsor |

**Admin page (`/admin/sponsors`):**
- List all sponsors with logo preview, tier, sort order, active status
- Add/Edit modal: name, tier, logo URL, website, tagline, description, sort order, active toggle
- Delete with confirmation
- All actions audit-logged

**Public sponsors page:**
- Now fetches from API (no longer hardcoded)
- Renders dynamically based on tier
- "Coming Soon" placeholder for sponsors without logos
- Logo white-by-default, original colors on hover

### Event Poster URL (Admin Editable)

- Added "Poster URL" field to admin event edit form
- Included in form state, payload, and DB update
- Change poster anytime from `/admin/events` → Edit → paste URL → Save
- No rebuild needed — served from DB

### Team Registration Confirmation Modal

- Triggers for TEAM events only when leader clicks "Register"
- Shows: event name, team name, size, participation type, all members
- Validates minimum team size (blocks if below)
- Notice: "Show this QR at the registration desk on the day of the event"
- "Registration will be PENDING until approved"
- Cancel / Confirm buttons
- Double-click prevention via ref guard

### Individual Registration Confirmation Modal

- Triggers for INDIVIDUAL events when user clicks "Register"
- Shows: event name, date, venue, participation type, participant name + HTP-ID
- Notice about presenting QR at registration desk
- Cancel / Confirm buttons

### QR Ticket — Event Day Verification Clause

Formal numbered rules displayed below the QR on the ticket page:

**Team events (7 clauses):**
1. Present Team QR at registration desk
2. Each member verified individually
3. Absent members not marked
4. Late members verified on arrival
5. Replacement may be requested subject to approval
6. Replacement must carry valid institution ID
7. Attendance required for certificate eligibility

**Individual events (5 clauses):**
1. Present QR at registration desk
2. Identity and registration verified
3. Attendance confirmed on physical verification only
4. QR is unique — do not share
5. Attendance required for certificate eligibility

### UI Label Changes

- "Format" → "Participation" (everywhere in website)
- "Participant Dashboard" → "Dashboard"
- "Participant" kicker → "Teams"
- "OPS marks each individually" → "Each verified individually"
- All internal role terminology removed from participant-facing UI


### Platform Reset — Confirmation Code Change

- Confirmation phrase changed (not documented here for security)
- UI no longer reveals the phrase — shows only "Enter confirmation code to proceed:" with blank input
- No placeholder, no hint text — only the platform owner knows the code
- Backend validates server-side regardless of frontend

### PWA Install (Privileged Roles Only)

- `manifest.json` added: app name "HTP'26", standalone display, dark theme
- Minimal service worker registered (no offline caching)
- Native browser install prompt suppressed via `preventDefault()`
- Custom "Install as App" button shown only on:
  - Admin Dashboard (SUPER_ADMIN, ADMIN)
  - OPS Dashboard (OWASPHTP26)
- Participants never see any install prompt from the UI
- After installation: button replaced with "App Installed" indicator
- App always fetches from server — changes reflect immediately

### Sponsors — SUPER_ADMIN Only

- Sponsors CRUD restricted to SUPER_ADMIN (not ADMIN)
- "Manage Sponsors" link visible only in SUPER_ADMIN section of admin dashboard
- Backend API endpoints use `isSuperAdmin` middleware
- To give ADMIN access later: change middleware to `isAdmin` (one-line change)


### Rules Agreement Checkbox (Registration)

Both individual and team registration confirmation modals include:
- Checkbox: "I have read and agree to the Rules & Regulations"
- Link opens `/rules` page in a new tab
- "Confirm" button disabled until checkbox is ticked
- Checkbox resets when modal is closed/cancelled
- Ensures every participant acknowledges rules before registration

### Email Template — Inline HTML Removed

- Replacement approval email now uses the styled `sendReplacementApproved` template
- No more raw inline HTML emails — all go through the consistent template system
- Monospace font, dark theme, proper card layout across all emails
- No emojis in any email content


### React Doctor Audit (71/100)

**Critical fixes applied:**
- Em dashes removed from user-facing JSX text (AI-detection tell)
- Thick `border-l-4` side borders reduced to `border-l-2` (AI-detection tell)
- Dead code removed: `SchedulePage.jsx`, `useAuth.js`

**Intentionally left (not bugs):**
- `button-has-type` (152) — cosmetic, no functional impact
- `no-tiny-text` (42) — intentional cyberpunk pixel aesthetic
- `exhaustive-deps` (25) — intentional load-once patterns
- `no-autofocus` (10) — intentional UX for modals
- `useEventStream` cleanup — false positive (EventSource.close() handles it)

**npm audit (7 moderate):**
- `@hono/node-server` (3) — Prisma CLI dev tooling only, not production runtime
- `uuid` (4) — transitive via googleapis, vulnerable code path never triggered
- Both require breaking major version changes — safe to ignore

