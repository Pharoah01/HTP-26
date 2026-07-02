import { prisma } from '../config/db.js';
import { ok, notFound, conflict, forbidden, badRequest } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { redis, KEYS } from '../config/redis.js';
import { logger } from '../utils/logger.js';
import { notifyAdmin } from '../services/notifications.js';

// ─── Participant: Respond to RSVP ─────────────────────────────────────────────
export async function respondRsvp(req, res) {
  const { registrationId, response, absentMembers } = req.body;
  if (!['confirmed', 'declined'].includes(response)) {
    return badRequest(res, 'Response must be "confirmed" or "declined"');
  }

  const reg = await prisma.registration.findFirst({
    where: { id: registrationId, userId: req.user.id },
    include: { event: { select: { id: true, name: true, rsvpDeadline: true, capacity: true } } },
  });
  if (!reg) return notFound(res, 'Registration not found');

  // Must be in RSVP_PENDING state
  if (!['RSVP_PENDING', 'CONFIRMED'].includes(reg.status)) {
    return conflict(res, 'CONFLICT', 'Registration is not in an RSVP-eligible state');
  }

  // Check deadline
  if (reg.event.rsvpDeadline && new Date() > new Date(reg.event.rsvpDeadline)) {
    return conflict(res, 'DEADLINE_PASSED', 'RSVP deadline has passed');
  }

  // Check capacity — don't allow more confirmations than event capacity
  if (response === 'confirmed') {
    const confirmedCount = await prisma.registration.count({
      where: { eventId: reg.event.id, status: 'RSVP_CONFIRMED' },
    });
    // For team events, count how many seats this confirmation would take
    const seatsNeeded = reg.teamId
      ? await prisma.registration.count({ where: { teamId: reg.teamId, eventId: reg.event.id, status: { in: ['RSVP_PENDING', 'CONFIRMED'] } } })
      : 1;
    if ((confirmedCount + seatsNeeded) > reg.event.capacity) {
      return conflict(res, 'CAPACITY_FULL', 'Event capacity reached. No more spots available.');
    }
  }

  const previousStatus = reg.status;
  const newStatus = response === 'confirmed' ? 'RSVP_CONFIRMED' : 'RSVP_DECLINED';

  // Update registration
  const updateData = { status: newStatus, rsvpResponse: response, rsvpAt: new Date() };
  await prisma.registration.update({ where: { id: reg.id }, data: updateData });

  // For team events: handle team-wide response
  if (reg.teamId) {
    if (response === 'confirmed' && absentMembers && absentMembers.length > 0) {
      // Partial: confirm attending, decline absent
      await prisma.registration.updateMany({
        where: { teamId: reg.teamId, eventId: reg.eventId, status: previousStatus, id: { not: reg.id }, userId: { notIn: absentMembers } },
        data: updateData,
      });
      await prisma.registration.updateMany({
        where: { teamId: reg.teamId, eventId: reg.eventId, status: previousStatus, userId: { in: absentMembers } },
        data: { status: 'RSVP_DECLINED', rsvpResponse: 'absent_member', rsvpAt: new Date() },
      });
    } else if (response === 'confirmed') {
      // Full team confirms
      await prisma.registration.updateMany({
        where: { teamId: reg.teamId, eventId: reg.eventId, status: previousStatus, id: { not: reg.id } },
        data: updateData,
      });
    } else {
      // Team declined
      await prisma.registration.updateMany({
        where: { teamId: reg.teamId, eventId: reg.eventId, status: previousStatus, id: { not: reg.id } },
        data: updateData,
      });
    }
  }

  // Log
  await prisma.rsvpLog.create({
    data: {
      registrationId: reg.id,
      userId: req.user.id,
      eventId: reg.eventId,
      round: 1,
      response,
      previousStatus,
      newStatus,
    },
  });

  // If declined — auto-promotion disabled (admin manages manually)
  // if (response === 'declined') {
  //   await promoteFromWaitlist(reg.eventId, reg.event.capacity);
  // }

  await redis.del(KEYS.eventsListCache());
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'registration', resourceId: reg.id, metadata: { response, newStatus }, req });

  return ok(res, { status: newStatus, response });
}

