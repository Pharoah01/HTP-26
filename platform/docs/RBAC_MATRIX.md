# RBAC Matrix — Hack The Planet Platform

## Roles

| Role | Code | Description |
|------|------|-------------|
| Super Administrator | `SUPER_ADMIN` | Ultimate platform authority — infrastructure, security, audit, RBAC, platform lifecycle. Hidden from UI (displays as ADMIN). |
| Administrator | `ADMIN` | Operational management — participants, events, registrations, attendance, exports |
| Moderations staff | `OWASPHTP26` | Operational staff — displayed as "Mods" in UI (nav label, page kickers, dashboard titles). Backend role code and routes (`/ops/*`) unchanged. |
| Participant | `PARTICIPANT` | Registered attendee |
| Public | `PUBLIC` | Unauthenticated visitor |

---

## Role Hierarchy

```
SUPER_ADMIN (sees everything, controls everything)
    └── ADMIN (operational management, subordinate to SUPER_ADMIN)
        └── OWASPHTP26 (event-day operations only)
            └── PARTICIPANT (self-service only)
```

**Key governance principles:**
- SUPER_ADMIN bypasses restrictions, NOT accountability (all actions are audit-logged)
- SUPER_ADMIN role is NEVER revealed in any UI — always displays as "ADMIN"
- Only SUPER_ADMIN can: change roles, deactivate users, access platform reset, access `/super-admin/*` routes
- ADMIN cannot see that SUPER_ADMIN exists

---

## Permission Matrix

### Authentication & Profile

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| Login (Google OAuth) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Complete profile | ✅ | ✅ | ✅ | ✅ | ❌ |
| View own profile | ✅ | ✅ | ✅ | ✅ | ❌ |
| Edit own profile | ✅ | ✅ | ✅ | ✅ | ❌ |
| View any user profile | ✅ | ✅ | 🔶 (limited) | ❌ | ❌ |
| Edit any user profile | ✅ | ✅ | ❌ | ❌ | ❌ |
| Assign roles | ✅ | ❌ | ❌ | ❌ | ❌ |
| Revoke roles | ✅ | ❌ | ❌ | ❌ | ❌ |
| Deactivate/reactivate user | ✅ | ❌ | ❌ | ❌ | ❌ |

### Events

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| View public event list | ✅ | ✅ | ✅ | ✅ | ✅ |
| View event details | ✅ | ✅ | ✅ | ✅ | ✅ |
| Create event | ✅ | ✅ | ❌ | ❌ | ❌ |
| Edit event | ✅ | ✅ | ❌ | ❌ | ❌ |
| Delete event | ✅ | ✅ | ❌ | ❌ | ❌ |
| Set event capacity | ✅ | ✅ | ❌ | ❌ | ❌ |
| Lock/unlock event | ✅ | ✅ | ❌ | ❌ | ❌ |
| View event capacity stats | ✅ | ✅ | ✅ | ❌ | ❌ |

### Registration

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| Register for event | ✅ | ❌ | ❌ | ✅ | ❌ |
| View own registration | ✅ | ❌ | ❌ | ✅ | ❌ |
| Cancel own registration | ✅ | ❌ | ❌ | ✅ | ❌ |
| View all registrations | ✅ | ✅ | 🔶 (event-day) | ❌ | ❌ |
| Approve/reject registration | ✅ | ❌ | ❌ | ❌ | ❌ |
| Manual registration override | ✅ | ✅ | ❌ | ❌ | ❌ |
| Walk-in registration | ✅ | ✅ | ✅ | ❌ | ❌ |
| Export registrations | ✅ | ✅ | ❌ | ❌ | ❌ |

### Teams

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| Create team | ✅ | ❌ | ❌ | ✅ | ❌ |
| Join team (via invite) | ✅ | ❌ | ❌ | ✅ | ❌ |
| Leave team | ✅ | ❌ | ❌ | ✅ | ❌ |
| Invite team member | ✅ | ❌ | ❌ | ✅ (leader) | ❌ |
| Remove team member | ✅ | ❌ | ❌ | ✅ (leader) | ❌ |
| View own team | ✅ | ✅ | ✅ | ✅ | ❌ |
| View all teams | ✅ | ✅ | 🔶 (event-day) | ❌ | ❌ |
| Dissolve team | ✅ | ❌ | ❌ | ✅ (leader) | ❌ |

### QR & Attendance

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| View own QR ticket | ✅ | ❌ | ❌ | ✅ | ❌ |
| Scan QR (verify attendance) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Mark attendance | ✅ | ✅ | ✅ | ❌ | ❌ |
| Revoke QR | ✅ | ✅ | ❌ | ❌ | ❌ |
| Regenerate QR | ✅ | ✅ | ❌ | ❌ | ❌ |
| View attendance records | ✅ | ✅ | ✅ (event-day) | ✅ (own) | ❌ |
| Lock attendance | ✅ | ✅ | ❌ | ❌ | ❌ |
| Override attendance | ✅ | ✅ | ❌ | ❌ | ❌ |
| Export attendance | ✅ | ✅ | ❌ | ❌ | ❌ |

