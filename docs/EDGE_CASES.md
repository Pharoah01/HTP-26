# HackThePlanet — Edge Case Handling Architecture

Production safeguards for real-world participant behavior, team disruptions, attendance issues, RSVP failures, and administrative operations.

---

## Implementation Status

### Critical (Phase 1)

| # | Edge Case | Status | Priority |
|---|-----------|--------|----------|
| 1 | Team Leader Leaves → Disband | 🔲 TODO | Critical |
| 4 | Partial Team Detection | 🔲 TODO | Critical |
| 11 | Capacity Change Auto-Promotion | 🔲 TODO | Critical |
| 19 | Withdrawal After Final RSVP | 🔲 TODO | Critical |
| 20 | No-Show Tracking | 🔲 TODO | Critical |

### Important (Phase 2)

| # | Edge Case | Status | Priority |
|---|-----------|--------|----------|
| 3 | Banned Participant Cascade | ✅ Done | Important |
| 14 | RSVP Non-Response Handling | ✅ Done | Important |
| 18 | Venue Change Notification | ✅ Done | Important |

### Nice-to-Have (Phase 3)

| # | Edge Case | Status | Priority |
|---|-----------|--------|----------|
| 2 | Duplicate Participant Detection | ✅ Done | Nice-to-have |
| 15 | Team RSVP Partial Attendance | ✅ Done | Nice-to-have |
| 16 | Soft Delete Architecture | ✅ Done | Nice-to-have |

### Already Implemented

| # | Edge Case | Status | Notes |
|---|-----------|--------|-------|
| 5 | Multiple Team Participation Prevention | ✅ Done | DB constraint `[teamId, userId]` + `[userId, eventId]` |
| 6 | Team Name Protection | ✅ Done | `teamName.js` utility + unique constraint `[name, eventId]` |
| 7 | QR Screenshot Sharing Prevention | ✅ Done | Expiring QR, replay protection, scan count, session validation |
| 8 | Event-Day Internet Failure | ✅ Done | OPS lookup by HTP-ID, phone, email, name |
| 9 | Phone Dead / QR Unavailable | ✅ Done | OPS manual search + identity verification |
| 10 | Replacement Lock Rule | ✅ Done | Replacement permanent, original gets REPLACED status |
| 12 | Wrong Event QR Scan | ✅ Done | QR contains eventId, scanner validates against selected event |
| 13 | Attendance Correction Workflow | ✅ Done | Admin override endpoint with reason field |
| 17 | Platform Reset Protection | ✅ Done | Confirmation phrase, SUPER_ADMIN only |

---

## Phase 1: Critical Edge Cases

### Edge Case 1: Team Leader Leaves → Team Disbanded

**Trigger:** Team leader calls `POST /teams/:id/leave` or `DELETE /teams/:id`

**Flow:**
```
Team Leader Leaves
  ↓
Team Status → DISBANDED
  ↓
All Team Registrations → CANCELLED
  ↓
All Team Members Notified (email + in-app)
  ↓
RSVP Records Invalidated
  ↓
Team QR Revoked
  ↓
Waitlist Promotion Triggered
  ↓
Audit Log Created
```

**Affected Components:**
- `backend/src/controllers/teams.js` — leave/dissolve logic
- `backend/src/services/notifications.js` — team disband notification
- `backend/src/services/email.js` — team disbanded email template
- SUPER_ADMIN dashboard — disbanded teams log

---

### Edge Case 4: Partial Team Detection

**Trigger:** Team member leaves (not leader) → team drops below `teamMinSize`

**Flow:**
```
Member Leaves Team
  ↓
Team Size < Event.teamMinSize?
  ↓ YES
Status: PARTIAL_TEAM (warning flag)
  ↓
Team Leader Notified
  ↓
Dashboard shows: ⚠ Team Below Recommended Size
  ↓
Leader Options:
  - Recruit Replacements (invite new members)
  - Continue With Smaller Team
  - Withdraw Team
```

**Affected Components:**
- `backend/src/controllers/teams.js` — leave logic + partial detection
- Frontend team page — warning banner
- Admin dashboard — partial teams list

---

### Edge Case 11: Capacity Change Auto-Promotion

**Trigger:** SUPER_ADMIN increases event capacity

**Flow:**
```
Capacity: 160 → 180
  ↓
Calculate: 180 - current_confirmed = slots_to_promote
  ↓
Promote Next N Waitlisted Participants
  ↓
Send Confirmation Notifications
  ↓
Update Statistics
  ↓
Audit Log Created
```

**Affected Components:**
- `backend/src/controllers/events.js` — update handler
- `backend/src/controllers/rsvp.js` — promoteFromWaitlist function (already exists)
- SUPER_ADMIN dashboard — capacity change log

---

### Edge Case 19: Withdrawal After Final RSVP

**Trigger:** Participant with FINAL_CONFIRMED status cancels before event lock