// ─── Admin: Trigger RSVP for an event ─────────────────────────────────────────
export async function triggerRsvp(req, res) {
  const { eventId } = req.body;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) return notFound(res, 'Event not found');

  // Move all CONFIRMED registrations to RSVP_PENDING
  const registrations = await prisma.registration.findMany({
    where: { eventId, status: 'CONFIRMED' },
    include: {
      user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
      team: { select: { id: true, leaderId: true } },
    },
  });

  if (registrations.length === 0) return ok(res, { triggered: 0, eventName: event.name });

  await prisma.registration.updateMany({
    where: { eventId, status: 'CONFIRMED' },
    data: { status: 'RSVP_PENDING' },
  });

  // Update event RSVP timestamp
  await prisma.event.update({ where: { id: eventId }, data: { rsvpTriggeredAt: new Date() } });

  // Send RSVP emails — for team events, only email team leaders
  // Staggered to avoid Gmail rate limiting (500ms between each)
  const { sendRsvpRequest } = await import('../services/email.js');
  const emailedUserIds = new Set();
  const emailQueue = [];
  for (const reg of registrations) {
    if (reg.team && reg.team.leaderId !== reg.user.id) continue;
    if (emailedUserIds.has(reg.user.id)) continue;
    emailedUserIds.add(reg.user.id);
    emailQueue.push(reg);
  }

  // Send in staggered batches to avoid Gmail 421 throttle
  (async () => {
    for (let i = 0; i < emailQueue.length; i++) {
      const reg = emailQueue[i];
      sendRsvpRequest(reg.user.email, {
        name: reg.user.profile?.fullName || 'Participant',
        eventName: event.name,
        deadline: event.rsvpDeadline,
      }, reg.user.id).catch(() => {});
      if (i > 0 && i % 10 === 0) await new Promise(r => setTimeout(r, 5000));
      else await new Promise(r => setTimeout(r, 500));
    }
  })();

  // Log
  await prisma.rsvpLog.createMany({
    data: registrations.map((r) => ({
      id: crypto.randomUUID(),
      registrationId: r.id,
      userId: r.userId,
      eventId,
      round: 1,
      response: 'sent',
      previousStatus: 'CONFIRMED',
      newStatus: 'RSVP_PENDING',
    })),
  });

  await redis.del(KEYS.eventsListCache());
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: 'rsvp_triggered', count: registrations.length }, req });

  notifyAdmin(
    'RSVP Triggered',
    `${event.name}: ${registrations.length} participants notified`,
    'registration',
    { eventId, count: registrations.length }
  );

  return ok(res, { triggered: registrations.length, eventName: event.name });
}

// ─── Admin: Get RSVP metrics for an event ─────────────────────────────────────
export async function rsvpMetrics(req, res) {
  const { eventId } = req.params;
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) return notFound(res, 'Event not found');

  const counts = await prisma.registration.groupBy({
    by: ['status'],
    where: { eventId, status: { notIn: ['CANCELLED', 'REJECTED'] } },
    _count: { id: true },
  });

  const statusMap = Object.fromEntries(counts.map((c) => [c.status, c._count.id]));

  const totalRegistered = counts.reduce((sum, c) => sum + c._count.id, 0);
  const confirmed = statusMap.CONFIRMED || 0;
  const waitlisted = statusMap.WAITLISTED || 0;
  const rsvpPending = statusMap.RSVP_PENDING || 0;
  const rsvpConfirmed = statusMap.RSVP_CONFIRMED || 0;
  const rsvpDeclined = statusMap.RSVP_DECLINED || 0;
  const rsvpExpired = statusMap.RSVP_EXPIRED || 0;
  const checkedIn = statusMap.CHECKED_IN || 0;
  const attended = statusMap.ATTENDED || 0;
  const noShow = statusMap.NO_SHOW || 0;

  const expectedAttendance = rsvpConfirmed + confirmed;

  return ok(res, {
    capacity: event.capacity,
    totalRegistered,
    confirmed,
    waitlisted,
    rsvpPending,
    rsvpConfirmed,
    rsvpDeclined,
    rsvpExpired,
    checkedIn,
    attended,
    noShow,
    expectedAttendance,
    rsvpTriggeredAt: event.rsvpTriggeredAt,
    rsvpDeadline: event.rsvpDeadline,
  });
}

