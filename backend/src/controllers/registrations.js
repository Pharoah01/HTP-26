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
    select: { id: true, name: true, isOpen: true, registrationPaused: true, format: true, day: true, date: true, venue: true, capacity: true, teamMinSize: true, teamMaxSize: true },
  });
  if (!event) return notFound(res, 'Event not found');
  if (event.day === 'DAY5') return locked(res, 'Hackathon registration is permanently closed');
  if (!event.isOpen) return locked(res, 'Registration is closed for this event');
  if (event.registrationPaused) return locked(res, 'Registration is temporarily paused');

  // Professionals can only register for Expert Talk (DAY1)
  if (req.user.profileComplete) {
    const profile = await prisma.profile.findUnique({ where: { userId: req.user.id }, select: { userType: true } });
    if (profile?.userType === 'PROFESSIONAL' && event.day !== 'DAY1') {
      return forbidden(res, 'Professional participants can only register for Expert Talk');
    }
  }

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

  // All registrations start as REGISTERED if under capacity, WAITLISTED if over
  const registration = await prisma.$transaction(async (tx) => {
    const activeCount = await tx.registration.count({
      where: { eventId, status: { in: ['REGISTERED', 'CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED'] } },
    });

    // For team events: check if the ENTIRE team fits within capacity
    const incomingCount = event.format === 'TEAM' && teamId ? teamMemberIds.length : 1;
    const underCapacity = (activeCount + incomingCount) <= event.capacity;
    const status = underCapacity ? 'REGISTERED' : 'WAITLISTED';

    if (event.format === 'TEAM' && teamId) {
      // Register all team members atomically with the SAME status
      const regs = await Promise.all(
        teamMemberIds.map((uid, idx) =>
          tx.registration.upsert({
            where: { userId_eventId: { userId: uid, eventId } },
            create: {
              userId: uid, eventId, teamId, status,
              waitlistPosition: underCapacity ? null : activeCount + idx + 1,
            },
            update: {
              status, teamId,
              waitlistPosition: underCapacity ? null : activeCount + idx + 1,
            },
          })
        )
      );
      return regs.find((r) => r.userId === req.user.id) || regs[0];
    } else {
      return tx.registration.upsert({
        where: { userId_eventId: { userId: req.user.id, eventId } },
        create: {
          userId: req.user.id, eventId, teamId: null, status,
          waitlistPosition: underCapacity ? null : activeCount + 1,
        },
        update: {
          status, teamId: null,
          waitlistPosition: underCapacity ? null : activeCount + 1,
          cancelledAt: null,
        },
      });
    }
  });

  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'registration', resourceId: registration.id, metadata: { eventName: event.name, eventId, teamId: teamId || null, status: registration.status, userName: req.user.profile?.fullName, htpId: req.user.htpId }, req });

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

  // No confirmation email sent here — email is sent only when admin confirms via /admin/registrations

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
    include: { event: { select: { id: true, isLocked: true, capacity: true } } },
  });
  if (!reg) return notFound(res, 'Registration not found');
  if (reg.status === 'CANCELLED') return conflict(res, 'CONFLICT', 'Already cancelled');

  // Edge Case 19: Block cancellation after event is locked
  if (reg.event.isLocked) return locked(res, 'Event is locked — cancellation not allowed');

  const previousStatus = reg.status;
  await prisma.registration.update({
    where: { id: req.params.id },
    data: { status: 'CANCELLED', cancelledAt: new Date() },
  });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'registration', resourceId: reg.id, metadata: { previousStatus, newStatus: 'CANCELLED', eventId: reg.eventId, userName: req.user.profile?.fullName, htpId: req.user.htpId }, req });

  // Waitlist auto-promotion disabled — admin manages manually via /admin/rsvp
  // try {
  //   const { promoteFromWaitlist } = await import('./rsvp.js');
  //   await promoteFromWaitlist(reg.eventId, reg.event.capacity);
  // } catch { }

  // Unlock team so leader can modify roster and re-register
  if (reg.teamId) {
    await prisma.team.update({ where: { id: reg.teamId }, data: { isLocked: false } }).catch(() => {});
    // Cancel all team members' registrations for this event
    await prisma.registration.updateMany({
      where: { teamId: reg.teamId, eventId: reg.eventId, status: { notIn: ['CANCELLED', 'REJECTED'] }, id: { not: reg.id } },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    }).catch(() => {});
  }

  return ok(res, {}, 'Registration cancelled');
}

