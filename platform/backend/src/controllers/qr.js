import { randomBytes } from 'crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db.js';
import { redis, KEYS, TTL } from '../config/redis.js';
import { signQrToken, verifyQrToken } from '../utils/jwt.js';
import { ok, created, notFound, conflict, forbidden, fail } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { publish, CHANNELS } from '../services/eventBus.js';
import { notifyAdmin } from '../services/notifications.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Secure random token stored in DB — never the raw JWT
function generateTokenHash() {
  return randomBytes(32).toString('hex');
}

// Build the signed JWT payload for an individual QR
// Does NOT expose: email, phone, internal metadata
function buildIndividualQrPayload({ userId, htpId, eventId, qrId, regId }) {
  return {
    sub: userId,       // participant UUID
    htpId,             // HTP-YYYY-XXXX (randomized, not sequential)
    eid: eventId,      // event UUID
    qid: qrId,         // QR record UUID
    rid: regId,        // registration UUID
    qrType: 'individual',
    ver: 2,            // token version — increment on breaking payload changes
  };
}

// Build the signed JWT payload for a team QR
function buildTeamQrPayload({ teamId, eventId, qrId }) {
  return {
    tid: teamId,       // team UUID
    eid: eventId,      // event UUID
    qid: qrId,         // QR record UUID
    qrType: 'team',
    ver: 2,
  };
}