// ─── Admin: Promote from waitlist manually ────────────────────────────────────
export async function promoteWaitlist(req, res) {
  const { eventId, count } = req.body;
  const promoted = await promoteFromWaitlist(eventId, null, count);
  await audit({ actorId: req.user.id, action: 'OVERRIDE', resource: 'registration', metadata: { action: 'manual_waitlist_promote', eventId, promoted }, req });
  return ok(res, { promoted });
}

// ─── Admin: Force status change ───────────────────────────────────────────────
export async function forceStatus(req, res) {
  const { registrationId, newStatus } = req.body;
  const reg = await prisma.registration.findUnique({ where: { id: registrationId } });
  if (!reg) return notFound(res, 'Registration not found');

  const previousStatus = reg.status;
  await prisma.registration.update({ where: { id: registrationId }, data: { status: newStatus } });

  await prisma.rsvpLog.create({
    data: {
      registrationId,
      userId: reg.userId,
      eventId: reg.eventId,
      round: 0,
      response: 'admin_override',
      previousStatus,
      newStatus,
      metadata: { overrideBy: req.user.id },
    },
  });

  await redis.del(KEYS.eventsListCache());
  await audit({ actorId: req.user.id, action: 'OVERRIDE', resource: 'registration', resourceId: registrationId, metadata: { previousStatus, newStatus }, req });

  return ok(res, { previousStatus, newStatus });
}

// ─── Admin: Export registrations as CSV ───────────────────────────────────────
export async function exportCsv(req, res) {
  const { eventId } = req.params;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { name: true, slug: true, capacity: true } });
  if (!event) return notFound(res, 'Event not found');

  const registrations = await prisma.registration.findMany({
    where: { eventId },
    include: {
      user: { select: { htpId: true, email: true, profile: { select: { fullName: true, phone: true, collegeName: true, organization: true, userType: true, yearOfStudy: true, department: true } } } },
      team: { select: { name: true } },
      attendance: { select: { status: true, markedAt: true } },
    },
    orderBy: { registeredAt: 'asc' },
  });

  const statusCounts = {};
  for (const r of registrations) {
    statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
  }
  const promotedCount = registrations.filter(r => r.promotedFromWaitlistAt).length;

  const summary = [
    ['--- RSVP REPORT ---'],
    [`Event: ${event.name}`],
    [`Capacity: ${event.capacity}`],
    [`Total Registered: ${registrations.length}`],
    [''],
    ['--- STATUS BREAKDOWN ---'],
    [`Confirmed: ${statusCounts.CONFIRMED || 0}`],
    [`Waitlisted: ${statusCounts.WAITLISTED || 0}`],
    [`RSVP Pending: ${statusCounts.RSVP_PENDING || 0}`],
    [`RSVP Confirmed: ${statusCounts.RSVP_CONFIRMED || 0}`],
    [`RSVP Declined: ${statusCounts.RSVP_DECLINED || 0}`],
    [`RSVP Expired: ${statusCounts.RSVP_EXPIRED || 0}`],
    [`Checked In: ${statusCounts.CHECKED_IN || 0}`],
    [`Attended: ${statusCounts.ATTENDED || 0}`],
    [`No Show: ${statusCounts.NO_SHOW || 0}`],
    [`Cancelled: ${statusCounts.CANCELLED || 0}`],
    [`Auto-Promoted from Waitlist: ${promotedCount}`],
    [''],
    ['--- PARTICIPANT DETAILS ---'],
  ];

  const headers = [
    'HTP_ID', 'Name', 'Email', 'Phone', 'Type', 'College/Org', 'Department', 'Year',
    'Team', 'Status', 'Registered_At', 'RSVP_Response', 'RSVP_At',
    'Waitlist_Position', 'Promoted_From_Waitlist_At', 'Attendance', 'Attendance_At',
  ];

  const rows = registrations.map((r) => [
    r.user.htpId,
    r.user.profile?.fullName || '',
    r.user.email,
    r.user.profile?.phone || '',
    r.user.profile?.userType || '',
    r.user.profile?.collegeName || r.user.profile?.organization || '',
    r.user.profile?.department || '',
    r.user.profile?.yearOfStudy || '',
    r.team?.name || '',
    r.status,
    r.registeredAt?.toISOString() || '',
    r.rsvpResponse || '',
    r.rsvpAt?.toISOString() || '',
    r.waitlistPosition ?? '',
    r.promotedFromWaitlistAt?.toISOString() || '',
    r.attendance?.status || '',
    r.attendance?.markedAt?.toISOString() || '',
  ]);

  const csvContent = [
    ...summary.map((row) => row.join(',')),
    headers.map((h) => `"${h}"`).join(','),
    ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${event.slug}-rsvp-report.csv"`);
  return res.send(csvContent);
}

