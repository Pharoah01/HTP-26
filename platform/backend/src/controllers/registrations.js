import { prisma } from '../config/db.js';
import { ok, created, notFound, conflict, forbidden, locked } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { publish, CHANNELS } from '../services/eventBus.js';
import {
  sendRegistrationConfirmed,
} from '../services/email.js';
import { notifySuperAdmin } from '../services/notifications.js';
import { notifyParticipant } from '../services/notifications.js';

// Capacity is managed via the database (admin panel).
// No hardcoded overrides — event.capacity is the single source of truth.

export async function register(req, res) {
  const { eventId, teamId } = req.body;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, name: true, isOpen: true, registrationPaused: true, format: true, day: true, capacity: true, teamMinSize: true, teamMaxSize: true },
  });
  if (!event) return notFound(res, 'Event not found');
  if (!event.isOpen) return locked(res, 'Registration not yet open');
  if (event.registrationPaused) return locked(res, 'Registration is temporarily paused');

  // Duplicate check — only block if not CANCELLED (allow re-registration after cancel)
  const existing = await prisma.registration.findUnique({
    where: { userId_eventId: { userId: req.user.id, eventId } },
  });
  if (existing && existing.status !== 'CANCELLED') {
    return conflict(res, 'CONFLICT', 'Already registered');
  }

  // Team validation for team events
  if (event.format === 'TEAM' && !teamId) {
    return conflict(res, 'VALIDATION_ERROR', 'Team required for this event');
  }

  // Determine incoming participant count (team size or 1 for individual)
  let teamMemberIds = [];
  if (event.format === 'TEAM' && teamId) {
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: { members: { select: { userId: true } } },
    });
    if (!team || team.eventId !== eventId) return notFound(res, 'Team not found');
    if (team.leaderId !== req.user.id) return forbidden(res, 'Only team leader can register');
    teamMemberIds = team.members.map((m) => m.userId);
  }

  // RSVP Architecture: Unlimited registrations
  // Assign CONFIRMED if under capacity, WAITLISTED if over
  const registration = await prisma.$transaction(async (tx) => {
    const confirmedCount = await tx.registration.count({
      where: { eventId, status: { in: ['CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED', 'FINAL_PENDING', 'FINAL_CONFIRMED'] } },
    });

    const underCapacity = confirmedCount < event.capacity;
    const status = underCapacity ? 'CONFIRMED' : 'WAITLISTED';

    if (event.format === 'TEAM' && teamId) {
      // Register all team members atomically
      const regs = await Promise.all(
        teamMemberIds.map((uid, idx) =>
          tx.registration.upsert({
            where: { userId_eventId: { userId: uid, eventId } },
            create: {
              userId: uid, eventId, teamId, status,
              confirmedAt: underCapacity ? new Date() : null,
              waitlistPosition: underCapacity ? null : confirmedCount + idx + 1,
            },
            update: {
              status, teamId,
              confirmedAt: underCapacity ? new Date() : null,
              waitlistPosition: underCapacity ? null : confirmedCount + idx + 1,
            },
          })
        )
      );
      return regs.find((r) => r.userId === req.user.id) || regs[0];
    } else {
      // Get next waitlist position if needed
      const waitlistPos = underCapacity ? null : confirmedCount + 1;
      return tx.registration.create({
        data: {
          userId: req.user.id, eventId, teamId: null, status,
          confirmedAt: underCapacity ? new Date() : null,
          waitlistPosition: waitlistPos,
        },
      });
    }
  });

  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'registration', resourceId: registration.id, req });

  // Lock team invite code after registration
  if (teamId) {
    prisma.team.update({ where: { id: teamId }, data: { isLocked: true } }).catch(() => {});
    prisma.teamInvite.updateMany({
      where: { teamId, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    }).catch(() => {});
  }

  // Push capacity update to SSE subscribers
  publish(CHANNELS.event(eventId), { type: 'capacity', eventId }).catch(() => {});

  // Send confirmation or waitlist email
  if (registration.status === 'CONFIRMED') {
    sendRegistrationConfirmed(req.user.email, {
      name: req.user.profile?.fullName || req.user.htpId,
      eventName: event.name,
      eventDay: event.day,
    }, req.user.id).catch(() => {});
  }

  notifySuperAdmin('New Registration', `${req.user.profile?.fullName || req.user.htpId} registered for ${event.name} [${registration.status}]`, 'registration', { registrationId: registration.id, eventId, status: registration.status });

  return created(res, { registration });
}

export async function myRegistrations(req, res) {
  const registrations = await prisma.registration.findMany({
    where: { userId: req.user.id },
    include: {
      event: { select: { id: true, name: true, slug: true, day: true, date: true, venue: true, capacity: true, plusCode: true, building: true, floor: true, room: true, venueInstructions: true, mapsUrl: true, reportingTime: true } },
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

  // ── Waitlist auto-promotion ───────────────────────────────────────────────
  // After a cancellation, promote the oldest WAITLISTED registration to CONFIRMED
  // if capacity allows (team events: promote by team, individual: promote one slot)
  try {
    const event = await prisma.event.findUnique({
      where: { id: reg.eventId },
      select: { id: true, day: true, capacity: true, isOpen: true },
    });
    if (event?.isOpen) {
      const maxCapacity = event.capacity;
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

          // Waitlist promotion — notification only, no email
          notifyParticipant(next.userId, 'Waitlist Promoted', 'A slot opened up and your registration has been confirmed.', 'registration', { registrationId: next.id });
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
        user: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } },
        event: { select: { name: true, day: true } },
        team: { select: { name: true, members: { select: { user: { select: { htpId: true, profile: { select: { fullName: true } } } } } } } },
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

// Public endpoint: get capacity info for an event (RSVP-aware)
export async function capacityInfo(req, res) {
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    select: { id: true, day: true, capacity: true, isOpen: true, registrationPaused: true },
  });
  if (!event) return notFound(res, 'Event not found');

  const [confirmed, waitlisted, totalRegistered] = await Promise.all([
    prisma.registration.count({
      where: { eventId: event.id, status: { in: ['CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED', 'FINAL_PENDING', 'FINAL_CONFIRMED'] } },
    }),
    prisma.registration.count({
      where: { eventId: event.id, status: 'WAITLISTED' },
    }),
    prisma.registration.count({
      where: { eventId: event.id, status: { notIn: ['CANCELLED', 'REJECTED'] } },
    }),
  ]);

  return ok(res, {
    capacity: event.capacity,
    confirmed,
    waitlisted,
    totalRegistered,
    remaining: Math.max(0, event.capacity - confirmed),
    isFull: false, // Never "full" — registrations always open (waitlisted)
    isOpen: event.isOpen,
    isPaused: event.registrationPaused,
  });
}
