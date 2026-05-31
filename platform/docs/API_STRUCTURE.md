# API Structure — HackThePlanet Platform

Base URL: `https://api.hacktheplanet.in.net/api/v1`

## Auth

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/auth/google` | PUBLIC | Initiate Google OAuth |
| GET | `/auth/google/callback` | PUBLIC | OAuth callback |
| POST | `/auth/refresh` | AUTH | Refresh access token (rotating — invalidates old refresh token, issues new pair) |
| POST | `/auth/logout` | AUTH | Revoke current session |
| GET | `/auth/me` | AUTH | Current user info + session policy |
| GET | `/auth/session` | AUTH | Remaining idle/absolute TTLs for frontend timer |
| GET | `/auth/sessions` | AUTH | Active device list (IP, user-agent, timestamp, current flag) |
| POST | `/auth/sessions/logout-others` | AUTH | Revoke all sessions except current device |

### Session Policy (returned by /auth/me and /auth/refresh)

```json
{
  "sessionPolicy": {
    "idleTimeout": 300,
    "absoluteExpiry": 21600,
    "warningBefore": 60
  }
}
```

Values are in seconds. Role-based:
- SUPER_ADMIN: 5 min idle / 6 hr absolute
- ADMIN: 15 min idle / 12 hr absolute
- OWASPHTP26: 20 min idle / 12 hr absolute
- PARTICIPANT: 45 min idle / 24 hr absolute

## Profile

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/profile/complete` | AUTH | Complete profile after first login |
| GET | `/profile` | AUTH | Get own profile |
| PATCH | `/profile` | AUTH | Update own profile |

## Events (Public)

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/events` | PUBLIC | List all events |
| GET | `/events/:id` | PUBLIC | Event detail by UUID (public URL — hides slug) |
| GET | `/events/slug/:slug` | PUBLIC | Event detail by slug (legacy/admin use) |

## Events (Admin)

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/events` | ADMIN | Create event |
| PATCH | `/events/:id` | ADMIN | Update event |
| DELETE | `/events/:id` | ADMIN | Delete event |
| PATCH | `/events/:id/open` | ADMIN | Toggle registration open/close |
| PATCH | `/events/:id/lock` | ADMIN | Toggle attendance lock |

## Registrations

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/registrations` | PARTICIPANT | Register for event |
| GET | `/registrations/me` | PARTICIPANT | Own registrations |
| DELETE | `/registrations/:id` | PARTICIPANT | Cancel registration (triggers waitlist auto-promotion) |
| GET | `/registrations/capacity/:eventId` | PUBLIC | Capacity info for event |
| GET | `/registrations/admin` | ADMIN | All registrations (paginated) |
| PATCH | `/registrations/admin/:id/status` | ADMIN | Approve/reject |
| GET | `/admin/registrations/export` | ADMIN | CSV export |

## Teams

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/teams` | PARTICIPANT | Create team |
| GET | `/teams/me` | PARTICIPANT | Own team |
| GET | `/teams/invites/me` | PARTICIPANT | My pending invites |
| POST | `/teams/join` | PARTICIPANT | Join via invite code |
| POST | `/teams/:id/invite` | PARTICIPANT (leader) | Invite member by HTP-ID — validated against `HTP-YYYY-XXXX` format, normalized to uppercase |
| POST | `/teams/invites/:id/respond` | PARTICIPANT | Accept/reject invite |
| POST | `/teams/:id/leave` | PARTICIPANT | Leave team (non-leaders only) |
| DELETE | `/teams/:id/members/:userId` | PARTICIPANT (leader) | Remove member |
| DELETE | `/teams/:id` | PARTICIPANT (leader) | Dissolve team (transactional) |
| GET | `/admin/teams` | ADMIN | All teams |

## QR Tokens

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/qr/me/:eventId` | PARTICIPANT | Get individual QR — returns `htpqr://<qrId>` opaque URI |
| GET | `/qr/team/:teamId/:eventId` | PARTICIPANT (member) | Get team QR — returns `htpqr://<qrId>` opaque URI |
| POST | `/qr/regenerate/:eventId` | PARTICIPANT | Regenerate own QR (participant-accessible) |
| POST | `/qr/scan` | OWASPHTP26 | Scan QR — accepts `htpqr://<qrId>` or legacy JWT |
| POST | `/qr/revoke/:tokenId` | ADMIN | Revoke QR |

### QR content format

```
htpqr://<qrId>
```

