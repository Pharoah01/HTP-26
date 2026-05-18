import { prisma } from '../config/db.js';
import { redis } from '../config/redis.js';
import { ok, fail, forbidden } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { logger } from '../utils/logger.js';
import { notifySuperAdmin } from '../services/notifications.js';

const CONFIRM_PHRASE = 'RESET HTP PLATFORM';

/**
 * Delete Redis keys matching a pattern using SCAN (non-blocking).
 */
async function deleteRedisPattern(pattern) {
  let cursor = '0';
  let totalDeleted = 0;
  do {
    const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
    cursor = nextCursor;
    if (keys.length > 0) {
      await redis.del(...keys);
      totalDeleted += keys.length;
    }
  } while (cursor !== '0');
  return totalDeleted;
}

/**
 * PARTICIPANT_RESET — removes participant accounts, profiles, registrations,
 * teams, team members, team invites, attendance, QR tokens, replacements,
 * certificates, email logs for participants. Preserves ADMIN and OWASPHTP26 users.
 */
async function participantReset(adminId, req) {
  const participantIds = (
    await prisma.user.findMany({
      where: { role: 'PARTICIPANT' },
      select: { id: true },
    })
  ).map((u) => u.id);

  if (participantIds.length === 0) {
    return { users: 0, profiles: 0, sessions: 0, registrations: 0, teams: 0, teamMembers: 0, teamInvites: 0, attendance: 0, qrTokens: 0, replacements: 0, certificates: 0, emailLogs: 0, auditLogs: 0 };
  }

  const counts = await prisma.$transaction(async (tx) => {
    const auditLogs = await tx.auditLog.deleteMany({
      where: { OR: [{ actorId: { in: participantIds } }, { targetUserId: { in: participantIds } }] },
    });

    const emailLogs = await tx.emailLog.deleteMany({
      where: { userId: { in: participantIds } },
    });

    const certificates = await tx.certificate.deleteMany({
      where: { userId: { in: participantIds } },
    });

    const replacements = await tx.replacement.deleteMany({
      where: { OR: [{ originalUserId: { in: participantIds } }, { replacementUserId: { in: participantIds } }] },
    });

    const attendance = await tx.attendance.deleteMany({
      where: { userId: { in: participantIds } },
    });

    const qrTokens = await tx.qrToken.deleteMany({
      where: { userId: { in: participantIds } },
    });

    const teamInvites = await tx.teamInvite.deleteMany({
      where: { OR: [{ senderId: { in: participantIds } }, { receiverId: { in: participantIds } }] },
    });

    const teamMembers = await tx.teamMember.deleteMany({
      where: { userId: { in: participantIds } },
    });

    const registrations = await tx.registration.deleteMany({
      where: { userId: { in: participantIds } },
    });

    const teams = await tx.team.deleteMany({
      where: { leaderId: { in: participantIds } },
    });

    const sessions = await tx.session.deleteMany({
      where: { userId: { in: participantIds } },
    });

    const profiles = await tx.profile.deleteMany({
      where: { userId: { in: participantIds } },
    });

    const users = await tx.user.deleteMany({
      where: { role: 'PARTICIPANT' },
    });

    return {
      users: users.count,
      profiles: profiles.count,
      sessions: sessions.count,
      registrations: registrations.count,
      teams: teams.count,
      teamMembers: teamMembers.count,
      teamInvites: teamInvites.count,
      attendance: attendance.count,
      qrTokens: qrTokens.count,
      replacements: replacements.count,
      certificates: certificates.count,
      emailLogs: emailLogs.count,
      auditLogs: auditLogs.count,
    };
  });

  // Clear relevant Redis keys
  await deleteRedisPattern('htp:qr:*');
  await deleteRedisPattern('htp:attendance:*');
  await deleteRedisPattern('htp:session:*');

  // Clear all notifications
  await prisma.notification.deleteMany({});

  // Audit log for the reset itself (created AFTER deletion)
  await audit({
    actorId: adminId,
    action: 'DELETE',
    resource: 'platform_reset',
    metadata: { type: 'PARTICIPANT_RESET', counts },
    req,
  });

  return counts;
}

/**
 * OPERATIONAL_RESET — removes attendance, incidents, QR scan history (Redis),
 * audit logs related to ops activity. Preserves participants, registrations, teams.
 */
async function operationalReset(adminId, req) {
  const counts = await prisma.$transaction(async (tx) => {
    const incidents = await tx.incident.deleteMany({});

    const attendance = await tx.attendance.deleteMany({});

    // Delete ops-related audit logs (scans, attendance marks, incident actions)
    const auditLogs = await tx.auditLog.deleteMany({
      where: {
        action: {
          in: ['SCAN', 'MARK_ATTENDANCE', 'OVERRIDE', 'INCIDENT_CREATE', 'INCIDENT_RESOLVE'],
        },
      },
    });

    return {
      attendance: attendance.count,
      incidents: incidents.count,
      auditLogs: auditLogs.count,
    };
  });

  // Clear operational Redis keys
  await deleteRedisPattern('htp:qr:scan:*');
  await deleteRedisPattern('htp:qr:active:*');
  await deleteRedisPattern('htp:attendance:*');

  // Clear all notifications
  await prisma.notification.deleteMany({});

  await audit({
    actorId: adminId,
    action: 'DELETE',
    resource: 'platform_reset',
    metadata: { type: 'OPERATIONAL_RESET', counts },
    req,
  });

  return counts;
}

