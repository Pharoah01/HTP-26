import { prisma } from '../config/db.js';
import { redis } from '../config/redis.js';
import { ok, notFound, conflict, forbidden, badRequest } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { sendCertificateIssued, sendEmail } from '../services/email.js';
import { logger } from '../utils/logger.js';

// --- Users ---

export async function listUsers(req, res) {
  const { role, userType, search, page = 1, limit = 50 } = req.query;
  const where = {};
  if (role) where.role = role;
  if (userType) where.profile = { userType };
  if (search) {
    where.OR = [
      { email: { contains: search, mode: 'insensitive' } },
      { htpId: { contains: search, mode: 'insensitive' } },
      { profile: { fullName: { contains: search, mode: 'insensitive' } } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true, htpId: true, email: true, role: true,
        isActive: true, profileComplete: true, createdAt: true, lastLoginAt: true,
        profile: { select: { fullName: true, userType: true, collegeName: true, organization: true, phone: true } },
      },
      skip: (page - 1) * limit,
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.count({ where }),
  ]);

  // Hide SUPER_ADMIN role from non-super-admin callers
  const masked = req.user.role === 'SUPER_ADMIN' ? users : users.map(u => ({
    ...u,
    role: u.role === 'SUPER_ADMIN' ? 'ADMIN' : u.role,
  }));

  return ok(res, { users: masked }, null, { page: Number(page), limit: Number(limit), total });
}