**Flow:**
```
FINAL_CONFIRMED Participant Cancels
  ↓
Check: Event Locked?
  ↓ NO (before lock deadline)
Registration → CANCELLED
  ↓
Release Slot
  ↓
Promote Next Waitlisted
  ↓
Notify Replacement Participant
  ↓
Audit Log Created
```

**Affected Components:**
- `backend/src/controllers/registrations.js` — cancel handler (extend for RSVP statuses)
- Waitlist auto-promotion (already exists)

---

### Edge Case 20: No-Show Tracking

**Trigger:** Event ends → participants with FINAL_CONFIRMED but no check-in

**Logic:**
```
After Event Lock:
  FINAL_CONFIRMED + NOT CHECKED_IN = NO_SHOW
```

**Storage:** Permanent record on Registration status

**Display:**
- Participant Profile (visible to admin)
- Admin Dashboard (no-show count per event)
- Statistics Dashboard

**Affected Components:**
- `backend/src/jobs/cleanup.js` — add no-show detection job
- Admin dashboard — no-show metrics
- SUPER_ADMIN panel — no-show list

---

## Phase 2: Important Edge Cases

### Edge Case 3: Banned Participant Cascade

**Trigger:** SUPER_ADMIN bans a user

**Flow:**
```
User Banned (isActive = false)
  ↓
All Active Registrations → CANCELLED
  ↓
All RSVP Records Invalidated
  ↓
All QR Tokens Revoked
  ↓
Waitlist Promotions Triggered (per event)
  ↓
Team Membership Removed
  ↓
Notifications Sent to Affected Teams
  ↓
Audit Log Created
```

---

### Edge Case 14: RSVP Non-Response Handling

**Configurable per event:**
- `autoDeclineAfterDeadline`: boolean (default: false)
- Deadline timestamps already exist on Event model

**Flow:**
```
RSVP Deadline Passes
  ↓
Check: autoDeclineAfterDeadline?
  ↓ YES
RSVP_PENDING → RSVP_DECLINED (auto)
  ↓
Waitlist Promotion Triggered
  ↓
Audit Log: "auto_declined_unresponsive"
```

**Implementation:** Cron job checks deadlines every 15 minutes.

---

### Edge Case 18: Venue Change Notification

**Trigger:** SUPER_ADMIN updates venue fields (building, floor, room, mapsUrl)

**Flow:**
```
Venue Updated
  ↓
Find All Confirmed Participants for Event
  ↓
Send Venue Update Email
  ↓
In-App Notification
  ↓
Dashboard Updated
  ↓
Audit Log Created
```

---

## Phase 3: Nice-to-Have Edge Cases

### Edge Case 2: Duplicate Participant Detection

**Detection Methods:**
- Same phone number (already blocked by unique constraint)
- Same email (already blocked by unique constraint)
- Name similarity (fuzzy match, flag only)

**Status:** `DUPLICATE_SUSPECT` (flag, not block)
**Visible to:** SUPER_ADMIN only
**Actions:** Approve / Ignore / Merge / Ban

---

### Edge Case 15: Team RSVP Partial Attendance

**Storage:** Per-member RSVP response within team registration
**Display:** Expected attendance count per team in admin/ops dashboards

---

### Edge Case 16: Soft Delete Architecture

**Approach:** Add `deletedAt` timestamp field (null = active)
**Affected models:** Registration, Team, RsvpLog, Attendance
**SUPER_ADMIN can restore** by setting `deletedAt = null`

---

## SUPER_ADMIN Dashboard Requirements

The SUPER_ADMIN panel must display operational intelligence for all edge cases:

| Section | Data |
|---------|------|
| Disbanded Teams | Teams disbanded due to leader leaving |
| Partial Teams | Teams below minimum size |
| Waitlist Promotions | Auto-promoted participants with timestamps |
| No Shows | FINAL_CONFIRMED but not checked in |
| Attendance Corrections | Override history with reasons |
| Capacity Changes | Event capacity modification log |
| Venue Changes | Venue update history |
| Banned Registrations | Cascade effects of user bans |
| RSVP Failures | Non-responsive participants |
| Platform Reset Logs | Reset history |

---

## Audit Logging Requirements

Every edge case action generates an audit record with:

| Field | Description |
|-------|-------------|
| actorId | User who performed the action |
| action | Action type (from AuditAction enum) |
| resource | Affected resource type |
| resourceId | Affected resource ID |
| metadata | JSON with previous state, new state, context |
| ipAddress | Actor's IP |
| userAgent | Actor's device info |
| createdAt | Timestamp |

---

## Security Principles

All edge-case workflows preserve:
- **Data Integrity** — no orphaned records, no inconsistent states
- **Attendance Integrity** — no double-counting, no ghost attendees
- **RSVP Integrity** — responses are permanent, deadlines enforced
- **Team Integrity** — team state always consistent with member state
- **Operational Accountability** — every action traceable to an actor
- **Auditability** — complete history, never hard-deleted
- **Role-Based Authorization** — actions restricted by role hierarchy
