# HackThePlanet Platform — Website Flow Guide

Complete operational flow documentation organized by role and topic.

---

## Table of Contents

1. [Public Visitor Flow](#1-public-visitor-flow)
2. [Participant Flow](#2-participant-flow)
3. [Team Flow](#3-team-flow)
4. [Registration Flow](#4-registration-flow)
5. [QR Ticket Flow](#5-qr-ticket-flow)
6. [Event Day Flow](#6-event-day-flow)
7. [Mods (OWASPHTP26) Flow](#7-mods-owasphtp26-flow)
8. [Admin Flow](#8-admin-flow)
9. [Super Admin Flow](#9-super-admin-flow)
10. [Notification Flow](#10-notification-flow)
11. [Replacement Flow](#11-replacement-flow)
12. [Session & Security Flow](#12-session--security-flow)
13. [Email Flow](#13-email-flow)
14. [Certificate Flow](#14-certificate-flow)

---

## 1. Public Visitor Flow

**What they see (no login required):**

```
Homepage (/)
├── Hero section (event intro)
├── "How It Works" — 5-step guide (Sign In → Profile → Register → QR → Show Up)
├── Event Timeline (DNA-style zigzag layout)
├── Live Countdown to event start
└── CTA: Login with Google / Browse Events

Events Page (/events)
└── Grid of all 5 events with open/closed status, format, capacity

Event Detail (/events/:id)
└── Full event info, rules, team creation/join (if logged in)

Sponsors (/sponsors)
├── Title Sponsor: CloudSEK
├── Platinum Sponsor: Coming Soon
└── Voucher Sponsor: TryHackMe

Rules (/rules)
└── HTP 2026 Rules & Regulations

Contact (/contact)
└── Organizing team contact info
```

---

## 2. Participant Flow

### First-Time User Journey

```
1. Visit homepage → sees "How It Works" section
2. Click "Login with Google" → Google OAuth
3. Redirected to /auth/callback → access token stored
4. Redirected to /profile/complete (mandatory gate)
5. Fill profile: name, phone (unique, 10-digit), city, college/org, department, year
6. Welcome email sent with HTP-ID
7. Redirected to /dashboard
```

### Returning User Journey

```
1. Visit any page → click Login
2. Google OAuth → token issued
3. If profile complete → /dashboard
4. If profile incomplete → /profile/complete
```

### Dashboard (/dashboard)

Shows:
- Identity card (name, HTP-ID with copy button, email, role)
- All registrations with status badges (PENDING, CONFIRMED, CANCELLED)
- QR ticket links (only for CONFIRMED registrations)
- Team summary
- Cancel registration button (team leader only for team events)

### Profile Edit (/profile/edit)

- Editable: phone, city, year, department, college (student) or designation, org (professional)
- Read-only: email, HTP-ID, full name (from Google)
- Phone must be unique across all profiles

---

## 3. Team Flow

### Team Creation (Team Leader)

```
1. Go to /teams or /events/:id
2. Select "Create Team"
3. Enter team name (validated: no banned words, no SQL injection patterns, leet-speak normalized)
4. Team created → invite code generated (UUID)
5. Share invite code with teammates
```

### Joining a Team (Member)

```
Option A: Invite Code
1. Go to /teams
2. Enter invite code → join team

Option B: HTP-ID Invite (leader sends)
1. Leader enters teammate's HTP-ID (max 15 chars, validated format)
2. Teammate sees notification: "You have been invited to join [team] for [event]"
3. Teammate goes to /teams → accepts or rejects invite
```

### Team Constraints

- One team per user per event
- Team size enforced by event's `teamMaxSize`
- Invite expires after 48 hours
- Team locks after registration (no new members can join)
- Only leader can: invite, remove members, dissolve team
- Non-leaders can leave via "Leave Team" button

---

## 4. Registration Flow (RSVP-Driven Architecture)

### Individual Event Registration

```
1. Participant visits event detail page
2. Clicks "Register"
3. Backend checks: event open, not paused, no duplicate
4. If under capacity → CONFIRMED (immediate, email sent)
5. If over capacity → WAITLISTED (with position)
6. Participant sees status on dashboard
```

### Team Event Registration

```
1. Team leader creates team + members join
2. Leader clicks "Register Team"
3. Backend validates: team exists, leader is registering, team size valid
4. All team members get CONFIRMED or WAITLISTED registrations atomically
5. Team invite code locked (no new members)
6. All pending invites expired
```

### RSVP Confirmation (SUPER_ADMIN triggers manually)

```
RSVP Round 1 (Attendance Intent):
1. SUPER_ADMIN goes to /admin/rsvp
2. Selects event → clicks "Trigger RSVP Round 1"
3. All CONFIRMED → RSVP_PENDING
4. Participants receive "Attendance Confirmation" email
5. Dashboard shows "Action Required" with "I Will Attend" / "Cannot Attend"
6. Confirm → RSVP_CONFIRMED
7. Decline → RSVP_DECLINED → waitlist auto-promotes

RSVP Round 2 (Final Commitment):
1. SUPER_ADMIN clicks "Trigger RSVP Round 2"
2. All RSVP_CONFIRMED → FINAL_PENDING
3. Same participant-facing flow
4. Confirm → FINAL_CONFIRMED (QR generated)
5. Decline → FINAL_DECLINED → waitlist auto-promotes
```

### Participant-Facing Language
- No internal jargon shown to participants
- "Action Required" instead of "RSVP"
- "I Will Attend" / "Cannot Attend" instead of "Confirm/Decline"
- No mention of rounds, waitlists, or capacity

### Status Changes (SUPER_ADMIN can force at any time)
- Any status → Any status via `/admin/rsvp` force-status
- Per-event registration panel on `/admin/events` with all status filter tabs

### Waitlist Auto-Promotion

```
Triggered when:
- Participant declines RSVP
- Participant cancels registration
- Participant is banned (cascade)
- Event capacity is increased by SUPER_ADMIN

Flow:
1. System counts active confirmed slots
2. Finds oldest WAITLISTED registration(s)
3. Promotes to CONFIRMED
4. Participant notified + email sent
```

### Capacity Model
- Registrations NEVER close automatically
- Under capacity → CONFIRMED
- Over capacity → WAITLISTED
- SUPER_ADMIN can pause/resume registrations manually
- Capacity changes auto-promote waitlisted participants

---

## 5. QR Ticket Flow

### QR Generation (Participant)

```
1. Registration status = CONFIRMED
2. Participant visits /my-qr/:eventId from dashboard
3. Backend generates QR token: htpqr://<qrId> (43 chars, opaque URI)
4. Token hash stored in DB (QrToken table)
5. QR rendered client-side: black on white, error correction M, 512px
6. Individual events: show individual QR only
7. Team events: show team QR only (no individual tab)
```

### QR Content

```
htpqr://<uuid>
```

- 43 characters total — scans on any camera including laptop webcams
- No sensitive data in the QR itself
- All validation done server-side by DB lookup
- Legacy JWT tokens still accepted (backward compat)

### QR Regeneration

- Admin-only via API (`POST /qr/regenerate/:eventId`)
- Participants cannot regenerate their own QR
- Old token revoked, new one issued

---

## 6. Event Day Flow

### Check-In Process (from participant perspective)

```
1. Arrive at venue with QR ticket on phone
2. Show QR to Mods at registration desk
3. Mods scan QR → verifies identity
4. Mods press "Mark Present" → attendance recorded
5. Mods issue wristband/stickers
6. Participant is checked in
```

### What Participant Sees After Check-In

- Dashboard shows attendance status: PRESENT
- Wristband/stickers issued flags visible

---

## 7. Mods (OWASPHTP26) Flow

> UI label: "Mods" — backend role code: `OWASPHTP26`, routes: `/ops/*`

### Mods Dashboard (/ops)

```
- Select event from dropdown
- Live stats (SSE): confirmed, present, absent, replaced, wristbanded, pending replacements
- Lock status indicator (cannot scan when locked)
- Links to: QR Scanner, Participant Lookup
- LIVE/OFFLINE connection indicator
```

### QR Scanner (/ops/scan)

```
1. Click "Start Scanning" → camera activates
2. Point at participant's QR
3. Scanner decodes QR (fps=5, qrbox=90%, native BarcodeDetector if available)
4. Camera auto-stops on successful decode
5. Backend validates:
   - Parse format (htpqr:// or legacy JWT)
   - Redis revocation check
   - 5s race-condition lock (multi-desk)
   - DB lookup: status, expiry, event match
   - Event lock check
   - QR type detection (individual vs team)
```

### Scan Results

**Individual QR → Verified Screen (green)**
```
- Participant name, HTP-ID, college, user type
- Team roster (if team event) with per-member status
- Buttons: "Mark Present", "Issue Wristband", "Issue Stickers", "Scan Next"
- Attendance is NOT auto-marked — Mods must press "Mark Present"
```

**Team QR → Team Roster Screen (purple)**
```
- Full member list with toggle attendance per member
- Leader absent warning
- Present/absent summary bar
- Buttons: "Confirm Attendance" (marks each individually), "Scan Next"
```

**Already Checked In (yellow)**
```
- Name, HTP-ID, check-in timestamp, "Marked by: [name]"
- Wristband/stickers still available
- Button: "Scan Next"
```

**Duplicate Active Scan (red)**
```
- Same QR scanned at another desk within 5 seconds
- Possible QR sharing/replay attempt
- Button: "Scan Next"
```

**Access Denied / Locked (red/purple)**
```
- Error reason (revoked, wrong event, locked, expired)
- Button: "Scan Next"
```

### Participant Lookup (/ops/lookup)

```
- Search by name, HTP-ID, or email (debounced 300ms)
- Shows all registrations per participant
- "Mark Present" button (manual fallback check-in)
- "Issue Wristband" button per attendance record
- Walk-in registration button (INDIVIDUAL events only)
- Incident creation form
- Replacement request form
```

### Walk-In Registration (Mods)

```
1. Search participant in lookup
2. If no confirmed registration → "Walk-In Registration" button appears
3. Click → POST /ops/walk-in
4. Registers participant + marks PRESENT atomically
5. Only works for INDIVIDUAL events (not team)
```

### Incident Creation (Mods)

```
1. From lookup or scanner duplicate screen
2. Fill: title, description, severity (LOW/MEDIUM/HIGH/CRITICAL)
3. Submit → incident logged
4. Admin notified
```

---

## 8. Admin Flow

### Admin Dashboard (/admin)

```
- Platform metrics: total users, registrations, attendance, incidents
- Per-event capacity bars
- Navigation to all admin sub-pages
- Live platform stats (SSE)
- Danger Zone link (SUPER_ADMIN only → /admin/reset)
```

### User Management (/admin/users)

```
- Search by name/email/HTP-ID
- Paginated (30/page)
- Click user card → User Inspector slide-over panel
  - 6 tabs: Overview, Registrations, Attendance, Teams, QR, Audit
  - Shows full names in audit logs (not UUIDs)
  - SUPER_ADMIN: role change dropdown + deactivate/reactivate
  - ADMIN: "requires elevated permissions" message
```

### Event Management (/admin/events)

```
- Toggle registration open/close per event
- Toggle attendance lock per event
- Create/edit events via full form
- Per-event registration approval panel (SUPER_ADMIN only)
  - Expandable per event, lazy-loaded
  - Filter tabs: PENDING, CONFIRMED, REJECTED, WAITLISTED, CANCELLED
  - Quick status change on any registration
```

### Attendance Management (/admin/attendance)

```
- Per-event attendance list
- Override attendance status with reason (modal)
- Statuses: PRESENT, ABSENT, EXCUSED, REPLACED
```

### Replacements (/admin/replacements)

```
- Status filter tabs: All / REQUESTED / APPROVED / REJECTED / COMPLETED
- Approve modal: enter replacement email or leave blank for walk-in temp ID
- Reject modal: optional reason
- Detail panel: slide-over with full info (original, replacement, temp ID, timeline)
```

### Monitoring Dashboard (/admin/monitor)

```
7 tabs:
- OVERVIEW: 11 metric cards + per-event table with capacity bars
- PARTICIPANTS: searchable/filterable table, expandable rows
- TEAMS: all teams with event filter, expandable member list
- QR MONITOR: active/used/revoked/expired counts, high-scan tokens
- OPS ACTIVITY: action breakdown, top actors (by name), recent 50 logs
- ANALYTICS: event stats, bar charts, college distribution
- EXPORT: JSON/CSV download for registrations, attendance, participants, teams, incidents
```

### Audit Logs (/admin/audit-logs)

```
- Paginated (50/page)
- Filter by action (19 types) + resource (10 types)
- Shows actor/target full names (not HTP-IDs)
- Expandable detail: metadata, IP, user-agent, timestamps
```

### Incidents (/admin/incidents)

```
- View all incidents with severity and status
- Resolve button per incident
```

### Email Logs (/admin/email-logs)

```
- All sent emails logged to DB
- Filter by type, status, search
- Paginated (50/page), expandable rows
```

---

## 9. Super Admin Flow

> SUPER_ADMIN is never revealed in UI — always displays as "ADMIN"

### Everything Admin Can Do, Plus:

- **Registration approval** — only SUPER_ADMIN can confirm PENDING registrations
- **Role changes** — only SUPER_ADMIN can assign/revoke roles
- **User deactivation/reactivation** — only SUPER_ADMIN
- **Platform reset** — 3 levels + notification reset
- **Force logout all users**
- **Cache purge**
- **Full forensic audit logs** (unfiltered)
- **RBAC overview** (role counts + user lists)
- **Platform health** (DB stats, Redis status, uptime)

### Platform Reset (/admin/reset) — SUPER_ADMIN only

```
Three reset levels (all require confirmation phrase "RESET HTP PLATFORM"):

1. PARTICIPANT_RESET
   - Clears: registrations, attendance, QR tokens, team memberships
   - Keeps: user accounts, profiles, events

2. OPERATIONAL_RESET
   - Clears: above + incidents, replacements, certificates
   - Keeps: user accounts, profiles, events

3. FULL_EVENT_RESET
   - Clears: everything except user accounts and profiles
   - Keeps: users, profiles

Separate: NOTIFICATION_RESET
   - Clears all notifications only
```

### Super Admin Exclusive Endpoints

```
GET  /super-admin/health          → DB, Redis, roles, uptime
POST /super-admin/force-logout    → revoke all sessions + clear Redis
POST /super-admin/cache-purge     → clear all htp:* Redis keys
GET  /super-admin/roles           → RBAC overview
GET  /super-admin/audit-logs      → full unfiltered forensic logs
POST /super-admin/reset           → platform reset (3 levels)
POST /super-admin/reset-notifications → clear all notifications
```

---

## 10. Notification Flow

### Two Isolated Systems

**Operational Notifications (privileged roles)**
```
Scope hierarchy:
- SUPER_ADMIN sees: ALL (every scope)
- ADMIN sees: OPS + ADMIN + GLOBAL
- OPS sees: OPS + GLOBAL

Endpoint: GET /admin/notifications
Triggers:
- New registration → notifies SUPER_ADMIN
- Registration confirmed → notifies SUPER_ADMIN
- Replacement requested → notifies ADMIN
- Replacement approved → notifies OPS
- Incident created → notifies ADMIN
```

**Participant Notifications (personal)**
```
Scope: PARTICIPANT (targeted to specific userId)
Endpoint: GET /profile/notifications

Triggers:
- Registration confirmed → "Your registration has been confirmed"
- Waitlist promoted → "A slot opened up and your registration has been confirmed"
- Team invite received → "You have been invited to join [team] for [event]"
```

### Notification Bell (all authenticated users)

```
- Bell icon in navbar with unread count badge
- Click → dropdown with recent notifications
- Mark-as-read on dropdown open
- Click-outside closes dropdown
- 30-second polling interval
- Priority indicators: normal (purple), high (yellow), critical (red)
```

---

## 11. Replacement Flow

### Who Can Request

Only MODS (OWASPHTP26) or ADMIN — not team leaders, not participants.

### Request Flow

```
1. Mods identify absent participant (via lookup or team roster scan)
2. Submit replacement request: { eventId, originalUserId, reason }
3. Admin notified: "Replacement requested for [name]"
4. Request appears in /admin/replacements with status REQUESTED
```

### Approval Flow (Admin)

```
Option A: Replacement email provided (existing or new user)
1. Admin enters replacement person's email in approve modal
2. If email exists on platform → link existing user directly
3. If email is new → create temp account:
   - Generate HTP-TEMP-XXXX ID
   - Create User record with email
   - Parse name/phone/college from reason field
   - Create Profile if name found
   - Email sent: "Login with Google using this email"
4. Swap in team: remove original, add replacement
5. Cancel original's registration
6. Create CONFIRMED registration for replacement
7. Status → APPROVED

Option B: No email (walk-in)
1. Admin leaves email blank
2. Generate HTP-TEMP-XXXX only (no account created)
3. Status → APPROVED
4. Walk-in checks in at desk with temp ID
```

### Temp ID Upgrade (on first Google login)

```
1. Replacement user logs in with Google using the email from approval
2. Passport finds existing account (by email)
3. Detects HTP-TEMP-XXXX prefix
4. Generates permanent HTP-2026-XXXX ID
5. Updates user record atomically
6. Audit logged: temp_id_upgraded_to_permanent
7. User proceeds with permanent ID
```

### Check-In Flow (Mods)

```
1. Mods process replacement at venue: POST /replacements/ops/:id/checkin
2. Original participant: attendance → REPLACED
3. Replacement: attendance → PRESENT
4. Status → COMPLETED
```

---

## 12. Session & Security Flow

### Login Flow

```
1. User clicks "Login with Google"
2. Google OAuth → callback with user profile
3. Backend creates session:
   - Generate session ID (UUID)
   - Sign access token (15 min, contains sub + role + sid)
   - Sign refresh token (24 hr, contains sub + sid)
   - Store session in DB (id, userId, refreshToken, IP, userAgent, expiresAt)
   - Set Redis keys:
     - htp:session:<id> = userId (absolute TTL)
     - htp:session:idle:<id> = "1" (role-based idle TTL)
     - htp:session:abs:<id> = "1" (role-based absolute TTL)
4. Set refresh token as HttpOnly Secure cookie
5. Redirect to frontend with access token in URL
```

### Every API Request

```
1. Frontend sends: Authorization: Bearer <accessToken>
2. Backend middleware:
   - Verify JWT signature + expiry
   - Extract session ID from payload
   - Validate Redis: session exists + idle valid + absolute valid
   - If any missing → 401
   - Touch idle timer (refresh TTL)
   - Load user from DB
   - Attach to req.user
3. Request proceeds to controller
```

### Token Refresh (rotating)

```
1. Access token expires (15 min)
2. Frontend axios interceptor catches 401
3. Calls POST /auth/refresh (cookie sent automatically)
4. Backend:
   - Verify refresh token JWT
   - Validate Redis session state
   - Check DB: token matches stored value
   - If old token reused → REVOKE SESSION (theft detection)
   - Invalidate old refresh token in DB
   - Issue new access token + new refresh token
   - Refresh idle timer
   - Set new cookie
5. Frontend retries original request with new access token
```

### Idle Timeout Warning

```
1. Frontend timer counts down based on role policy
2. 60 seconds before expiry → warning modal appears
3. "Stay Logged In" → calls /auth/refresh → resets timer
4. Countdown reaches 0 → auto-logout → redirect to /
5. During warning, background activity does NOT reset timer
```

### Role-Based Timeouts

| Role | Idle | Absolute Max |
|------|------|-------------|
| SUPER_ADMIN | 5 min | 6 hr |
| ADMIN | 15 min | 12 hr |
| OWASPHTP26 | 20 min | 12 hr |
| PARTICIPANT | 45 min | 24 hr |

### Session Revocation

```
- Manual logout → revokes current session (DB + Redis)
- Logout other devices → POST /auth/sessions/logout-others
- Force logout all → SUPER_ADMIN via /super-admin/force-logout
- User deactivation → next API call returns 401
- Token reuse detection → automatic revocation + audit log
```

---

## 13. Email Flow

### Emails That Are Sent (essential only)

| Email | Trigger | Recipient |
|-------|---------|-----------|
| Welcome | Profile completion | New participant |
| Registration Confirmed | SUPER_ADMIN approves | Participant |
| Certificate Issued | Admin generates certs | Eligible participants |
| Replacement Approved | Admin approves replacement | Replacement person |

### Emails NOT Sent (notification-only)

| Action | Replaced With |
|--------|---------------|
| Registration cancelled | Nothing (user did it themselves) |
| Waitlist promoted | In-app notification |
| Team created | Nothing (user is on the page) |
| Team invite | In-app notification |
| Team member joined | Nothing |
| Attendance confirmed | Nothing |

### Email Template

- Dark theme matching website (inline styles, table layout)
- Cross-client compatible (Gmail, Outlook, Apple Mail)
- Reusable components: card, row, button, note, badge, htpIdBlock
- No emojis in subject lines
- All emails logged to DB (viewable at /admin/email-logs)

---

## 14. Certificate Flow

### Generation (Admin)

```
1. Admin triggers: POST /admin/certificates/generate { eventId }
2. System finds all PRESENT attendees for that event
3. Creates Certificate records with unique cert numbers (CERT-HTP-XXXX)
4. Certificate email sent to each eligible participant
5. Certificates viewable at /certificates
```

### Verification (Public)

```
GET /certificates/verify/:certNumber
→ Returns certificate details if valid
→ Public endpoint — anyone can verify
```

### Current Limitations

- No PDF file generation (certNumber only)
- No download link on certificates page
- Certificates emailed 5 days after event

---

## Summary: Complete User Journey

```
PARTICIPANT:
  Login → Profile → Browse Events → Create/Join Team → Register
  → Wait for approval → Get QR → Show up → Get scanned → Collect stickers
  → Receive certificate (post-event)

MODS (OWASPHTP26):
  Login → Select event → Scan QR → Verify identity → Mark Present
  → Issue wristband/stickers → Handle walk-ins → Report incidents
  → Request replacements for absent members

ADMIN:
  Login → Monitor dashboard → Manage users → Manage events
  → View audit logs → Handle replacements → Export data
  → Resolve incidents → View email logs

SUPER_ADMIN:
  Everything above + Registration approval + Role management
  + Platform reset + Force logout + Cache purge + Health monitoring
  + Full forensic audit + RBAC overview + Notification reset
```

---

## Addendum: Partial Team Check-In (Event Day FAQ)

**Scenario:** Team of 4 arrives, only 2-3 members present. Remaining member is on the way.

**Solution:** Check in whoever is here. The late member checks in when they arrive.

**Flow:**
1. Mods scan team QR → roster shows all 4 members
2. Mods toggle present for the 2-3 who are here
3. Confirm attendance → present members get wristbands/stickers
4. Late member arrives later → shows individual QR or found via lookup
5. Mods mark them present → they get their wristband/stickers
6. Each member's attendance shows who marked them and when

**Key principle:** Attendance is always individual. The team QR is a convenience for loading the roster — it never requires all members to be present simultaneously.

**Re-scan after all present:**
- Shows read-only roster with "Marked by: [OPS name]" per member
- No override allowed from OPS scanner
- Wristband/stickers still issuable if not yet done
- Only admin can override attendance via `/admin/attendance`


---

## Addendum: Admin Sponsors Management

**Route:** `/admin/sponsors`

**Flow:**
1. Admin navigates to Sponsors page from admin dashboard
2. Sees list of all sponsors (active + inactive) with logo, tier, sort order
3. Click "Add Sponsor" → modal form opens
4. Fill: name, tier (title/platinum/gold/voucher/community), logo URL, website, tagline, description, sort order, active toggle
5. Save → sponsor appears on public `/sponsors` page immediately
6. Edit existing → same modal pre-filled
7. Delete → removes from DB (with confirmation)

**Public page behavior:**
- Fetches sponsors from API on load
- Renders by tier: title gets spotlight treatment, platinum/voucher get standard cards
- Sponsors without logos show "Coming Soon" placeholder
- Changes reflect immediately (no rebuild needed)

---

## Addendum: Registration Confirmation Flow

**Individual events:**
1. User clicks "Register"
2. Confirmation modal shows: event, date, venue, participation type, user identity
3. User clicks "Confirm" → registration submitted as PENDING
4. User sees success state

**Team events:**
1. Team leader clicks "Register"
2. Confirmation modal shows: event, team name, size, all members listed
3. Validates minimum team size
4. Leader clicks "Confirm" → all team members registered as PENDING
5. Team invite code locked

