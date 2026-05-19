import { prisma } from '../config/db.js';
import { redis } from '../config/redis.js';
import { ok, fail } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { logger } from '../utils/logger.js';

const CONFIRM_PHRASE = 'RESET HTP PLATFORM';

// ─── Platform Health ──────────────────────────────────────────────────────────
export async function platformHealth(req, res) {
  const [userCount, regCount, attCount, sessionCount, qrCount, incidentCount] = await Promise.all([
    prisma.user.count(),
    prisma.registration.count(),
    prisma.attendance.count(),
    prisma.session.count(),
    prisma.qrToken.count(),
    prisma.incident.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
  ]);

  // Redis health
  let redisStatus = 'unknown';
  let redisKeys = 0;
  try {
    await redis.ping();
    redisStatus = 'connected';
    redisKeys = await redis.dbsize();
  } catch { redisStatus = 'disconnected'; }

  // Role distribution
  const roleCounts = await prisma.user.groupBy({
    by: ['role'],
    _count: { id: true },
  });
  const roles = Object.fromEntries(roleCounts.map((r) => [r.role, r._count.id]));

  return ok(res, {
    database: { users: userCount, registrations: regCount, attendance: attCount, sessions: sessionCount, qrTokens: qrCount, openIncidents: incidentCount },
    redis: { status: redisStatus, keys: redisKeys },
    roles,
    serverTime: new Date().toISOString(),
    nodeVersion: process.version,
    uptime: Math.floor(process.uptime()),
  });
}

// ─── Force Logout All Users ───────────────────────────────────────────────────
export async function forceLogoutAll(req, res) {
  if (req.body.confirmPhrase !== CONFIRM_PHRASE) {
    return fail(res, 400, 'INVALID_CONFIRM', 'Confirmation phrase does not match');
  }

  logger.warn('Force logout all initiated', { adminId: req.user.id, ip: req.ip });

  // Revoke all sessions
  const { count } = await prisma.session.updateMany({
    where: { revokedAt: null },
    data: { revokedAt: new Date() },
  });

  // Clear all session keys from Redis
  let cursor = '0';
  let cleared = 0;
  do {
    const [next, keys] = await redis.scan(cursor, 'MATCH', 'htp:session:*', 'COUNT', 200);
    cursor = next;
    if (keys.length) { await redis.del(...keys); cleared += keys.length; }
  } while (cursor !== '0');

  await audit({ actorId: req.user.id, action: 'DELETE', resource: 'sessions', metadata: { type: 'force_logout_all', sessionsRevoked: count, redisCleared: cleared }, req });

  logger.warn('Force logout all completed', { sessionsRevoked: count, redisCleared: cleared });

  return ok(res, { sessionsRevoked: count, redisCleared: cleared });
}

// ─── Cache Purge ──────────────────────────────────────────────────────────────
export async function cachePurge(req, res) {
  if (req.body.confirmPhrase !== CONFIRM_PHRASE) {
    return fail(res, 400, 'INVALID_CONFIRM', 'Confirmation phrase does not match');
  }

  logger.warn('Cache purge initiated', { adminId: req.user.id, ip: req.ip });

  // Clear all htp:* keys
  let cursor = '0';
  let cleared = 0;
  do {
    const [next, keys] = await redis.scan(cursor, 'MATCH', 'htp:*', 'COUNT', 200);
    cursor = next;
    if (keys.length) { await redis.del(...keys); cleared += keys.length; }
  } while (cursor !== '0');

  await audit({ actorId: req.user.id, action: 'DELETE', resource: 'cache', metadata: { type: 'cache_purge', keysCleared: cleared }, req });

  return ok(res, { keysCleared: cleared });
}

// ─── List Roles (RBAC overview) ───────────────────────────────────────────────
export async function listRoles(req, res) {
  const roleCounts = await prisma.user.groupBy({
    by: ['role'],
    _count: { id: true },
  });

  const superAdmins = await prisma.user.findMany({
    where: { role: 'SUPER_ADMIN' },
    select: { id: true, htpId: true, email: true, lastLoginAt: true },
  });

  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN' },
    select: { id: true, htpId: true, email: true, lastLoginAt: true },
  });

  const ops = await prisma.user.findMany({
    where: { role: 'OWASPHTP26' },
    select: { id: true, htpId: true, email: true, lastLoginAt: true },
  });

  return ok(res, {
    counts: Object.fromEntries(roleCounts.map((r) => [r.role, r._count.id])),
    superAdmins,
    admins,
    ops,
  });
}

// ─── Full Audit Logs (unfiltered, for forensics) ─────────────────────────────
export async function fullAuditLogs(req, res) {
  const { page = 1, limit = 100 } = req.query;

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      include: {
        actor: { select: { htpId: true, email: true, role: true, profile: { select: { fullName: true } } } },
        targetUser: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
    }),
    prisma.auditLog.count(),
  ]);

  return ok(res, { logs }, null, { page: Number(page), limit: Number(limit), total });
}

// ─── Notification Reset ───────────────────────────────────────────────────────
export async function resetNotifications(req, res) {
  if (req.body.confirmPhrase !== 'RESET HTP PLATFORM') {
    return fail(res, 400, 'INVALID_CONFIRM', 'Confirmation phrase does not match');
  }

  logger.warn('Notification reset initiated', { adminId: req.user.id, ip: req.ip });

  const { count } = await prisma.notification.deleteMany({});

  await audit({
    actorId: req.user.id,
    action: 'DELETE',
    resource: 'notifications',
    metadata: { type: 'notification_reset', count },
    req,
  });

  logger.warn('Notification reset completed', { count, adminId: req.user.id });

  return ok(res, { cleared: count });
}