// Upsert a QR record for a registration
async function _issueIndividualQr(userId, eventId, registrationId) {
  return prisma.qrToken.upsert({
    where: { registrationId },
    create: {
      userId, eventId, registrationId,
      token: generateTokenHash(),
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    },
    update: {
      token: generateTokenHash(),
      status: 'ACTIVE',
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });
}

// Load full team member attendance state for a given event
async function loadTeamRoster(team, eventId) {
  const members = await Promise.all(
    team.members.map(async (m) => {
      const [att, reg] = await Promise.all([
        prisma.attendance.findUnique({ where: { userId_eventId: { userId: m.userId, eventId } } }),
        prisma.registration.findUnique({ where: { userId_eventId: { userId: m.userId, eventId } } }),
      ]);

      // Resolve who marked this member present
      let markedByName = null;
      if (att?.markedById) {
        const marker = await prisma.user.findUnique({
          where: { id: att.markedById },
          select: { profile: { select: { fullName: true } }, htpId: true },
        });
        markedByName = marker?.profile?.fullName ?? marker?.htpId ?? null;
      }

      return {
        userId: m.userId,
        htpId: m.user.htpId,
        fullName: m.user.profile?.fullName ?? null,
        registrationId: reg?.id ?? null,
        attendanceId: att?.id ?? null,
        present: att?.status === 'PRESENT',
        markedAt: att?.markedAt ?? null,
        markedBy: markedByName,
        wristbandIssued: att?.wristbandIssued ?? false,
        badgeIssued: att?.badgeIssued ?? false,
        isLeader: m.userId === team.leaderId,
      };
    })
  );

  const presentCount = members.filter((m) => m.present).length;
  const isLeaderAbsent = !members.find((m) => m.isLeader)?.present;
  const isPartial = presentCount < members.length;

  return {
    id: team.id,
    name: team.name,
    size: members.length,
    members,
    presentCount,
    isPartial,
    isLeaderAbsent,
    leaderId: team.leaderId,
    leaderHtpId: team.leader?.htpId,
    leaderName: team.leader?.profile?.fullName,
  };
}

// Fire-and-forget SSE stats publish after any attendance change
async function publishStats(eventId) {
  try {
    const [confirmed, present, absent, replaced, wristbanded, pendingReplacements] = await Promise.all([
      prisma.registration.count({ where: { eventId, status: 'CONFIRMED' } }),
      prisma.attendance.count({ where: { eventId, status: 'PRESENT' } }),
      prisma.attendance.count({ where: { eventId, status: 'ABSENT' } }),
      prisma.attendance.count({ where: { eventId, status: 'REPLACED' } }),
      prisma.attendance.count({ where: { eventId, wristbandIssued: true } }),
      prisma.replacement.count({ where: { eventId, status: { in: ['REQUESTED', 'APPROVED'] } } }),
    ]);
    await publish(CHANNELS.event(eventId), {
      type: 'stats',
      confirmed, present, absent, replaced, wristbanded, pendingReplacements,
    });
    const [totalUsers, totalRegistrations, totalAttendance, openIncidents] = await Promise.all([
      prisma.user.count(),
      prisma.registration.count({ where: { status: 'CONFIRMED' } }),
      prisma.attendance.count({ where: { status: 'PRESENT' } }),
      prisma.incident.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
    ]);
    await publish(CHANNELS.platform(), { type: 'stats', totalUsers, totalRegistrations, totalAttendance, openIncidents });
  } catch { /* never crash the main request */ }
}

// ─── Individual QR — GET /qr/me/:eventId ─────────────────────────────────────
// QR content: htpqr://<qrId>  (36 chars — minimal, scannable on any camera)
// All validation happens server-side by looking up the QR record.
// The JWT is no longer embedded in the QR itself.
export async function getMyQr(req, res) {
  const { eventId } = req.params;

  const registration = await prisma.registration.findUnique({
    where: { userId_eventId: { userId: req.user.id, eventId } },
    include: { event: { select: { name: true, format: true } }, team: { select: { name: true } } },
  });
  if (!registration || !['CONFIRMED', 'RSVP_CONFIRMED', 'FINAL_CONFIRMED'].includes(registration.status)) {
    return notFound(res, 'Registration not confirmed');
  }

  let qrRecord = await prisma.qrToken.findUnique({ where: { registrationId: registration.id } });

  if (!qrRecord || qrRecord.status === 'EXPIRED') {
    qrRecord = await _issueIndividualQr(req.user.id, eventId, registration.id);
  }

  if (qrRecord.status === 'REVOKED') {
    return forbidden(res, 'QR revoked. Contact organizers.');
  }

  // QR content: opaque URI — just the record ID, no JWT, no UUIDs in payload
  // Format: htpqr://<qrId>
  // ~43 chars total — scans instantly on any camera
  const qrContent = `htpqr://${qrRecord.id}`;

  return ok(res, {
    token: qrContent,        // what gets encoded into the QR image
    qrId: qrRecord.id,
    qrType: 'individual',
    expiresAt: qrRecord.expiresAt,
    eventName: registration.event.name,
    eventFormat: registration.event.format,
    teamName: registration.team?.name ?? null,
  });
}

// ─── Team QR — GET /qr/team/:teamId/:eventId ─────────────────────────────────
// Returns a team-level QR token. Scanning this shows the full team roster
// with per-member attendance controls. Does NOT auto-mark anyone present.
export async function getTeamQr(req, res) {
  const { teamId, eventId } = req.params;

  // Verify requester is a member of this team
  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: req.user.id } },
  });
  if (!membership) return forbidden(res, 'Not a team member');

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      members: { include: { user: { select: { id: true, htpId: true, profile: { select: { fullName: true } } } } } },
    },
  });
  if (!team || team.eventId !== eventId) return notFound(res, 'Team not found');

  // Verify team has a confirmed registration for this event
  const anyConfirmed = await prisma.registration.findFirst({
    where: { teamId, eventId, status: { in: ['CONFIRMED', 'RSVP_CONFIRMED', 'FINAL_CONFIRMED'] } },
  });
  if (!anyConfirmed) return notFound(res, 'Registration not confirmed');

  // Issue or reuse team QR token (stored in QrToken with userId = leader)
  let qrRecord = await prisma.qrToken.findFirst({
    where: { eventId, userId: team.leaderId, status: { in: ['ACTIVE', 'USED'] } },
    orderBy: { issuedAt: 'desc' },
  });

  // Only issue a new team QR if none exists or it's expired/revoked
  if (!qrRecord || qrRecord.status === 'EXPIRED') {
    try {
      qrRecord = await prisma.qrToken.create({
        data: {
          userId: team.leaderId,
          eventId,
          registrationId: anyConfirmed.id,
          token: generateTokenHash(),
          status: 'ACTIVE',
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });
    } catch (e) {
      if (e.code === 'P2002') {
        qrRecord = await prisma.qrToken.findUnique({ where: { registrationId: anyConfirmed.id } });
      } else {
        throw e;
      }
    }
  }

  if (qrRecord.status === 'REVOKED') {
    return forbidden(res, 'QR revoked. Contact organizers.');
  }

  // QR content: opaque URI — just the record ID
  const qrContent = `htpqr://${qrRecord.id}`;

  return ok(res, {
    token: qrContent,
    qrId: qrRecord.id,
    qrType: 'team',
    teamName: team.name,
    memberCount: team.members.length,
    expiresAt: qrRecord.expiresAt,
  });
}

