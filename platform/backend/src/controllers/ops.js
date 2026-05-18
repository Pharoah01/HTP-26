import { prisma } from '../config/db.js';
import { redis, KEYS, TTL } from '../config/redis.js';
import { ok, notFound, created, locked, conflict } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { notifyAdmin } from '../services/notifications.js';

export async function dashboard(req, res) {
  const { eventId } = req.params;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) return notFound(res, 'Event not found');

  const [confirmed, present, replaced, wristbanded, pendingReplacements, badged] = await Promise.all([
    prisma.registration.count({ where: { eventId, status: 'CONFIRMED' } }),
    prisma.attendance.count({ where: { eventId, status: 'PRESENT' } }),
    prisma.attendance.count({ where: { eventId, status: 'REPLACED' } }),
    prisma.attendance.count({ where: { eventId, wristbandIssued: true } }),
    prisma.replacement.count({ where: { eventId, status: { in: ['REQUESTED', 'APPROVED'] } } }),
    prisma.attendance.count({ where: { eventId, badgeIssued: true } }),
  ]);

  // Recent check-ins — last 10 for the live feed
  const recentCheckins = await prisma.attendance.findMany({
    where: { eventId, status: 'PRESENT' },
    orderBy: { markedAt: 'desc' },
    take: 10,
    select: {
      id: true, markedAt: true, wristbandIssued: true, badgeIssued: true,
      user: { select: { htpId: true, profile: { select: { fullName: true } } } },
    },
  });

  return ok(res, {
    event: { id: event.id, name: event.name, day: event.day, capacity: event.capacity, isLocked: event.isLocked },
    stats: {
      confirmed, present, replaced, wristbanded, badged,
      absent: confirmed - present - replaced,
      pendingReplacements,
      occupancy: confirmed > 0 ? Math.round((present / confirmed) * 100) : 0,
    },
    recentCheckins,
  });
}

export async function lookup(req, res) {
  const { q } = req.query;
  if (!q || q.length < 2) return ok(res, { participants: [] });

  const users = await prisma.user.findMany({
    where: {
      OR: [
        { htpId: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { profile: { fullName: { contains: q, mode: 'insensitive' } } },
      ],
    },
    select: {
      id: true, htpId: true, email: true,
      profile: { select: { fullName: true, collegeName: true } },
      registrations: {
        select: {
          id: true, status: true,
          event: { select: { id: true, name: true, day: true } },
          attendance: { select: { id: true, status: true, wristbandIssued: true, badgeIssued: true } },
        },
      },
    },
    take: 20,
  });

  return ok(res, { participants: users });
}

export async function createIncident(req, res) {
  const incident = await prisma.incident.create({
    data: { ...req.body, reporterId: req.user.id },
  });
  await audit({ actorId: req.user.id, action: 'INCIDENT_CREATE', resource: 'incident', resourceId: incident.id, req });
  notifyAdmin('Incident Escalated', `${req.body.title} — ${req.body.severity}`, 'incident', { incidentId: incident.id, severity: req.body.severity });
  return created(res, { incident });
}

// OPS: walk-in registration — register a user for an event on event day
// Used when a participant shows up without prior registration (non-replacement path)
export async function walkInRegister(req, res) {
  const { userId, eventId } = req.body;

  const [user, event] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, htpId: true } }),
    prisma.event.findUnique({ where: { id: eventId }, select: { id: true, day: true, capacity: true, format: true, isLocked: true } }),
  ]);
  if (!user) return notFound(res, 'User not found');
  if (!event) return notFound(res, 'Event not found');
  if (event.isLocked) return locked(res, 'Attendance is locked for this event');
  if (event.format === 'TEAM') return conflict(res, 'CONFLICT', 'Walk-in registration is only available for individual events');

  // Check for existing registration
  const existing = await prisma.registration.findUnique({
    where: { userId_eventId: { userId, eventId } },
  });
  if (existing && existing.status === 'CONFIRMED') {
    return conflict(res, 'CONFLICT', 'Participant already registered');
  }

  const EVENT_CAPACITIES = { DAY1: 160, DAY2: 160, DAY3: 80, DAY4: 160, DAY5: 160 };
  const maxCapacity = EVENT_CAPACITIES[event.day] ?? event.capacity;

  const reg = await prisma.$transaction(async (tx) => {
    const confirmed = await tx.registration.count({
      where: { eventId, status: { in: ['CONFIRMED', 'PENDING'] } },
    });
    if (confirmed >= maxCapacity) {
      throw Object.assign(new Error('CAPACITY_EXCEEDED'), { code: 'CAPACITY_EXCEEDED' });
    }
    if (existing) {
      return tx.registration.update({
        where: { id: existing.id },
        data: { status: 'CONFIRMED', confirmedAt: new Date() },
      });
    }
    return tx.registration.create({
      data: { userId, eventId, status: 'CONFIRMED', confirmedAt: new Date() },
    });
  });

  // Auto-mark attendance as PRESENT
  await prisma.attendance.upsert({
    where: { userId_eventId: { userId, eventId } },
    create: { userId, eventId, registrationId: reg.id, status: 'PRESENT', markedAt: new Date(), markedById: req.user.id },
    update: { status: 'PRESENT', markedAt: new Date(), markedById: req.user.id },
  });

  await audit({ actorId: req.user.id, targetUserId: userId, action: 'MARK_ATTENDANCE', resource: 'registration', resourceId: reg.id, metadata: { walkIn: true, htpId: user.htpId }, req });
  return created(res, { registration: reg, htpId: user.htpId });
}

// OPS: view own audit activity — excludes LOGIN/LOGOUT noise
export async function myActivity(req, res) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const excludeActions = ['LOGIN', 'LOGOUT'];

  const [todayLogs, recentLogs] = await Promise.all([
    prisma.auditLog.groupBy({
      by: ['action'],
      where: { actorId: req.user.id, createdAt: { gte: today }, action: { notIn: excludeActions } },
      _count: { action: true },
    }),
    prisma.auditLog.findMany({
      where: { actorId: req.user.id, action: { notIn: excludeActions } },
      include: { targetUser: { select: { htpId: true, profile: { select: { fullName: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  const todayCounts = Object.fromEntries(todayLogs.map((g) => [g.action, g._count.action]));

  return ok(res, { todayCounts, recentLogs });
}
