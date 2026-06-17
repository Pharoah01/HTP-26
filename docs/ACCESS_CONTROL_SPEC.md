# Platform Access Control System — Implementation Spec

## Status: PENDING IMPLEMENTATION

---

## Overview

Three platform-wide operational modes that restrict access by role:
1. **Maintenance Mode** — full lockdown for all except SUPER_ADMIN
2. **Registration Freeze** — read-only for participants, no operational actions
3. **Emergency Lockdown** — read-only for everyone except SUPER_ADMIN

## Core Principle

```
IF role === SUPER_ADMIN → ALWAYS ALLOW (no restrictions ever)
ELSE → Apply mode restrictions
```

---

## Role Hierarchy

```
SUPER_ADMIN (unrestricted, always)
  ↓
ADMIN (restricted during maintenance/lockdown)
  ↓
OWASPHTP26 / MODS (restricted during maintenance/lockdown/freeze)
  ↓
PARTICIPANT (most restricted)
```

---

## Mode 1: Maintenance Mode

**Redis key:** `htp:platform:maintenance`
**Value:** JSON `{ enabled: true, message: "...", eta: "2026-06-20T10:00:00Z", updatedBy: "userId", updatedAt: "..." }`

### Access Matrix

| Role | Access |
|------|--------|
| SUPER_ADMIN | Full unrestricted |
| ADMIN | Blocked → maintenance page |
| MODS | Blocked → maintenance page |
| PARTICIPANT | Blocked → maintenance page |

### Frontend Behavior
- All routes redirect to `/maintenance`
- Maintenance page shows: message + ETA
- SUPER_ADMIN sees a banner "Maintenance Mode Active" but can use all features

### Backend Behavior
- Middleware checks Redis key before processing request
- If `role !== SUPER_ADMIN` → return 503 with maintenance message
- SUPER_ADMIN requests pass through normally

---

## Mode 2: Registration Freeze

**Redis key:** `htp:platform:registration_freeze`
**Value:** JSON `{ enabled: true, message: "...", updatedBy: "userId", updatedAt: "..." }`

### Access Matrix

| Role | Can View | Can Modify |
|------|----------|------------|
| SUPER_ADMIN | Yes | Yes |
| ADMIN | Yes | No (read-only) |
| MODS | Yes | No (read-only) |
| PARTICIPANT | Yes (browse) | No (can't register/RSVP/join teams) |

### Blocked Actions (non-SUPER_ADMIN)
- Register for events
- RSVP responses
- Join/create teams
- Submit consent forms
- Admin approvals
- Attendance marking

### Allowed Actions (everyone)
- Browse website
- View events, sponsors, rules
- View dashboard (read-only)
- View QR tickets (already generated)

---

## Mode 3: Emergency Lockdown

**Redis key:** `htp:platform:emergency_lockdown`
**Value:** JSON `{ enabled: true, message: "...", updatedBy: "userId", updatedAt: "..." }`

### Access Matrix

| Role | Access |
|------|--------|
| SUPER_ADMIN | Full operational control |
| ADMIN | Read-only (no writes) |
| MODS | Read-only (no writes) |
| PARTICIPANT | Read-only public pages only |

---

## Implementation Plan

### Backend

**New middleware:** `src/middleware/platformMode.js`

```javascript
// Pseudo-code
export async function checkPlatformMode(req, res, next) {
  if (req.user?.role === 'SUPER_ADMIN') return next(); // Always bypass

  const maintenance = await redis.get('htp:platform:maintenance');
  if (maintenance?.enabled) return res.status(503).json({ mode: 'maintenance', message: ... });

  const lockdown = await redis.get('htp:platform:emergency_lockdown');
  if (lockdown?.enabled && req.method !== 'GET') return res.status(503).json({ mode: 'lockdown', message: ... });

  const freeze = await redis.get('htp:platform:registration_freeze');
  if (freeze?.enabled && isWriteAction(req)) return res.status(503).json({ mode: 'freeze', message: ... });

  next();
}
```

**New controller:** `src/controllers/platformMode.js`
- `GET /platform/status` — returns current mode (public)
- `POST /platform/maintenance` — enable/disable (SUPER_ADMIN)
- `POST /platform/freeze` — enable/disable (SUPER_ADMIN)
- `POST /platform/lockdown` — enable/disable (SUPER_ADMIN)

**New route:** `src/routes/platform.js`

### Frontend

**New component:** `MaintenancePage.jsx`
- Shows maintenance message + ETA
- Styled with cyberpunk theme

**New hook:** `usePlatformStatus()`
- Fetches `/platform/status` on app load
- Stores in Zustand
- Checked by route guards

**Route guard update:** `ProtectedRoute.jsx`
- Before checking role, check platform mode
- If maintenance and not SUPER_ADMIN → redirect to /maintenance

**SUPER_ADMIN dashboard update:**
- Platform Status panel with toggle switches
- Message editor
- ETA picker
- Current mode indicator

### Database

**No database needed** — use Redis for platform state (instant read/write, no migration needed).

### Audit Logging

Every mode change creates an AuditLog entry:
- action: `UPDATE`
- resource: `platform_mode`
- metadata: `{ mode, enabled, message, eta, previousState }`

---

## SUPER_ADMIN Control Panel UI

```
┌─────────────────────────────────────────┐
│  PLATFORM CONTROLS                      │
├─────────────────────────────────────────┤
│                                         │
│  Maintenance Mode     [ OFF / ON ]      │
│  Message: ___________________________   │
│  ETA:     ___________________________   │
│                                         │
│  Registration Freeze  [ OFF / ON ]      │
│  Message: ___________________________   │
│                                         │
│  Emergency Lockdown   [ OFF / ON ]      │
│  Message: ___________________________   │
│                                         │
│  ─── Status ───                         │
│  Online Users: 47                       │
│  Active Sessions: 52                    │
│  Last Changed By: Jaswanth              │
│  Last Changed At: Jun 1, 2026 15:00    │
│                                         │
└─────────────────────────────────────────┘
```

---

## Testing Checklist

- [ ] SUPER_ADMIN can toggle all three modes
- [ ] Maintenance mode blocks all non-SUPER_ADMIN users
- [ ] Registration freeze allows browsing but blocks writes
- [ ] Emergency lockdown blocks all writes for non-SUPER_ADMIN
- [ ] SUPER_ADMIN is never affected by any mode
- [ ] Frontend shows appropriate messages per mode
- [ ] Audit logs created for every state change
- [ ] Redis-based (instant, no migration)
- [ ] Mode persists across server restarts (Redis persistence)