// ─── Regenerate — POST /qr/regenerate/:eventId ───────────────────────────────
// Available to the participant themselves (not admin-only)
export async function regenerate(req, res) {
  const { eventId } = req.params;

  const registration = await prisma.registration.findUnique({
    where: { userId_eventId: { userId: req.user.id, eventId } },
  });
  if (!registration || !['CONFIRMED', 'RSVP_CONFIRMED', 'FINAL_CONFIRMED'].includes(registration.status)) {
    return notFound(res, 'No confirmed registration');
  }

  // Revoke old active tokens
  await prisma.qrToken.updateMany({
    where: { userId: req.user.id, eventId, status: 'ACTIVE' },
    data: { status: 'REVOKED', revokedAt: new Date(), revokeReason: 'regenerated_by_participant' },
  });

  const qrRecord = await _issueIndividualQr(req.user.id, eventId, registration.id);
  const qrContent = `htpqr://${qrRecord.id}`;

  await audit({
    actorId: req.user.id,
    action: 'UPDATE',
    resource: 'qr_token',
    resourceId: qrRecord.id,
    metadata: { action: 'regenerate', qrType: 'individual' },
    req,
  });
  return ok(res, { token: qrContent, qrId: qrRecord.id, qrType: 'individual' });
}

// ─── Scan — POST /qr/scan ─────────────────────────────────────────────────────
// Accepts: htpqr://<qrId>  (new opaque format — tiny, scannable)
// Also accepts: legacy JWT tokens (backward compat for any printed QRs)
// All validation is done by DB lookup — no JWT parsing needed for new format.
export async function scan(req, res) {
  const { token, eventId, deskId } = req.body;
  const deskLabel = deskId || req.user.id;

  // ── 1. Parse token — opaque URI or legacy JWT ─────────────────────────────
  let qrId;
  let isLegacyJwt = false;
  let legacyPayload = null;

  if (token.startsWith('htpqr://')) {
    // New format: htpqr://<qrId>
    qrId = token.slice(8).trim();
    if (!qrId || qrId.length < 10) {
      return fail(res, 400, 'QR_INVALID', 'Invalid QR token format');
    }
  } else {
    // Legacy JWT format — still supported for backward compat
    // Try with audience first, then without (for tokens issued before audience was added)
    isLegacyJwt = true;
    try {
      legacyPayload = verifyQrToken(token);
    } catch {
      // Retry without audience enforcement — handles tokens from before audience was added
      try {
        legacyPayload = jwt.verify(token, process.env.QR_SECRET, {
          issuer: 'hacktheplanet-qr',
        });
      } catch {
        // Also try old issuer name used before the rename
        try {
          legacyPayload = jwt.verify(token, process.env.QR_SECRET);
        } catch {
          return fail(res, 400, 'QR_INVALID', 'Invalid or expired QR token');
        }
      }
    }
    qrId = legacyPayload.qid ?? legacyPayload.qrId;
  }

  // ── 2. Redis revocation fast-path ─────────────────────────────────────────
  const isRevoked = await redis.get(KEYS.qrRevoked(qrId));
  if (isRevoked) {
    await audit({ actorId: req.user.id, action: 'SCAN', resource: 'qr_token', resourceId: qrId, metadata: { result: 'REVOKED', eventId }, req });
    return fail(res, 400, 'QR_REVOKED', 'QR has been revoked');
  }

  // ── 3. Simultaneous scan race-condition lock (5s window) ──────────────────
  const activeScanKey = KEYS.qrActiveScan(qrId);
  const activeScan = await redis.get(activeScanKey);
  if (activeScan && activeScan !== deskLabel) {
    await audit({ actorId: req.user.id, action: 'SCAN', resource: 'qr_token', resourceId: qrId, metadata: { result: 'DUPLICATE_ACTIVE_SCAN', currentDesk: deskLabel, otherDesk: activeScan, eventId }, req });
    notifyAdmin('Duplicate QR Detected', `Same QR active at desks ${deskLabel} and ${activeScan}`, 'qr', { qrId, eventId });
    return ok(res, { state: 'DUPLICATE_ACTIVE_SCAN', currentDesk: deskLabel, otherDesk: activeScan });
  }
  await redis.setex(activeScanKey, TTL.qrActiveScan, deskLabel);

  // ── 4. DB QR record lookup and validation ─────────────────────────────────
  const qrRecord = await prisma.qrToken.findUnique({ where: { id: qrId } });
  if (!qrRecord) {
    return fail(res, 400, 'QR_INVALID', 'QR token not found');
  }
  if (qrRecord.status === 'REVOKED') {
    return fail(res, 400, 'QR_REVOKED', 'QR has been revoked');
  }
  if (qrRecord.expiresAt < new Date()) {
    return fail(res, 400, 'QR_EXPIRED', 'QR token has expired');
  }

  // ── 5. Event association check ────────────────────────────────────────────
  // For new opaque format: validate event from DB record
  // For legacy JWT: also check payload event matches
  if (qrRecord.eventId !== eventId) {
    return fail(res, 400, 'QR_WRONG_EVENT', 'QR not valid for this event');
  }
  if (isLegacyJwt && legacyPayload) {
    const tokenEventId = legacyPayload.eid ?? legacyPayload.eventId;
    if (tokenEventId && tokenEventId !== eventId) {
      return fail(res, 400, 'QR_WRONG_EVENT', 'QR not valid for this event');
    }
  }

  // ── 6. Event lock check ───────────────────────────────────────────────────
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event || event.isLocked) {
    return fail(res, 423, 'EVENT_LOCKED', 'Attendance is locked for this event');
  }

  // ── 7. Determine QR type from DB record ───────────────────────────────────
  // For new format: check if this is a team QR by looking for a team registration
  // For legacy JWT: use qrType from payload
  let qrType = isLegacyJwt ? (legacyPayload?.qrType ?? 'individual') : 'individual';

  if (!isLegacyJwt) {
    // Detect team QR: the registration linked to this QR token has a teamId,
    // AND the token was issued to the team leader (not a specific member's reg)
    const linkedReg = await prisma.registration.findUnique({
      where: { id: qrRecord.registrationId },
      select: { teamId: true, userId: true },
    });
    // A team QR is one where the token's userId is the team leader
    // and the registration has a teamId
    if (linkedReg?.teamId) {
      const team = await prisma.team.findFirst({
        where: { id: linkedReg.teamId, leaderId: qrRecord.userId },
      });
      if (team) qrType = 'team';
    }
  }

  // ── Route by QR type ──────────────────────────────────────────────────────
  if (qrType === 'team') {
    return _handleTeamQrScan({ qrRecord, event, req, res, deskLabel, legacyPayload });
  }
  return _handleIndividualQrScan({ qrRecord, event, req, res, deskLabel, legacyPayload });
}