/**
 * FULL_EVENT_RESET — removes ALL participant data + operational data.
 * Preserves ONLY: ADMIN users, OWASPHTP26 users, Event definitions, uploaded assets.
 */
async function fullEventReset(adminId, req) {
  const participantIds = (
    await prisma.user.findMany({
      where: { role: 'PARTICIPANT' },
      select: { id: true },
    })
  ).map((u) => u.id);

  const counts = await prisma.$transaction(async (tx) => {
    // 1. AuditLog (where targetUserId is a participant or actor is participant)
    const auditLogs = await tx.auditLog.deleteMany({
      where: {
        OR: [
          { actorId: { in: participantIds } },
          { targetUserId: { in: participantIds } },
          { action: { in: ['SCAN', 'MARK_ATTENDANCE', 'OVERRIDE', 'INCIDENT_CREATE', 'INCIDENT_RESOLVE'] } },
        ],
      },
    });

    // 2. EmailLog (where userId is a participant)
    const emailLogs = await tx.emailLog.deleteMany({
      where: { userId: { in: participantIds } },
    });

    // 3. Certificates
    const certificates = await tx.certificate.deleteMany({});

    // 4. Replacements
    const replacements = await tx.replacement.deleteMany({});

    // 5. Attendance
    const attendance = await tx.attendance.deleteMany({});

    // 6. QrTokens
    const qrTokens = await tx.qrToken.deleteMany({});

    // 7. TeamInvites
    const teamInvites = await tx.teamInvite.deleteMany({});

    // 8. TeamMembers
    const teamMembers = await tx.teamMember.deleteMany({});

    // 9. Registrations
    const registrations = await tx.registration.deleteMany({});

    // 10. Teams
    const teams = await tx.team.deleteMany({});

    // 11. Incidents
    const incidents = await tx.incident.deleteMany({});

    // 12. Sessions (for participants only)
    const sessions = await tx.session.deleteMany({
      where: { userId: { in: participantIds } },
    });

    // 13. Profiles (for participants only)
    const profiles = await tx.profile.deleteMany({
      where: { userId: { in: participantIds } },
    });

    // 14. Users (WHERE role = 'PARTICIPANT')
    const users = await tx.user.deleteMany({
      where: { role: 'PARTICIPANT' },
    });

    return {
      users: users.count,
      profiles: profiles.count,
      sessions: sessions.count,
      registrations: registrations.count,
      teams: teams.count,
      teamMembers: teamMembers.count,
      teamInvites: teamInvites.count,
      attendance: attendance.count,
      qrTokens: qrTokens.count,
      replacements: replacements.count,
      certificates: certificates.count,
      emailLogs: emailLogs.count,
      auditLogs: auditLogs.count,
      incidents: incidents.count,
    };
  });

  // Clear all relevant Redis keys
  await deleteRedisPattern('htp:qr:*');
  await deleteRedisPattern('htp:attendance:*');
  await deleteRedisPattern('htp:session:*');

  // Clear all notifications
  await prisma.notification.deleteMany({});

  await audit({
    actorId: adminId,
    action: 'DELETE',
    resource: 'platform_reset',
    metadata: { type: 'FULL_EVENT_RESET', counts },
    req,
  });

  return counts;
}

/**
 * POST /admin/reset
 * Execute a platform reset based on the specified type.
 */
export async function executeReset(req, res) {
  const { type, confirmPhrase } = req.body;

  if (confirmPhrase !== CONFIRM_PHRASE) {
    return fail(res, 400, 'INVALID_CONFIRM', 'Confirmation phrase does not match. Type exactly: RESET HTP PLATFORM');
  }

  logger.warn('Platform reset initiated', { type, adminId: req.user.id, ip: req.ip });

  let counts;
  try {
    switch (type) {
      case 'PARTICIPANT_RESET':
        counts = await participantReset(req.user.id, req);
        break;
      case 'OPERATIONAL_RESET':
        counts = await operationalReset(req.user.id, req);
        break;
      case 'FULL_EVENT_RESET':
        counts = await fullEventReset(req.user.id, req);
        break;
      default:
        return fail(res, 400, 'INVALID_RESET_TYPE', `Unknown reset type: ${type}`);
    }
  } catch (err) {
    logger.error('Platform reset failed', { type, error: err.message, stack: err.stack });
    return fail(res, 500, 'RESET_FAILED', 'Platform reset failed. Check server logs for details.');
  }

  logger.warn('Platform reset completed', { type, counts, adminId: req.user.id });

  notifySuperAdmin('Platform Reset Executed', `${type} completed — ${JSON.stringify(counts).slice(0,100)}`, 'infrastructure', { type, counts });

  return ok(res, {
    type,
    counts,
    executedAt: new Date().toISOString(),
    executedBy: req.user.id,
  });
}