// ─── Promote participants from waitlist ───────────────────────────────────────
export async function promoteFromWaitlist(eventId, capacity, count) {
  if (!capacity) {
    const event = await prisma.event.findUnique({ where: { id: eventId }, select: { capacity: true } });
    capacity = event?.capacity || 0;
  }

  const activeStatuses = ['CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED', 'CHECKED_IN', 'ATTENDED'];
  const activeCount = await prisma.registration.count({
    where: { eventId, status: { in: activeStatuses } },
  });

  const slotsAvailable = count || Math.max(0, capacity - activeCount);
  if (slotsAvailable <= 0) return 0;

  const waitlisted = await prisma.registration.findMany({
    where: { eventId, status: 'WAITLISTED' },
    orderBy: [{ waitlistPosition: 'asc' }, { registeredAt: 'asc' }],
    take: slotsAvailable,
    include: { user: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } } },
  });

  if (waitlisted.length === 0) return 0;

  const eventDetails = await prisma.event.findUnique({ where: { id: eventId }, select: { name: true } });

  const now = new Date();
  for (const reg of waitlisted) {
    await prisma.registration.update({
      where: { id: reg.id },
      data: { status: 'RSVP_PENDING', promotedFromWaitlistAt: now, confirmedAt: now },
    });

    await prisma.rsvpLog.create({
      data: {
        registrationId: reg.id,
        userId: reg.userId,
        eventId,
        round: 0,
        response: 'promoted',
        previousStatus: 'WAITLISTED',
        newStatus: 'RSVP_PENDING',
      },
    });

    // Send RSVP request — promoted participant must confirm or decline
    const { sendWaitlistPromoted } = await import('../services/email.js');
    sendWaitlistPromoted(reg.user.email, {
      name: reg.user.profile?.fullName || 'Participant',
      eventName: eventDetails?.name || 'Event',
      frontendUrl: process.env.FRONTEND_URL,
    }, reg.userId).catch(() => {});
  }

  logger.info('Waitlist promotion', { eventId, promoted: waitlisted.length });
  return waitlisted.length;
}

// ─── Admin: Send RSVP reminders ───────────────────────────────────────────────
export async function sendReminders(req, res) {
  const { eventId } = req.body;

  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, name: true, rsvpDeadline: true } });
  if (!event) return notFound(res, 'Event not found');

  const pending = await prisma.registration.findMany({
    where: { eventId, status: 'RSVP_PENDING' },
    include: { user: { select: { id: true, email: true, profile: { select: { fullName: true } } } }, team: { select: { leaderId: true } } },
  });

  const { sendRsvpRequest } = await import('../services/email.js');
  const reminded = new Set();
  const reminderQueue = [];
  for (const reg of pending) {
    if (reg.team && reg.team.leaderId !== reg.userId) continue;
    if (reminded.has(reg.userId)) continue;
    reminded.add(reg.userId);
    reminderQueue.push(reg);
  }

  // Send staggered to avoid Gmail throttle
  (async () => {
    for (let i = 0; i < reminderQueue.length; i++) {
      const reg = reminderQueue[i];
      sendRsvpRequest(reg.user.email, {
        name: reg.user.profile?.fullName || 'Participant',
        eventName: event.name,
        deadline: event.rsvpDeadline,
      }, reg.user.id).catch(() => {});
      if (i > 0 && i % 10 === 0) await new Promise(r => setTimeout(r, 5000));
      else await new Promise(r => setTimeout(r, 500));
    }
  })();

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: 'rsvp_reminder', reminded: reminded.size }, req });

  return ok(res, { reminded: reminded.size });
}