// ─── Individual QR scan handler ───────────────────────────────────────────────
async function _handleIndividualQrScan({ qrRecord, event, req, res, deskLabel }) {
  const eventId = event.id;

  // Load registration from the QR record (no JWT payload needed)
  const registration = await prisma.registration.findUnique({
    where: { id: qrRecord.registrationId },
    include: {
      attendance: true,
      team: {
        include: {
          leader: { select: { id: true, htpId: true, profile: { select: { fullName: true } } } },
          members: { include: { user: { select: { id: true, htpId: true, profile: { select: { fullName: true } } } } } },
        },
      },
    },
  });

  if (!registration || !['CONFIRMED', 'RSVP_CONFIRMED', 'FINAL_CONFIRMED'].includes(registration.status)) {
    return fail(res, 400, 'REGISTRATION_INVALID', 'No valid registration found');
  }

  const userId = registration.userId;

  const [user, allRegistrations] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { htpId: true, profile: { select: { fullName: true, collegeName: true, userType: true } } },
    }),
    prisma.registration.findMany({
      where: { userId, status: 'CONFIRMED' },
      include: { event: { select: { name: true, day: true } }, attendance: { select: { status: true } } },
    }),
  ]);

  const existingAttendance = registration.attendance;

  // ── Already checked in ────────────────────────────────────────────────────
  if (existingAttendance?.status === 'PRESENT') {
    await audit({ actorId: req.user.id, targetUserId: userId, action: 'SCAN', resource: 'qr_token', resourceId: qrRecord.id, metadata: { result: 'ALREADY_CHECKED_IN', eventId, scanMethod: 'qr', desk: deskLabel }, req });

    let teamInfo = null;
    if (event.format === 'TEAM' && registration.team) {
      teamInfo = await loadTeamRoster(registration.team, eventId);
    }

    // Resolve the name of whoever marked this attendance
    let markedByName = null;
    if (existingAttendance.markedById) {
      const marker = await prisma.user.findUnique({
        where: { id: existingAttendance.markedById },
        select: { profile: { select: { fullName: true } }, htpId: true },
      });
      markedByName = marker?.profile?.fullName ?? marker?.htpId ?? null;
    }

    return ok(res, {
      state: 'ALREADY_CHECKED_IN',
      qrType: 'individual',
      htpId: user.htpId,
      fullName: user?.profile?.fullName,
      collegeName: user?.profile?.collegeName,
      checkedInAt: existingAttendance.markedAt,
      markedBy: markedByName,
      wristbandIssued: existingAttendance.wristbandIssued,
      badgeIssued: existingAttendance.badgeIssued,
      attendanceId: existingAttendance.id,
      eventFormat: event.format,
      team: teamInfo,
      registrations: allRegistrations.map((r) => ({ eventName: r.event.name, day: r.event.day, attended: r.attendance?.status === 'PRESENT' })),
    });
  }

  // ── Hackathon consent check ─────────────────────────────────────────────────
  // If event requires consent, verify it's approved before allowing check-in
  const eventFull = await prisma.event.findUnique({ where: { id: eventId }, select: { consentRequired: true } });
  if (eventFull?.consentRequired && registration.teamId) {
    const { checkEligibility } = await import('./hackathon.js');
    const eligibility = await checkEligibility(registration.teamId, eventId);
    if (!eligibility.eligible) {
      return ok(res, {
        state: 'BLOCKED',
        qrType: 'individual',
        htpId: user.htpId,
        fullName: user?.profile?.fullName,
        reason: eligibility.reason,
        message: 'Hackathon participation blocked — consent not approved',
      });
    }
  }

  // ── Scan verified — update QR record only, do NOT mark attendance ────────
  // Attendance is marked explicitly by OPS via the "Mark Present" button.
  // The scan only verifies identity and registration status.
  await prisma.qrToken.update({
    where: { id: qrRecord.id },
    data: { lastScannedAt: new Date(), scanCount: { increment: 1 } },
  });

  await audit({
    actorId: req.user.id, targetUserId: userId,
    action: 'SCAN', resource: 'qr_token', resourceId: qrRecord.id,
    metadata: { result: 'VERIFIED', eventId, scanMethod: 'qr', desk: deskLabel, qrType: 'individual', note: 'identity_verified_attendance_pending' },
    req,
  });

  let teamInfo = null;
  if (event.format === 'TEAM' && registration.team) {
    teamInfo = await loadTeamRoster(registration.team, eventId);
  }

  return ok(res, {
    state: 'VERIFIED',
    qrType: 'individual',
    htpId: user.htpId,
    fullName: user?.profile?.fullName,
    collegeName: user?.profile?.collegeName,
    userType: user?.profile?.userType,
    registrationId: qrRecord.registrationId,  // OPS uses this to mark present
    attendanceId: existingAttendance?.id ?? null,
    wristbandIssued: existingAttendance?.wristbandIssued ?? false,
    badgeIssued: existingAttendance?.badgeIssued ?? false,
    eventFormat: event.format,
    team: teamInfo,
    registrations: allRegistrations.map((r) => ({ eventName: r.event.name, day: r.event.day, attended: r.attendance?.status === 'PRESENT' })),
  });
}

