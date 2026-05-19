import { prisma } from '../config/db.js';
import { ok, created, notFound, conflict, forbidden, locked } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { publish, CHANNELS } from '../services/eventBus.js';
import {
  sendRegistrationConfirmed,
  sendRegistrationCancelled,
  sendWaitlistPromoted,
} from '../services/email.js';
import { notifySuperAdmin } from '../services/notifications.js';
import { notifyParticipant } from '../services/notifications.js';

// Fixed capacities per event day (server-authoritative)
const EVENT_CAPACITIES = {
  DAY1: 160, // Expert Talk
  DAY2: 160, // Masterclass
  DAY3: 80,  // CSS Battle
  DAY4: 160, // CTF
  DAY5: 160, // Hackathon
};

export async function register(req, res) {
  const { eventId, teamId } = req.body;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, isOpen: true, format: true, day: true, capacity: true, teamMinSize: true, teamMaxSize: true },
  });
  if (!event) return notFound(res, 'Event not found');
  if (!event.isOpen) return locked(res, 'Registration is closed');

  // Duplicate check — only block if not CANCELLED (allow re-registration after cancel)
  const existing = await prisma.registration.findUnique({
    where: { userId_eventId: { userId: req.user.id, eventId } },
  });
  if (existing && existing.status !== 'CANCELLED') {
    return conflict(res, 'CONFLICT', 'Already registered for this event');
  }

  // Team validation for team events
  if (event.format === 'TEAM' && !teamId) {
    return conflict(res, 'VALIDATION_ERROR', 'Team ID required for team events');
  }

  // Determine incoming participant count (team size or 1 for individual)
  let incomingCount = 1;
  let teamMemberIds = [];
  if (event.format === 'TEAM' && teamId) {
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: { members: { select: { userId: true } } },
    });
    if (!team || team.eventId !== eventId) return notFound(res, 'Team not found for this event');
    if (team.leaderId !== req.user.id) return forbidden(res, 'Only team leader can register the team');
    incomingCount = team.members.length;
    teamMemberIds = team.members.map((m) => m.userId);
  }

  // Use server-authoritative capacity (override DB value if day is known)
  const maxCapacity = EVENT_CAPACITIES[event.day] ?? event.capacity;

  // Atomic capacity check + registration inside transaction with row-level locking
  const registration = await prisma.$transaction(async (tx) => {
    // Count confirmed participant slots (each registration = 1 participant slot)
    // For team events, count all confirmed registrations for this event
    const confirmedCount = await tx.registration.count({
      where: { eventId, status: { in: ['CONFIRMED', 'PENDING'] } },
    });

    if (confirmedCount + incomingCount > maxCapacity) {
      throw Object.assign(new Error('CAPACITY_EXCEEDED'), {
        code: 'CAPACITY_EXCEEDED',
        remaining: Math.max(0, maxCapacity - confirmedCount),
      });
    }

    if (event.format === 'TEAM' && teamId) {
      // Register all team members atomically — status PENDING until admin confirms
      const regs = await Promise.all(
        teamMemberIds.map((uid) =>
          tx.registration.upsert({
            where: { userId_eventId: { userId: uid, eventId } },
            create: { userId: uid, eventId, teamId, status: 'PENDING' },
            update: { status: 'PENDING', teamId },
          })
        )
      );
      return regs.find((r) => r.userId === req.user.id) || regs[0];
    } else {
      return tx.registration.create({
        data: { userId: req.user.id, eventId, teamId: null, status: 'PENDING' },
      });
    }
  });

  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'registration', resourceId: registration.id, req });

  // Lock team invite code after registration (no new members can join via code)
  if (teamId) {
    prisma.team.update({ where: { id: teamId }, data: { isLocked: true } }).catch(() => {});
    // Expire all pending invites for this team
    prisma.teamInvite.updateMany({
      where: { teamId, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    }).catch(() => {});
  }

  // Push capacity update to SSE subscribers (fire-and-forget)
  publish(CHANNELS.event(eventId), { type: 'capacity', eventId }).catch(() => {});

  // Email is NOT sent here — registration is PENDING until admin confirms
  // Confirmation email is sent when admin approves via updateStatus()

  notifySuperAdmin('New Registration', `${req.user.profile?.fullName || req.user.htpId} registered for event`, 'registration', { registrationId: registration.id, eventId });

  return created(res, { registration });
}

export async function myRegistrations(req, res) {
  const registrations = await prisma.registration.findMany({
    where: { userId: req.user.id },
    include: {
      event: { select: { id: true, name: true, slug: true, day: true, date: true, venue: true, capacity: true } },
      team: { select: { name: true } },
      attendance: { select: { status: true } },
    },
    orderBy: { registeredAt: 'desc' },
  });
  return ok(res, { registrations });
}