- 43 characters total — scans instantly on any camera
- No JWT, no UUIDs, no metadata embedded in the QR image
- All validation done server-side by DB lookup
- Legacy JWT tokens still accepted for backward compatibility

### Scan request body

```json
{ "token": "htpqr://3f2a1b4c-...", "eventId": "<uuid>", "deskId": "Desk-1" }
```

`deskId` is optional — used for multi-desk duplicate scan detection.

## Attendance

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/attendance/me` | PARTICIPANT | Own attendance |
| GET | `/attendance/ops/:eventId` | OWASPHTP26 | Event attendance list |
| POST | `/attendance/ops/mark` | OWASPHTP26 | Mark attendance |
| POST | `/attendance/ops/wristband/:id` | OWASPHTP26 | Issue wristband |
| POST | `/attendance/ops/badge/:id` | OWASPHTP26 | Issue badge |
| PATCH | `/attendance/admin/:id/override` | ADMIN | Override attendance with reason |
| PATCH | `/attendance/admin/:eventId/lock` | ADMIN | Lock/unlock attendance |
| GET | `/attendance/admin/export` | ADMIN | Export attendance |

## Replacements

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/replacements` | PARTICIPANT (leader) | Request replacement |
| GET | `/replacements/admin` | ADMIN | All replacement requests |
| PATCH | `/replacements/admin/:id/approve` | ADMIN | Approve replacement |
| PATCH | `/replacements/admin/:id/reject` | ADMIN | Reject replacement |
| POST | `/replacements/ops/:id/checkin` | OWASPHTP26 | Process replacement check-in |

## Certificates

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/certificates/me` | PARTICIPANT | Own certificates |
| GET | `/certificates/:certNumber/verify` | PUBLIC | Verify certificate |
| POST | `/admin/certificates/generate` | ADMIN | Generate certificates |
| PATCH | `/admin/certificates/:id/revoke` | ADMIN | Revoke certificate |

## Admin

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/admin/users` | ADMIN | All users (search, filter, paginated 30/page) |
| GET | `/admin/users/:id` | ADMIN | User detail (includes audit logs with actor/target names) |
| PATCH | `/admin/users/:id/role` | SUPER_ADMIN | Assign role (SUPER_ADMIN only) |
| PATCH | `/admin/users/:id/deactivate` | SUPER_ADMIN | Deactivate user (SUPER_ADMIN only) |
| PATCH | `/admin/users/:id/reactivate` | SUPER_ADMIN | Reactivate deactivated user (SUPER_ADMIN only) |
| GET | `/admin/audit-logs` | ADMIN | Audit logs (filterable, includes actor/target fullName) |
| GET | `/admin/metrics` | ADMIN | Dashboard metrics |
| GET | `/admin/incidents` | ADMIN | All incidents |
| PATCH | `/admin/incidents/:id/resolve` | ADMIN | Resolve incident |
| POST | `/admin/certificates/generate` | ADMIN | Bulk generate certs |
| PATCH | `/admin/certificates/:id/revoke` | ADMIN | Revoke certificate |
| GET | `/admin/certificates` | ADMIN | List certificates |
| GET | `/admin/email-logs` | ADMIN | Email log viewer (filter by type/status/search, paginated 50/page) |
| GET | `/admin/notifications` | ADMIN | Notifications (role-scoped: SUPER_ADMIN sees all, ADMIN sees OPS+ADMIN+GLOBAL, OPS sees OPS+GLOBAL) |
| PATCH | `/admin/notifications/read` | ADMIN | Mark notifications as read |
| GET | `/admin/duplicates` | ADMIN | Duplicate participant detection (phone/name matches) |

## RSVP Management

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/rsvp/respond` | AUTH | Participant responds to RSVP (confirmed/declined) |
| POST | `/rsvp/trigger` | SUPER_ADMIN | Trigger RSVP round (1 or 2) for an event |
| GET | `/rsvp/metrics/:eventId` | ADMIN | RSVP metrics for an event |
| POST | `/rsvp/promote` | SUPER_ADMIN | Manually promote from waitlist |
| POST | `/rsvp/force-status` | SUPER_ADMIN | Force registration status change |
| GET | `/rsvp/export/:eventId` | ADMIN | Export registrations as CSV |

## Super Admin (SUPER_ADMIN only)

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/super-admin/health` | SUPER_ADMIN | Platform health (DB stats, Redis status, role distribution, uptime) |
| POST | `/super-admin/force-logout` | SUPER_ADMIN | Revoke all sessions + clear Redis session keys |
| POST | `/super-admin/cache-purge` | SUPER_ADMIN | Clear all `htp:*` Redis keys |
| GET | `/super-admin/roles` | SUPER_ADMIN | RBAC overview (counts + user lists per role) |
| GET | `/super-admin/audit-logs` | SUPER_ADMIN | Full unfiltered forensic audit logs (includes fullName) |
| POST | `/super-admin/reset` | SUPER_ADMIN | Platform reset (3 levels: PARTICIPANT, OPERATIONAL, FULL_EVENT) |
| POST | `/super-admin/reset-notifications` | SUPER_ADMIN | Clear all notifications |