### Replacements

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| Request replacement | ✅ | ✅ | ✅ | ❌ | ❌ |
| Approve replacement | ✅ | ✅ | ❌ | ❌ | ❌ |
| Process replacement check-in | ✅ | ✅ | ✅ | ❌ | ❌ |
| View replacement log | ✅ | ✅ | 🔶 (own event) | ❌ | ❌ |
| Generate temp HTP-ID | ✅ | ✅ | ❌ | ❌ | ❌ |

### Certificates

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| Generate certificates | ✅ | ✅ | ❌ | ❌ | ❌ |
| Download own certificate | ✅ | ❌ | ❌ | ✅ (if eligible) | ❌ |
| Revoke certificate | ✅ | ✅ | ❌ | ❌ | ❌ |
| View certificate eligibility | ✅ | ✅ | ❌ | ✅ (own) | ❌ |

### Notifications

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| View ALL notifications | ✅ | ❌ | ❌ | ❌ | ❌ |
| View OPS+ADMIN+GLOBAL notifications | ❌ | ✅ | ❌ | ❌ | ❌ |
| View OPS+GLOBAL notifications | ❌ | ❌ | ✅ | ❌ | ❌ |
| View own notifications | ✅ | ✅ | ✅ | ✅ | ❌ |
| Mark notifications read | ✅ | ✅ | ✅ | ✅ | ❌ |
| Reset all notifications | ✅ | ❌ | ❌ | ❌ | ❌ |

### Admin & System

| Action | SUPER_ADMIN | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------------|-------|------------|-------------|--------|
| View audit logs | ✅ | ✅ | ❌ | ❌ | ❌ |
| View full forensic audit logs | ✅ | ❌ | ❌ | ❌ | ❌ |
| View system metrics | ✅ | ✅ | ❌ | ❌ | ❌ |
| View incidents | ✅ | ✅ | 🔶 (escalate) | ❌ | ❌ |
| Create incident | ✅ | ✅ | ✅ | ❌ | ❌ |
| Resolve incident | ✅ | ✅ | ❌ | ❌ | ❌ |
| View operational dashboard | ✅ | ✅ | ✅ | ❌ | ❌ |
| View admin dashboard | ✅ | ✅ | ❌ | ❌ | ❌ |
| View monitoring dashboard | ✅ | ✅ | ❌ | ❌ | ❌ |
| View email logs | ✅ | ✅ | ❌ | ❌ | ❌ |
| Platform health check | ✅ | ❌ | ❌ | ❌ | ❌ |
| Force logout all users | ✅ | ❌ | ❌ | ❌ | ❌ |
| Cache purge | ✅ | ❌ | ❌ | ❌ | ❌ |
| Platform reset | ✅ | ❌ | ❌ | ❌ | ❌ |
| Notification reset | ✅ | ❌ | ❌ | ❌ | ❌ |
| View RBAC overview | ✅ | ❌ | ❌ | ❌ | ❌ |

---

## ABAC Conditions (Attribute-Based)

Beyond role checks, these attribute conditions apply:

| Resource | Condition |
|----------|-----------|
| Registration | Can only register if event is open + capacity available |
| Registration approval | Only SUPER_ADMIN can confirm PENDING registrations |
| Team invite | Can only invite if team size < event max |
| QR scan | Valid only on correct event day |
| Certificate download | Only if attendance marked + admin approved |
| Replacement request | Only MODS/ADMIN can request (not team leaders) |
| Replacement | Only if original registrant is absent + event day active |
| Attendance mark | Only if event is in active window (not locked) |
| Walk-in registration | Only for INDIVIDUAL events (not team events) |
| Cancel team registration | Only team leader can cancel |

---

## Role Assignment Rules

- Default role on signup: `PARTICIPANT`
- `OWASPHTP26` assigned by `SUPER_ADMIN` only (via role change in User Inspector)
- `ADMIN` assigned by `SUPER_ADMIN` only
- `SUPER_ADMIN` assigned via CLI utility (`promoteSuperAdmin.js`) or direct DB update
- Role changes are audit-logged with old and new role in metadata
- A user can hold only one primary role
- SUPER_ADMIN role is never visible in any UI dropdown or display

---

## Super Admin Exclusive Routes

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/super-admin/health` | Platform health (DB, Redis, roles, uptime) |
| POST | `/super-admin/force-logout` | Revoke all sessions + clear Redis |
| POST | `/super-admin/cache-purge` | Clear all `htp:*` Redis keys |
| GET | `/super-admin/roles` | RBAC overview (counts + user lists per role) |
| GET | `/super-admin/audit-logs` | Full unfiltered forensic audit logs |
| POST | `/super-admin/reset` | Platform reset (3 levels) |
| POST | `/super-admin/reset-notifications` | Clear all notifications |

All require `SUPER_ADMIN` role. All actions are audit-logged.