// ─── Admin: Extend RSVP deadline ─────────────────────────────────────────────
export async function extendDeadline(req, res) {
  const { eventId, newDeadline } = req.body;

  await prisma.event.update({ where: { id: eventId }, data: { rsvpDeadline: new Date(newDeadline) } });

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: 'extend_deadline', newDeadline }, req });

  return ok(res, { newDeadline });
}

// ─── Admin: Pause/Resume registrations ────────────────────────────────────────
export async function toggleRegistrationPause(req, res) {
  const { eventId } = req.body;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { registrationPaused: true } });
  if (!event) return notFound(res, 'Event not found');

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: { registrationPaused: !event.registrationPaused },
  });

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { registrationPaused: updated.registrationPaused }, req });

  return ok(res, { registrationPaused: updated.registrationPaused });
}

// ─── Admin: Close waitlist ────────────────────────────────────────────────────
export async function closeWaitlist(req, res) {
  const { eventId } = req.body;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, name: true } });
  if (!event) return notFound(res, 'Event not found');

  const waitlisted = await prisma.registration.findMany({
    where: { eventId, status: 'WAITLISTED' },
    include: { user: { select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } } } },
  });

  if (waitlisted.length === 0) return ok(res, { rejected: 0 });

  await prisma.registration.updateMany({
    where: { eventId, status: 'WAITLISTED' },
    data: { status: 'REJECTED' },
  });

  const { sendEmail } = await import('../services/email.js');
  // Staggered sending to avoid Gmail throttle
  (async () => {
    for (let i = 0; i < waitlisted.length; i++) {
      const reg = waitlisted[i];
      const subject = `Update on Your Registration - ${event.name} | HTP 2026`;
      const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"/></head><body style="margin:0;padding:0;background:#0a0714;font-family:ui-monospace,monospace;">
      <div style="max-width:600px;margin:0 auto;padding:32px 16px;">
        <div style="text-align:center;margin-bottom:24px;">
          <h1 style="color:#9b7dff;font-size:18px;letter-spacing:4px;margin:0;">HACK THE PLANET</h1>
          <p style="color:#8b7ab8;font-size:10px;margin:4px 0 0;">OWASP STUDENT CHAPTER · SATHYABAMA INSTITUTE</p>
        </div>
        <div style="border:1px solid #2e2350;padding:20px;margin-bottom:16px;background:rgba(18,12,36,0.9);">
          <p style="color:#c6b8e8;font-size:13px;margin:0 0 12px;">Hi ${reg.user.profile?.fullName || 'Participant'},</p>
          <p style="color:#c6b8e8;font-size:13px;margin:0 0 12px;">Thank you for your interest in <strong style="color:#f4f0ff;">${event.name}</strong>.</p>
          <p style="color:#c6b8e8;font-size:13px;margin:0 0 12px;">Unfortunately, all available spots for this event have been filled. We were unable to accommodate your registration at this time.</p>
          <p style="color:#c6b8e8;font-size:13px;margin:0 0 12px;">We appreciate your enthusiasm and encourage you to check out our other events.</p>
          <p style="color:#8b7ab8;font-size:11px;margin:16px 0 0;">— Team Hack The Planet</p>
        </div>
      </div>
    </body></html>`;
      sendEmail({ to: reg.user.email, subject, html, type: 'waitlist_closed', userId: reg.user.id, metadata: { eventName: event.name } }).catch(() => {});
      if (i > 0 && i % 10 === 0) await new Promise(r => setTimeout(r, 5000));
      else await new Promise(r => setTimeout(r, 500));
    }
  })();

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: 'close_waitlist', rejected: waitlisted.length }, req });

  return ok(res, { rejected: waitlisted.length, eventName: event.name });
}