// ─── Team QR scan handler ─────────────────────────────────────────────────────
async function _handleTeamQrScan({ qrRecord, event, req, res, deskLabel }) {
  const eventId = event.id;

  // Look up team from the registration linked to this QR record
  const linkedReg = await prisma.registration.findUnique({
    where: { id: qrRecord.registrationId },
    select: { teamId: true },
  });

  const teamId = linkedReg?.teamId;
  if (!teamId) return fail(res, 400, 'QR_INVALID', 'No team associated with this QR');

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      leader: { select: { id: true, htpId: true, profile: { select: { fullName: true } } } },
      members: { include: { user: { select: { id: true, htpId: true, profile: { select: { fullName: true } } } } } },
    },
  });
  if (!team) return fail(res, 404, 'NOT_FOUND', 'Team not found');

  await prisma.qrToken.update({
    where: { id: qrRecord.id },
    data: { lastScannedAt: new Date(), scanCount: { increment: 1 } },
  });

  const teamInfo = await loadTeamRoster(team, eventId);

  await audit({ actorId: req.user.id, action: 'SCAN', resource: 'qr_token', resourceId: qrRecord.id, metadata: { result: 'TEAM_ROSTER_LOADED', eventId, teamId, teamName: team.name, scanMethod: 'qr', desk: deskLabel, qrType: 'team' }, req });

  let state = 'TEAM_ROSTER';
  if (teamInfo.presentCount === teamInfo.size) state = 'TEAM_ALL_PRESENT';
  else if (teamInfo.presentCount === 0) state = 'TEAM_NONE_PRESENT';
  else if (teamInfo.isLeaderAbsent) state = 'TEAM_LEADER_ABSENT';
  else state = 'TEAM_PARTIAL';

  return ok(res, { state, qrType: 'team', eventFormat: event.format, team: teamInfo });
}

// ─── Revoke — POST /qr/revoke/:tokenId ───────────────────────────────────────
export async function revoke(req, res) {
  const qr = await prisma.qrToken.findUnique({ where: { id: req.params.tokenId } });
  if (!qr) return notFound(res, 'QR token not found');

  await prisma.qrToken.update({
    where: { id: qr.id },
    data: { status: 'REVOKED', revokedAt: new Date(), revokedBy: req.user.id, revokeReason: req.body.reason || null },
  });

  // Cache revocation in Redis for O(1) scan-time check
  await redis.setex(KEYS.qrRevoked(qr.id), TTL.qrScan, '1');

  await audit({ actorId: req.user.id, action: 'REVOKE', resource: 'qr_token', resourceId: qr.id, metadata: { reason: req.body.reason }, req });
  return ok(res, {}, 'QR revoked');
}
