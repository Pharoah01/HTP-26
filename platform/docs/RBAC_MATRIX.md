# RBAC Matrix — Cyber Week Platform

## Roles

| Role | Code | Description |
|------|------|-------------|
| Administrator | `ADMIN` | Full platform access |
| Moderations staff | `OWASPHTP26` | Operational staff — displayed as "Mods" in UI (nav label, page kickers, dashboard titles). Backend role code and routes (`/ops/*`) unchanged. |
| Participant | `PARTICIPANT` | Registered attendee |
| Public | `PUBLIC` | Unauthenticated visitor |

---

## Permission Matrix

### Authentication & Profile

| Action | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------|------------|-------------|--------|
| Login (Google OAuth) | ✅ | ✅ | ✅ | ✅ |
| Complete profile | ✅ | ✅ | ✅ | ❌ |
| View own profile | ✅ | ✅ | ✅ | ❌ |
| Edit own profile | ✅ | ✅ | ✅ | ❌ |
| View any user profile | ✅ | 🔶 (limited) | ❌ | ❌ |
| Edit any user profile | ✅ | ❌ | ❌ | ❌ |
| Assign roles | ✅ | ❌ | ❌ | ❌ |
| Revoke roles | ✅ | ❌ | ❌ | ❌ |
| Delete user | ✅ | ❌ | ❌ | ❌ |

### Events

| Action | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------|------------|-------------|--------|
| View public event list | ✅ | ✅ | ✅ | ✅ |
| View event details | ✅ | ✅ | ✅ | ✅ |
| Create event | ✅ | ❌ | ❌ | ❌ |
| Edit event | ✅ | ❌ | ❌ | ❌ |
| Delete event | ✅ | ❌ | ❌ | ❌ |
| Set event capacity | ✅ | ❌ | ❌ | ❌ |
| Lock/unlock event | ✅ | ❌ | ❌ | ❌ |
| View event capacity stats | ✅ | ✅ | ❌ | ❌ |

### Registration

| Action | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------|------------|-------------|--------|
| Register for event | ✅ | ❌ | ✅ | ❌ |
| View own registration | ✅ | ❌ | ✅ | ❌ |
| Cancel own registration | ✅ | ❌ | ✅ | ❌ |
| View all registrations | ✅ | 🔶 (event-day) | ❌ | ❌ |
| Approve/reject registration | ✅ | ❌ | ❌ | ❌ |
| Manual registration override | ✅ | ❌ | ❌ | ❌ |
| Walk-in registration | ✅ | ✅ | ❌ | ❌ |
| Export registrations | ✅ | ❌ | ❌ | ❌ |

### Teams

| Action | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------|------------|-------------|--------|
| Create team | ✅ | ❌ | ✅ | ❌ |
| Join team (via invite) | ✅ | ❌ | ✅ | ❌ |
| Leave team | ✅ | ❌ | ✅ | ❌ |
| Invite team member | ✅ | ❌ | ✅ (leader) | ❌ |
| Remove team member | ✅ | ❌ | ✅ (leader) | ❌ |
| View own team | ✅ | ✅ | ✅ | ❌ |
| View all teams | ✅ | 🔶 (event-day) | ❌ | ❌ |
| Dissolve team | ✅ | ❌ | ✅ (leader) | ❌ |
| Transfer team leadership | ✅ | ❌ | ✅ (leader) | ❌ |

### QR & Attendance

| Action | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------|------------|-------------|--------|
| View own QR ticket | ✅ | ❌ | ✅ | ❌ |
| Scan QR (verify attendance) | ✅ | ✅ | ❌ | ❌ |
| Mark attendance | ✅ | ✅ | ❌ | ❌ |
| Revoke QR | ✅ | ❌ | ❌ | ❌ |
| Regenerate QR | ✅ | ❌ | ✅ (own) | ❌ |
| View attendance records | ✅ | ✅ (event-day) | ✅ (own) | ❌ |
| Lock attendance | ✅ | ❌ | ❌ | ❌ |
| Override attendance | ✅ | ❌ | ❌ | ❌ |
| Export attendance | ✅ | ❌ | ❌ | ❌ |

### Replacements

| Action | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------|------------|-------------|--------|
| Request replacement | ✅ | 🔶 (assist) | ✅ (leader) | ❌ |
| Approve replacement | ✅ | ❌ | ❌ | ❌ |
| Process replacement check-in | ✅ | ✅ | ❌ | ❌ |
| View replacement log | ✅ | 🔶 (own event) | ❌ | ❌ |
| Generate temp HTP-ID (`HTP-TEMP-XXXX`) | ✅ | ❌ | ❌ | ❌ |

### Certificates

| Action | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------|------------|-------------|--------|
| Generate certificates | ✅ | ❌ | ❌ | ❌ |
| Download own certificate | ✅ | ❌ | ✅ (if eligible) | ❌ |
| Revoke certificate | ✅ | ❌ | ❌ | ❌ |
| View certificate eligibility | ✅ | ❌ | ✅ (own) | ❌ |

### Admin & System

| Action | ADMIN | OWASPHTP26 | PARTICIPANT | PUBLIC |
|--------|-------|------------|-------------|--------|
| View audit logs | ✅ | ❌ | ❌ | ❌ |
| View system metrics | ✅ | ❌ | ❌ | ❌ |
| Manage API keys | ✅ | ❌ | ❌ | ❌ |
| View incidents | ✅ | 🔶 (escalate) | ❌ | ❌ |
| Create incident | ✅ | ✅ | ❌ | ❌ |
| Resolve incident | ✅ | ❌ | ❌ | ❌ |
| Manage posters/banners | ✅ | ❌ | ❌ | ❌ |
| View operational dashboard | ✅ | ✅ | ❌ | ❌ |
| View admin dashboard | ✅ | ❌ | ❌ | ❌ |
| View email logs | ✅ | ❌ | ❌ | ❌ |
| Security monitoring | ✅ | ❌ | ❌ | ❌ |
| Backup/restore | ✅ | ❌ | ❌ | ❌ |

---

## ABAC Conditions (Attribute-Based)

Beyond role checks, these attribute conditions apply:

| Resource | Condition |
|----------|-----------|
| Registration | Can only register if event is open + capacity available |
| Team invite | Can only invite if team size < event max |
| QR scan | Valid only on correct event day |
| Certificate download | Only if attendance marked + admin approved |
| Replacement | Only if original registrant is absent + event day active |
| Attendance mark | Only if event is in active window (not locked) |

---

## Role Assignment Rules

- Default role on signup: `PARTICIPANT`
- `OWASPHTP26` assigned manually by `ADMIN` only
- `ADMIN` assigned manually (seeded or via secure admin CLI)
- Role changes are audit-logged
- A user can hold only one primary role