export async function listAll(req, res) {
  const { eventId, status, search, page = 1, limit = 50 } = req.query;
  const where = {};
  if (eventId) where.eventId = eventId;
  if (status) where.status = status;
  if (search) {
    where.OR = [
      { user: { email: { contains: search, mode: 'insensitive' } } },
      { user: { htpId: { contains: search, mode: 'insensitive' } } },
      { user: { profile: { fullName: { contains: search, mode: 'insensitive' } } } },
      { team: { name: { contains: search, mode: 'insensitive' } } },
    ];
  }

  const [registrations, total, cancelledCount] = await Promise.all([
    prisma.registration.findMany({
      where,
      include: {
        user: { select: { htpId: true, email: true, profile: { select: { fullName: true, phone: true, collegeName: true, yearOfStudy: true, department: true } } } },
        event: { select: { name: true, day: true } },
        team: { select: { name: true, members: { select: { user: { select: { htpId: true, profile: { select: { fullName: true } } } } } } } },
      },
      skip: (page - 1) * limit,
      take: Number(limit),
      orderBy: { registeredAt: 'asc' },
    }),
    prisma.registration.count({ where }),
    prisma.registration.count({ where: { ...where, status: 'CANCELLED' } }),
  ]);

  const activeTotal = total - (status ? 0 : cancelledCount);

  return ok(res, { registrations }, null, { page: Number(page), limit: Number(limit), total, activeTotal, cancelledCount });
}

export async function updateStatus(req, res) {
  const reg = await prisma.registration.findUnique({ where: { id: req.params.id } });
  if (!reg) return notFound(res, 'Registration not found');

  // When confirming: go directly to RSVP_PENDING (merged flow)
  const targetStatus = req.body.status === 'CONFIRMED' ? 'RSVP_PENDING' : req.body.status;

  const updated = await prisma.registration.update({
    where: { id: req.params.id },
    data: { status: targetStatus, confirmedAt: req.body.status === 'CONFIRMED' ? new Date() : undefined },
  });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'registration', resourceId: reg.id, metadata: { status: targetStatus, previousStatus: reg.status, eventId: reg.eventId, userId: reg.userId }, req });

  // Send combined confirmation + RSVP email
  if (req.body.status === 'CONFIRMED') {
    try {
      const [user, eventFull] = await Promise.all([
        prisma.user.findUnique({ where: { id: reg.userId }, select: { email: true, htpId: true, profile: { select: { fullName: true } } } }),
        prisma.event.findUnique({ where: { id: reg.eventId }, select: { name: true, day: true, date: true, venue: true, format: true, rsvpDeadline: true } }),
      ]);
      let teamName = null;
      if (reg.teamId) {
        const t = await prisma.team.findUnique({ where: { id: reg.teamId }, select: { name: true } });
        teamName = t?.name;
      }

      // Send single email: confirmation + RSVP request combined
      sendRegistrationConfirmed(user.email, {
        name: user.profile?.fullName || user.email,
        htpId: user.htpId,
        eventName: eventFull.name,
        eventDay: eventFull.day,
        eventDate: new Date(eventFull.date).toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }),
        eventVenue: eventFull.venue,
        format: eventFull.format,
        teamName,
        rsvpDeadline: eventFull.rsvpDeadline,
        frontendUrl: process.env.FRONTEND_URL,
      }, reg.userId);

      notifySuperAdmin('Registration Confirmed + RSVP Sent', `${user.profile?.fullName || user.htpId} confirmed for ${eventFull.name}`, 'registration', { registrationId: reg.id, status: 'RSVP_PENDING' });
      notifyParticipant(reg.userId, 'Registration Confirmed', 'Your registration has been confirmed. Please confirm your attendance from the dashboard.', 'registration', { registrationId: reg.id });
    } catch { /* never block */ }
  }

  return ok(res, { registration: updated });
}

