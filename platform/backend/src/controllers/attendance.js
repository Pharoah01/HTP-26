import { prisma } from '../config/db.js';
import { redis, KEYS, TTL } from '../config/redis.js';
import { ok, notFound, locked, conflict } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { publish, CHANNELS } from '../services/eventBus.js';
import { notifyOps } from '../services/notifications.js';

// Publish updated stats after any attendance mutation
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
    // Also push platform-wide update
    const [totalUsers, totalRegistrations, totalAttendance, openIncidents] = await Promise.all([
      prisma.user.count(),
      prisma.registration.count({ where: { status: 'CONFIRMED' } }),
      prisma.attendance.count({ where: { status: 'PRESENT' } }),
      prisma.incident.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
    ]);
    await publish(CHANNELS.platform(), {
      type: 'stats',
      totalUsers, totalRegistrations, totalAttendance, openIncidents,
    });
  } catch (err) {
    // Never crash the main request
  }
}

export async function myAttendance(req, res) {
  const attendances = await prisma.attendance.findMany({
    where: { userId: req.user.id },
    include: { event: { select: { name: true, day: true, date: true } } },
  });
  return ok(res, { attendances });
}

export async function eventAttendance(req, res) {
  const { eventId } = req.params;

  const cached = await redis.get(KEYS.attendanceCache(eventId));
  if (cached) return ok(res, { attendances: JSON.parse(cached) });

  const attendances = await prisma.attendance.findMany({
    where: { eventId },
    include: {
      user: { select: { htpId: true, profile: { select: { fullName: true } } } },
      registration: { select: { teamId: true, team: { select: { name: true } } } },
    },
    orderBy: { markedAt: 'desc' },
  });

  await redis.setex(KEYS.attendanceCache(eventId), TTL.attendanceCache, JSON.stringify(attendances));
  return ok(res, { attendances });
}

export async function mark(req, res) {
  const { registrationId, status } = req.body;

  const reg = await prisma.registration.findUnique({
    where: { id: registrationId },
    include: { event: true },
  });
  if (!reg) return notFound(res, 'Registration not found');
  if (reg.event.isLocked) return locked(res, 'Attendance is locked for this event');

  const attendance = await prisma.attendance.upsert({
    where: { registrationId },
    create: {
      userId: reg.userId, eventId: reg.eventId, registrationId,
      status, markedAt: new Date(), markedById: req.user.id,
    },
    update: { status, markedAt: new Date(), markedById: req.user.id },
  });

  await redis.del(KEYS.attendanceCache(reg.eventId));
  await audit({ actorId: req.user.id, targetUserId: reg.userId, action: 'MARK_ATTENDANCE', resource: 'attendance', resourceId: attendance.id, metadata: { status }, req });
  publishStats(reg.eventId); // fire-and-forget
  return ok(res, { attendance });
}

// Mark individual team members present/absent from team QR screen
// Body: { eventId, members: [{ registrationId, present: bool }] }
export async function markTeamMembers(req, res) {
  const { eventId, members } = req.body;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event || event.isLocked) return locked(res, 'Attendance is locked for this event');

  const results = await Promise.all(members.map(async ({ registrationId, present }) => {
    const reg = await prisma.registration.findUnique({ where: { id: registrationId } });
    if (!reg || reg.eventId !== eventId) return { registrationId, error: 'Invalid registration' };

    const attendance = await prisma.attendance.upsert({
      where: { registrationId },
      create: {
        userId: reg.userId, eventId, registrationId,
        status: present ? 'PRESENT' : 'ABSENT',
        markedAt: new Date(), markedById: req.user.id,
      },
      update: { status: present ? 'PRESENT' : 'ABSENT', markedAt: new Date(), markedById: req.user.id },
    });

    await audit({ actorId: req.user.id, targetUserId: reg.userId, action: 'MARK_ATTENDANCE', resource: 'attendance', resourceId: attendance.id, metadata: { status: attendance.status, teamMark: true }, req });
    return { registrationId, attendanceId: attendance.id, status: attendance.status };
  }));

  await redis.del(KEYS.attendanceCache(eventId));
  publishStats(eventId); // fire-and-forget
  return ok(res, { results });
}

export async function markWristband(req, res) {
  const attendance = await prisma.attendance.update({
    where: { id: req.params.attendanceId },
    data: { wristbandIssued: true },
  });
  await redis.del(KEYS.attendanceCache(attendance.eventId));
  publishStats(attendance.eventId); // fire-and-forget
  return ok(res, { wristbandIssued: true });
}

export async function markBadge(req, res) {
  const attendance = await prisma.attendance.update({
    where: { id: req.params.attendanceId },
    data: { badgeIssued: true },
  });
  await redis.del(KEYS.attendanceCache(attendance.eventId));
  publishStats(attendance.eventId); // fire-and-forget
  return ok(res, { badgeIssued: true });
}

export async function override(req, res) {
  const attendance = await prisma.attendance.findUnique({ where: { id: req.params.id } });
  if (!attendance) return notFound(res, 'Attendance record not found');

  const updated = await prisma.attendance.update({
    where: { id: req.params.id },
    data: {
      status: req.body.status,
      isOverride: true,
      overrideReason: req.body.reason,
      markedById: req.user.id,
      markedAt: new Date(),
    },
  });

  await redis.del(KEYS.attendanceCache(attendance.eventId));
  publishStats(attendance.eventId); // fire-and-forget
  await audit({ actorId: req.user.id, action: 'OVERRIDE', resource: 'attendance', resourceId: attendance.id, metadata: { status: req.body.status, reason: req.body.reason }, req });
  return ok(res, { attendance: updated });
}

export async function lockEvent(req, res) {
  const event = await prisma.event.findUnique({ where: { id: req.params.eventId } });
  if (!event) return notFound(res, 'Event not found');

  const updated = await prisma.event.update({
    where: { id: req.params.eventId },
    data: { isLocked: !event.isLocked },
  });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: event.id, metadata: { isLocked: updated.isLocked }, req });
  notifyOps(updated.isLocked ? 'Attendance Locked' : 'Attendance Unlocked', `${event.name || 'Event'} attendance ${updated.isLocked ? 'locked' : 'unlocked'}`, 'attendance', { eventId: event.id, isLocked: updated.isLocked });
  return ok(res, { isLocked: updated.isLocked });
}