export async function getUser(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: {
      profile: true,
      registrations: {
        include: {
          event: { select: { id: true, name: true, day: true } },
          team: { select: { name: true } },
          attendance: { select: { id: true, status: true, markedAt: true, wristbandIssued: true, badgeIssued: true, markedById: true } },
        },
        orderBy: { registeredAt: 'desc' },
      },
      attendances: {
        include: { event: { select: { name: true, day: true } } },
        orderBy: { markedAt: 'desc' },
      },
      teamMemberships: {
        include: {
          team: {
            include: {
              event: { select: { name: true, day: true } },
              leader: { select: { htpId: true, profile: { select: { fullName: true } } } },
              members: { select: { user: { select: { htpId: true, profile: { select: { fullName: true } } } } } },
            },
          },
        },
      },
      qrTokens: {
        select: { id: true, eventId: true, status: true, issuedAt: true, expiresAt: true, lastScannedAt: true, scanCount: true, revokedAt: true, revokeReason: true },
        orderBy: { issuedAt: 'desc' },
        take: 10,
      },
    },
  });
  if (!user) return notFound(res, 'User not found');

  // Fetch recent audit logs for this user (as actor or target)
  const auditLogs = await prisma.auditLog.findMany({
    where: { OR: [{ actorId: user.id }, { targetUserId: user.id }] },
    include: {
      actor: { select: { htpId: true, profile: { select: { fullName: true } } } },
      targetUser: { select: { htpId: true, profile: { select: { fullName: true } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  // Hide SUPER_ADMIN role from non-super-admin callers
  const maskedUser = req.user.role !== 'SUPER_ADMIN' && user.role === 'SUPER_ADMIN'
    ? { ...user, role: 'ADMIN' }
    : user;

  return ok(res, { user: maskedUser, auditLogs });
}

export async function assignRole(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return notFound(res, 'User not found');

  // Only SUPER_ADMIN can change roles
  if (req.user.role !== 'SUPER_ADMIN') {
    return forbidden(res, 'Role changes require elevated permissions');
  }

  // Cannot modify another SUPER_ADMIN
  if (user.role === 'SUPER_ADMIN' && user.id !== req.user.id) {
    return forbidden(res, 'Cannot modify this account');
  }

  const updated = await prisma.user.update({
    where: { id: req.params.id },
    data: { role: req.body.role },
  });
  await audit({ actorId: req.user.id, targetUserId: user.id, action: 'ASSIGN_ROLE', resource: 'user', resourceId: user.id, metadata: { oldRole: user.role, newRole: req.body.role }, req });
  return ok(res, { role: updated.role });
}

export async function deactivate(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return notFound(res, 'User not found');

  // Edge Case 3: Banned Participant Cascade
  await prisma.$transaction(async (tx) => {
    // Deactivate user
    await tx.user.update({ where: { id: req.params.id }, data: { isActive: false } });

    // Cancel all active registrations
    await tx.registration.updateMany({
      where: { userId: req.params.id, status: { notIn: ['CANCELLED', 'REJECTED', 'NO_SHOW'] } },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });

    // Revoke all active QR tokens
    await tx.qrToken.updateMany({
      where: { userId: req.params.id, status: 'ACTIVE' },
      data: { status: 'REVOKED', revokedAt: new Date(), revokeReason: 'User banned' },
    });

    // Remove from all teams
    await tx.teamMember.deleteMany({ where: { userId: req.params.id } });

    // Revoke all sessions
    await tx.session.updateMany({
      where: { userId: req.params.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  // Trigger waitlist promotions for each event the user was registered in
  const affectedEvents = await prisma.registration.findMany({
    where: { userId: req.params.id, status: 'CANCELLED' },
    select: { eventId: true },
    distinct: ['eventId'],
  });
  for (const { eventId } of affectedEvents) {
    // Auto-promotion disabled — admin manages manually
    // const { promoteFromWaitlist } = await import('./rsvp.js');
    // promoteFromWaitlist(eventId).catch(() => {});
  }

  await audit({ actorId: req.user.id, targetUserId: user.id, action: 'UPDATE', resource: 'user', resourceId: user.id, metadata: { isActive: false, action: 'ban_cascade', affectedEvents: affectedEvents.length }, req });
  return ok(res, {}, 'User banned — all registrations cancelled, QR revoked, sessions terminated');
}

export async function reactivate(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) return notFound(res, 'User not found');
  if (user.isActive) return conflict(res, 'CONFLICT', 'User is already active');

  await prisma.user.update({ where: { id: req.params.id }, data: { isActive: true } });
  await audit({ actorId: req.user.id, targetUserId: user.id, action: 'UPDATE', resource: 'user', resourceId: user.id, metadata: { isActive: true, action: 'reactivate' }, req });
  return ok(res, {}, 'User reactivated');
}

// --- Audit Logs ---

export async function auditLogs(req, res) {
  const { action, resource, actorId, page = 1, limit = 100 } = req.query;
  const where = {};
  if (action) where.action = action;
  if (resource) where.resource = resource;
  if (actorId) where.actorId = actorId;

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        actor: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } },
        targetUser: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } },
      },
      skip: (page - 1) * limit,
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return ok(res, { logs }, null, { page: Number(page), limit: Number(limit), total });
}

// --- Metrics ---

export async function metrics(req, res) {
  const [
    totalUsers, totalRegistrations, totalAttendance,
    events, pendingReplacements, openIncidents,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.registration.count({ where: { status: 'CONFIRMED' } }),
    prisma.attendance.count({ where: { status: 'PRESENT' } }),
    prisma.event.findMany({
      select: {
        id: true, name: true, day: true, capacity: true,
        _count: { select: { registrations: true, attendances: true } },
      },
    }),
    prisma.replacement.count({ where: { status: 'REQUESTED' } }),
    prisma.incident.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
  ]);

  return ok(res, {
    totalUsers, totalRegistrations, totalAttendance,
    events, pendingReplacements, openIncidents,
  });
}

// --- Incidents ---

export async function listIncidents(req, res) {
  const incidents = await prisma.incident.findMany({
    include: { reporter: { select: { htpId: true, email: true } } },
    orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
  });
  return ok(res, { incidents });
}

export async function resolveIncident(req, res) {
  const incident = await prisma.incident.findUnique({ where: { id: req.params.id } });
  if (!incident) return notFound(res, 'Incident not found');

  await prisma.incident.update({
    where: { id: req.params.id },
    data: { status: 'RESOLVED', resolvedAt: new Date(), resolvedById: req.user.id },
  });
  await audit({ actorId: req.user.id, action: 'INCIDENT_RESOLVE', resource: 'incident', resourceId: incident.id, metadata: { title: incident.title, severity: incident.severity }, req });
  return ok(res, {}, 'Incident resolved');
}

// --- Certificates ---

export async function generateCertificates(req, res) {
  const { eventId } = req.body;
  if (!eventId) return ok(res, {}, 'eventId required');

  // Eligible: attended + not already generated
  const attendances = await prisma.attendance.findMany({
    where: { eventId, status: 'PRESENT' },
    include: { user: true },
  });

  const certNumber = (userId) => `CERT-HTP-${Date.now()}-${userId.slice(0, 6).toUpperCase()}`;

  const results = [];
  for (const a of attendances) {
    try {
      const cert = await prisma.certificate.create({
        data: {
          userId: a.userId,
          eventId,
          certNumber: certNumber(a.userId),
          status: 'GENERATED',
          generatedAt: new Date(),
          generatedById: req.user.id,
        },
      });
      results.push(cert);

      // Send certificate email (fire-and-forget)
      try {
        const event = await prisma.event.findUnique({ where: { id: eventId }, select: { name: true } });
        sendCertificateIssued(a.user.email, {
          name: a.user.profile?.fullName || a.user.email,
          htpId: a.user.htpId,
          eventName: event.name,
          certNumber: cert.certNumber,
          issuedAt: new Date().toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }),
        }, a.userId);
      } catch { /* ignore */ }
    } catch { /* skip duplicates */ }
  }

  await audit({ actorId: req.user.id, action: 'GENERATE_CERT', resource: 'certificate', metadata: { eventId, count: attendances.length }, req });
  return ok(res, { generated: attendances.length });
}

export async function revokeCertificate(req, res) {
  const cert = await prisma.certificate.findUnique({ where: { id: req.params.id } });
  if (!cert) return notFound(res, 'Certificate not found');

  await prisma.certificate.update({
    where: { id: req.params.id },
    data: { status: 'REVOKED', revokedAt: new Date() },
  });
  await audit({ actorId: req.user.id, action: 'REVOKE', resource: 'certificate', resourceId: cert.id, metadata: { certNumber: cert.certNumber, userId: cert.userId }, req });
  return ok(res, {}, 'Certificate revoked');
}

export async function listCertificates(req, res) {
  const { eventId, status } = req.query;
  const where = {};
  if (eventId) where.eventId = eventId;
  if (status) where.status = status;

  const certs = await prisma.certificate.findMany({
    where,
    include: { user: { select: { htpId: true, profile: { select: { fullName: true } } } } },
    orderBy: { generatedAt: 'desc' },
  });
  return ok(res, { certificates: certs });
}

// --- Email Logs ---

export async function emailLogs(req, res) {
  const { type, status, search, page = 1, limit = 50 } = req.query;
  const where = {};
  if (type)   where.type   = type;
  if (status) where.status = status;
  if (search) {
    where.OR = [
      { to:      { contains: search, mode: 'insensitive' } },
      { subject: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [logs, total] = await Promise.all([
    prisma.emailLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.emailLog.count({ where }),
  ]);

  return ok(res, { logs }, null, { page: Number(page), limit: Number(limit), total });
}

// --- Notifications (role-scoped) ---

export async function notifications(req, res) {
  const role = req.user.role;

  // SUPER_ADMIN sees EVERYTHING — all scopes, all participant notifications
  if (role === 'SUPER_ADMIN') {
    const notifications = await prisma.notification.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return ok(res, { notifications });
  }

  // ADMIN sees OPS + ADMIN + GLOBAL (not participant, not super_admin)
  if (role === 'ADMIN') {
    const notifications = await prisma.notification.findMany({
      where: { scope: { in: ['OPS', 'ADMIN', 'GLOBAL'] } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return ok(res, { notifications });
  }

  // OPS sees only OPS + GLOBAL
  const notifications = await prisma.notification.findMany({
    where: { scope: { in: ['OPS', 'GLOBAL'] } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return ok(res, { notifications });
}

// --- Mark Notifications Read ---

export async function markNotificationsRead(req, res) {
  const role = req.user.role;

  let scopes = [];
  if (role === 'SUPER_ADMIN') scopes = ['OPS', 'ADMIN', 'SUPER_ADMIN', 'GLOBAL'];
  else if (role === 'ADMIN') scopes = ['OPS', 'ADMIN', 'GLOBAL'];
  else if (role === 'OWASPHTP26') scopes = ['OPS', 'GLOBAL'];

  await prisma.notification.updateMany({
    where: { scope: { in: scopes }, read: false },
    data: { read: true },
  });

  return ok(res, {}, 'Notifications marked as read');
}

// Edge Case 2: Duplicate Participant Detection
// Finds users with matching phone numbers or very similar names
export async function duplicateSuspects(req, res) {
  // Find profiles with duplicate phone numbers (shouldn't exist due to unique constraint, but check)
  const profiles = await prisma.profile.findMany({
    where: { phone: { not: null } },
    select: { userId: true, fullName: true, phone: true, collegeName: true, user: { select: { htpId: true, email: true, isActive: true } } },
  });

  // Group by phone to find duplicates
  const phoneMap = {};
  for (const p of profiles) {
    if (!p.phone) continue;
    const normalized = p.phone.replace(/[\s\-\(\)]/g, '');
    if (!phoneMap[normalized]) phoneMap[normalized] = [];
    phoneMap[normalized].push(p);
  }
  const phoneDuplicates = Object.values(phoneMap).filter((g) => g.length > 1);

  // Find similar names (exact match after normalization)
  const nameMap = {};
  for (const p of profiles) {
    const normalized = p.fullName?.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!normalized) continue;
    if (!nameMap[normalized]) nameMap[normalized] = [];
    nameMap[normalized].push(p);
  }
  const nameDuplicates = Object.values(nameMap).filter((g) => g.length > 1);

  return ok(res, {
    phoneDuplicates: phoneDuplicates.map((group) => group.map((p) => ({
      userId: p.userId, htpId: p.user.htpId, email: p.user.email,
      name: p.fullName, phone: p.phone, college: p.collegeName, isActive: p.user.isActive,
    }))),
    nameDuplicates: nameDuplicates.map((group) => group.map((p) => ({
      userId: p.userId, htpId: p.user.htpId, email: p.user.email,
      name: p.fullName, phone: p.phone, college: p.collegeName, isActive: p.user.isActive,
    }))),
    totalPhoneDuplicates: phoneDuplicates.length,
    totalNameDuplicates: nameDuplicates.length,
  });
}

// --- Retry Failed Emails ---
export async function retryFailedEmails(req, res) {
  const { type } = req.body || {};

  // Only retry emails that failed today (not historical failures)
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const where = { status: 'failed', createdAt: { gte: today } };
  if (type) where.type = type;

  const failedLogs = await prisma.emailLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  if (failedLogs.length === 0) return ok(res, { retried: 0, message: 'No failed emails from today to retry' });

  // Send in batches — ~20 emails/min (safe for Gmail)
  const BATCH_SIZE = 5;
  const BATCH_DELAY_MS = 10000;
  let retried = 0;
  let failed = 0;

  (async () => {
    for (let i = 0; i < failedLogs.length; i += BATCH_SIZE) {
      const batch = failedLogs.slice(i, i + BATCH_SIZE);
      for (const [idx, log] of batch.entries()) {
        try {
          if (idx > 0) await new Promise(resolve => setTimeout(resolve, 2000));

          // For registration_confirmed, regenerate the full email from user data
          if (log.type === 'registration_confirmed' && log.userId) {
            const { sendRegistrationConfirmed } = await import('../services/email.js');
            const user = await prisma.user.findUnique({ where: { id: log.userId }, select: { email: true, htpId: true, profile: { select: { fullName: true } } } });
            const reg = await prisma.registration.findFirst({ where: { userId: log.userId, status: { in: ['RSVP_PENDING', 'CONFIRMED', 'RSVP_CONFIRMED'] } }, include: { event: true, team: { select: { name: true } } } });
            if (user && reg) {
              await sendRegistrationConfirmed(user.email, {
                name: user.profile?.fullName || user.email,
                htpId: user.htpId,
                eventName: reg.event.name,
                eventDay: reg.event.day,
                eventDate: new Date(reg.event.date).toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }),
                eventVenue: reg.event.venue,
                format: reg.event.format,
                teamName: reg.team?.name || null,
                rsvpDeadline: reg.event.rsvpDeadline,
                frontendUrl: process.env.FRONTEND_URL,
              }, user.id);
              await prisma.emailLog.update({ where: { id: log.id }, data: { status: 'retried' } });
              retried++;
            } else { failed++; }
          } else {
            // Generic retry — re-send with stored subject (no HTML body available)
            const result = await sendEmail({
              to: log.to,
              subject: log.subject,
              html: `<p>This is a re-sent notification. Please check your dashboard at <a href="${process.env.FRONTEND_URL}/dashboard">${process.env.FRONTEND_URL}/dashboard</a></p>`,
              type: 'retry',
              userId: log.userId,
              metadata: { retryOf: log.id },
            });
            if (result.status === 'sent') {
              await prisma.emailLog.update({ where: { id: log.id }, data: { status: 'retried' } });
              retried++;
            } else { failed++; }
          }
        } catch {
          failed++;
        }
      }
      if (i + BATCH_SIZE < failedLogs.length) {
        await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
      }
    }
    logger.info('Retry failed emails complete', { retried, failed, total: failedLogs.length });
  })();

  await audit({ actorId: req.user.id, action: 'RETRY_EMAILS', resource: 'email_log', metadata: { count: failedLogs.length }, req });

  return ok(res, { retrying: failedLogs.length, message: `Retrying ${failedLogs.length} failed emails in background` });
}