// Bulk confirm all REGISTERED participants for an event
export async function bulkConfirm(req, res) {
  const { eventId } = req.body;

  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, name: true } });
  if (!event) return notFound(res, 'Event not found');

  // Find all registrations with REGISTERED status for this event
  const registrations = await prisma.registration.findMany({
    where: { eventId, status: 'REGISTERED' },
    include: { user: { select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } } }, team: { select: { id: true, name: true, leaderId: true } } },
  });

  if (registrations.length === 0) return ok(res, { confirmed: 0, message: 'No registrations to confirm' });

  // Update all to RSVP_PENDING (merged confirm + RSVP flow)
  await prisma.registration.updateMany({
    where: { eventId, status: 'REGISTERED' },
    data: { status: 'RSVP_PENDING', confirmedAt: new Date() },
  });

  // Get event details for email
  const eventFull = await prisma.event.findUnique({ where: { id: eventId }, select: { name: true, day: true, date: true, venue: true, format: true, rsvpDeadline: true } });

  // For team events: only email team leaders (saves quota)
  // For individual events: email everyone
  let emailQueue;
  if (eventFull.format === 'TEAM') {
    const leaderIds = new Set();
    emailQueue = registrations.filter(reg => {
      if (reg.team && reg.user.id === reg.team.leaderId && !leaderIds.has(reg.team.id)) {
        leaderIds.add(reg.team.id);
        return true;
      }
      return false;
    });
  } else {
    emailQueue = registrations;
  }

  // Send confirmation emails in background using batch strategy (non-blocking)
  // Rate: ~20 emails/min (safe for Gmail, avoids daily quota burst)
  (async () => {
    const BATCH_SIZE = 5;
    const BATCH_DELAY_MS = 10000; // 10 seconds between batches
    for (let i = 0; i < emailQueue.length; i += BATCH_SIZE) {
      const batch = emailQueue.slice(i, i + BATCH_SIZE);
      for (const [idx, reg] of batch.entries()) {
        try {
          if (idx > 0) await new Promise(resolve => setTimeout(resolve, 2000)); // 2s between each email
          // Get team members for team events
          let teamMembers = null;
          if (eventFull.format === 'TEAM' && reg.team?.id) {
            const members = await prisma.teamMember.findMany({
              where: { teamId: reg.team.id },
              include: { user: { select: { htpId: true, profile: { select: { fullName: true } } } } },
            });
            teamMembers = members.map(m => ({ name: m.user.profile?.fullName || 'Unknown', htpId: m.user.htpId }));
          }
          sendRegistrationConfirmed(reg.user.email, {
            name: reg.user.profile?.fullName || reg.user.email,
            htpId: reg.user.htpId,
            eventName: eventFull.name,
            eventDay: eventFull.day,
            eventDate: new Date(eventFull.date).toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }),
            eventVenue: eventFull.venue,
            format: eventFull.format,
            teamName: reg.team?.name || null,
            teamMembers,
            rsvpDeadline: eventFull.rsvpDeadline,
            frontendUrl: process.env.FRONTEND_URL,
          }, reg.user.id);
        } catch { /* never block */ }
      }
      // Wait between batches
      if (i + BATCH_SIZE < registrations.length) {
        await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
      }
    }
  })();

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'registration_bulk_confirm', resourceId: eventId, metadata: { eventName: event.name, confirmed: registrations.length, emailsSent: emailQueue.length }, req });

  notifySuperAdmin('Bulk Confirm', `${registrations.length} participants confirmed for ${event.name} — RSVP emails sending`, 'registration', { eventId, count: registrations.length });

  return ok(res, { confirmed: registrations.length, message: `${registrations.length} participants confirmed and RSVP emails sending` });
}

// Public endpoint: get capacity info for an event (RSVP-aware)
export async function capacityInfo(req, res) {
  const event = await prisma.event.findUnique({
    where: { id: req.params.eventId },
    select: { id: true, day: true, capacity: true, isOpen: true, registrationPaused: true },
  });
  if (!event) return notFound(res, 'Event not found');

  const [confirmed, registered, waitlisted, totalRegistered] = await Promise.all([
    prisma.registration.count({
      where: { eventId: event.id, status: { in: ['CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED'] } },
    }),
    prisma.registration.count({
      where: { eventId: event.id, status: 'REGISTERED' },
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
    registered,
    waitlisted,
    totalRegistered,
    remaining: Math.max(0, event.capacity - (registered + confirmed)),
    isFull: (registered + confirmed) >= event.capacity,
    isOpen: event.isOpen,
    isPaused: event.registrationPaused,
  });
}