## Operational (OWASPHTP26 — displayed as "Mods")

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/ops/dashboard/:eventId` | OWASPHTP26 | Operational dashboard stats |
| GET | `/ops/participants/lookup` | OWASPHTP26 | Fast participant lookup |
| POST | `/ops/walk-in` | OWASPHTP26 | Walk-in registration — registers participant and marks PRESENT atomically |
| POST | `/attendance/ops/wristband/:id` | OWASPHTP26 | Mark wristband issued |
| POST | `/attendance/ops/badge/:id` | OWASPHTP26 | Mark badge issued |
| POST | `/ops/incidents` | OWASPHTP26 | Create incident |
| GET | `/ops/my-activity` | OWASPHTP26 | Today's action counts + recent audit log |

## Assets

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| POST | `/admin/assets/upload` | ADMIN | Upload poster/banner |
| DELETE | `/admin/assets/:id` | ADMIN | Delete asset |

## Monitoring (Admin only)

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/monitor/overview` | ADMIN | Extended platform metrics with per-event breakdown |
| GET | `/monitor/participants` | ADMIN | Paginated participant list with full profile + registrations |
| GET | `/monitor/teams` | ADMIN | Paginated team list with members and attendance |
| GET | `/monitor/qr` | ADMIN | QR token stats, high-scan tokens, recently revoked |
| GET | `/monitor/ops-activity` | ADMIN | OPS action breakdown, top actors, recent logs |
| GET | `/monitor/analytics` | ADMIN | Event stats, college distribution, registration trend |
| GET | `/monitor/export` | ADMIN | Export data as JSON (client converts to CSV) |

Server-Sent Events endpoints. Connect once; server pushes updates as they happen.
Auth token passed via `?token=<jwt>` query param (EventSource cannot set headers).

| Method | Endpoint | Role | Description |
|--------|----------|------|-------------|
| GET | `/stream/event/:eventId` | OWASPHTP26 | Live stats for a specific event. Sends initial snapshot then pushes on every attendance/capacity change. |
| GET | `/stream/platform` | ADMIN | Platform-wide live totals (users, registrations, present, incidents). |

### SSE Event format

```
event: stats
data: {"confirmed":42,"present":38,"absent":4,"replaced":0,"wristbanded":35,"pendingReplacements":1}
```

### Heartbeat

A comment line is sent every 30 seconds to keep the connection alive through proxies:
```
: heartbeat
```

## HTP-ID Format

All participant identifiers use the format `HTP-YYYY-XXXX`.

- **Charset:** `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (excludes `O`, `0`, `I`, `1`, `L`, `U`)
- **Randomness:** `crypto.randomInt()` — cryptographically secure
- **Validation:** APIs accepting `htpId` fields validate format and normalize to uppercase. Invalid formats return `VALIDATION_ERROR` (422).
- **Temp IDs:** Walk-in replacements use `HTP-TEMP-XXXX` — same charset and uniqueness guarantee.

---

## Standard Response Format

```json
{
  "success": true,
  "data": {},
  "message": "Optional message",
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100
  }
}
```

## Error Format

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": []
  }
}
```

## Error Codes

| Code | HTTP | Description |
|------|------|-------------|
| `UNAUTHORIZED` | 401 | Not authenticated |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `NOT_FOUND` | 404 | Resource not found |
| `VALIDATION_ERROR` | 422 | Input validation failed |
| `CONFLICT` | 409 | Duplicate resource |
| `CAPACITY_EXCEEDED` | 409 | Event at capacity |
| `EVENT_LOCKED` | 423 | Event/attendance locked |
| `QR_INVALID` | 400 | QR token not found or malformed |
| `QR_EXPIRED` | 400 | QR token has expired |
| `QR_REVOKED` | 400 | QR token has been revoked |
| `QR_WRONG_EVENT` | 400 | QR not valid for the scanned event |
| `QR_ALREADY_SCANNED` | 409 | Duplicate scan |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Server error |