export async function cancel(req, res) {
  const reg = await prisma.registration.findFirst({
    where: { id: req.params.id, userId: req.user.id },
  });
  if (!reg) return notFound(res, 'Registration not found');
  if (reg.status === 'CANCELLED') return conflict(res, 'CONFLICT', 'Already cancelled');

  await prisma.registration.update({
    where: { id: req.params.id },
    data: { status: 'CANCELLED', cancelledAt: new Date() },
  });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'registration', resourceId: reg.id, metadata: { status: 'CANCELLED' }, req });

  // Send cancellation email
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { email: true, htpId: true, profile: { select: { fullName: true } } },
    });
    const event = await prisma.event.findUnique({ where: { id: reg.eventId }, select: { name: true, day: true } });
    sendRegistrationCancelled(user.email, {
      name: user.profile?.fullName || user.email,
      htpId: user.htpId,
      eventName: event.name,
      eventDay: event.day,
    }, req.user.id);
  } catch { /* ignore */ }

  // ── Waitlist auto-promotion ───────────────────────────────────────────────
  // After a cancellation, promote the oldest WAITLISTED registration to CONFIRMED
  // if capacity allows (team events: promote by team, individual: promote one slot)
  try {
    const event = await prisma.event.findUnique({
      where: { id: reg.eventId },
      select: { id: true, day: true, capacity: true, isOpen: true },
    });
    if (event?.isOpen) {
      const maxCapacity = EVENT_CAPACITIES[event.day] ?? event.capacity;
      const confirmed = await prisma.registration.count({
        where: { eventId: reg.eventId, status: { in: ['CONFIRMED', 'PENDING'] } },
      });
      if (confirmed < maxCapacity) {
        const next = await prisma.registration.findFirst({
          where: { eventId: reg.eventId, status: 'WAITLISTED' },
          orderBy: { registeredAt: 'asc' },
        });
        if (next) {
          await prisma.registration.update({
            where: { id: next.id },
            data: { status: 'CONFIRMED', confirmedAt: new Date() },
          });
          await audit({ actorId: null, action: 'UPDATE', resource: 'registration', resourceId: next.id, metadata: { status: 'CONFIRMED', promotedFromWaitlist: true }, req });

          // Notify promoted user
          try {
            const promotedUser = await prisma.user.findUnique({
              where: { id: next.userId },
              select: { email: true, htpId: true, profile: { select: { fullName: true } } },
            });
            const ev = await prisma.event.findUnique({
              where: { id: next.eventId },
              select: { name: true, date: true, venue: true },
            });
            sendWaitlistPromoted(promotedUser.email, {
              name: promotedUser.profile?.fullName || promotedUser.email,
              htpId: promotedUser.htpId,
              eventName: ev.name,
              eventDate: new Date(ev.date).toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }),
              eventVenue: ev.venue,
              frontendUrl: process.env.FRONTEND_URL,
            }, next.userId);
          } catch { /* ignore */ }
        }
      }
    }
  } catch { /* promotion failure must never break the cancel response */ }

  return ok(res, {}, 'Registration cancelled');
}

export async function listAll(req, res) {
  const { eventId, status, page = 1, limit = 50 } = req.query;
  const where = {};
  if (eventId) where.eventId = eventId;
  if (status) where.status = status;

  const [registrations, total] = await Promise.all([
    prisma.registration.findMany({
      where,
      include: {
        user: { select: { htpId: true, email: true } },
        event: { select: { name: true, day: true } },
        team: { select: { name: true } },
      },
      skip: (page - 1) * limit,
      take: Number(limit),
      orderBy: { registeredAt: 'desc' },
    }),
    prisma.registration.count({ where }),
  ]);

  return ok(res, { registrations }, null, { page: Number(page), limit: Number(limit), total });
}

export async function updateStatus(req, res) {
  const reg = await prisma.registration.findUnique({ where: { id: req.params.id } });
  if (!reg) return notFound(res, 'Registration not found');

  const updated = await prisma.registration.update({
    where: { id: req.params.id },
    data: { status: req.body.status, confirmedAt: req.body.status === 'CONFIRMED' ? new Date() : undefined },
  });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'registration', resourceId: reg.id, metadata: { status: req.body.status }, req });

  // Send confirmation email when admin approves (PENDING → CONFIRMED)
  if (req.body.status === 'CONFIRMED') {
    let userName = null;
    let userHtpId = null;
    try {
      const [user, eventFull] = await Promise.all([
        prisma.user.findUnique({ where: { id: reg.userId }, select: { email: true, htpId: true, profile: { select: { fullName: true } } } }),
        prisma.event.findUnique({ where: { id: reg.eventId }, select: { name: true, day: true, date: true, venue: true, format: true } }),
      ]);
      userName = user.profile?.fullName;
      userHtpId = user.htpId;
      let teamName = null;
      if (reg.teamId) {
        const t = await prisma.team.findUnique({ where: { id: reg.teamId }, select: { name: true } });
        teamName = t?.name;
      }
      sendRegistrationConfirmed(user.email, {
        name: user.profile?.fullName || user.email,
        htpId: user.htpId,
        eventName: eventFull.name,
        eventDay: eventFull.day,
        eventDate: new Date(eventFull.date).toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }),
        eventVenue: eventFull.venue,
        format: eventFull.format,
        teamName,
        frontendUrl: process.env.FRONTEND_URL,
      }, reg.userId);
    } catch { /* never block */ }

    notifySuperAdmin('Registration Confirmed', `Registration confirmed for ${userName || userHtpId || reg.userId.slice(0, 8)}`, 'registration', { registrationId: reg.id, status: 'CONFIRMED' });

    // Notify the participant
    notifyParticipant(reg.userId, 'Registration Confirmed', 'Your registration has been confirmed. You can now access your QR ticket.', 'registration', { registrationId: reg.id });
  }

  return ok(res, { registration: updated });
}

// Public endpoint: get capacity info for an event
export async function capacityInfo(req, res) {
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    select: { id: true, day: true, capacity: true, isOpen: true },
  });
  if (!event) return notFound(res, 'Event not found');

  const maxCapacity = EVENT_CAPACITIES[event.day] ?? event.capacity;
  const confirmed = await prisma.registration.count({
    where: { eventId: event.id, status: { in: ['CONFIRMED', 'PENDING'] } },
  });

  return ok(res, {
    capacity: maxCapacity,
    confirmed,
    remaining: Math.max(0, maxCapacity - confirmed),
    isFull: confirmed >= maxCapacity,
    isOpen: event.isOpen,
  });
}
