import { prisma } from '../config/db.js';
import { ok, notFound, conflict, forbidden, badRequest } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { redis, KEYS } from '../config/redis.js';
import { logger } from '../utils/logger.js';
import { notifyAdmin } from '../services/notifications.js';

// ─── Participant: Respond to RSVP ─────────────────────────────────────────────
export async function respondRsvp(req, res) {
  const { registrationId, response, absentMembers } = req.body; // absentMembers: optional array of userIds who won't attend
  if (!['confirmed', 'declined'].includes(response)) {
    return badRequest(res, 'Response must be "confirmed" or "declined"');
  }

  const reg = await prisma.registration.findFirst({
    where: { id: registrationId, userId: req.user.id },
    include: { event: { select: { id: true, name: true, rsvpDeadline1: true, rsvpDeadline2: true, capacity: true } } },
  });
  if (!reg) return notFound(res, 'Registration not found');

  // Determine which round we're in
  const now = new Date();
  let round = 0;
  if (['RSVP_PENDING', 'CONFIRMED'].includes(reg.status)) round = 1;
  else if (['FINAL_PENDING', 'RSVP_CONFIRMED'].includes(reg.status)) round = 2;
  else return conflict(res, 'CONFLICT', 'Registration is not in an RSVP-eligible state');

  // Check deadline
  const deadline = round === 1 ? reg.event.rsvpDeadline1 : reg.event.rsvpDeadline2;
  if (deadline && now > deadline) {
    return conflict(res, 'DEADLINE_PASSED', 'RSVP deadline has passed');
  }

  const previousStatus = reg.status;
  let newStatus;

  if (round === 1) {
    newStatus = response === 'confirmed' ? 'RSVP_CONFIRMED' : 'RSVP_DECLINED';
  } else {
    newStatus = response === 'confirmed' ? 'FINAL_CONFIRMED' : 'FINAL_DECLINED';
  }

  // Update registration
  const updateData = { status: newStatus };
  if (round === 1) {
    updateData.rsvp1Response = response;
    updateData.rsvp1At = now;
  } else {
    updateData.rsvp2Response = response;
    updateData.rsvp2At = now;
  }

  await prisma.registration.update({ where: { id: reg.id }, data: updateData });

  // For team events: handle partial attendance
  if (reg.teamId) {
    if (response === 'confirmed' && absentMembers && absentMembers.length > 0) {
      // Partial attendance: confirm attending members, decline absent ones
      await prisma.registration.updateMany({
        where: { teamId: reg.teamId, eventId: reg.eventId, status: previousStatus, id: { not: reg.id }, userId: { notIn: absentMembers } },
        data: updateData,
      });
      // Mark absent members as declined
      const declineData = { status: round === 1 ? 'RSVP_DECLINED' : 'FINAL_DECLINED' };
      if (round === 1) { declineData.rsvp1Response = 'absent_member'; declineData.rsvp1At = now; }
      else { declineData.rsvp2Response = 'absent_member'; declineData.rsvp2At = now; }
      await prisma.registration.updateMany({
        where: { teamId: reg.teamId, eventId: reg.eventId, status: previousStatus, userId: { in: absentMembers } },
        data: declineData,
      });
    } else if (response === 'confirmed') {
      // Full team attendance
      await prisma.registration.updateMany({
        where: { teamId: reg.teamId, eventId: reg.eventId, status: previousStatus, id: { not: reg.id } },
        data: updateData,
      });
    } else {
      // Team declined entirely
      await prisma.registration.updateMany({
        where: { teamId: reg.teamId, eventId: reg.eventId, status: previousStatus, id: { not: reg.id } },
        data: updateData,
      });
    }
  }

  // Log RSVP response
  await prisma.rsvpLog.create({
    data: {
      registrationId: reg.id,
      userId: req.user.id,
      eventId: reg.eventId,
      round,
      response,
      previousStatus,
      newStatus,
    },
  });

  // If declined, promote from waitlist
  if (response === 'declined') {
    await promoteFromWaitlist(reg.eventId, reg.event.capacity);
  }

  await redis.del(KEYS.eventsListCache());
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'registration', resourceId: reg.id, metadata: { round, response, newStatus }, req });

  return ok(res, { status: newStatus, round, response });
}

// ─── Admin: Trigger RSVP Round ────────────────────────────────────────────────
export async function triggerRsvpRound(req, res) {
  const { eventId, round } = req.body;
  if (![1, 2].includes(round)) return badRequest(res, 'Round must be 1 or 2');

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) return notFound(res, 'Event not found');

  // Determine which registrations to send RSVP to
  let targetStatuses;
  let newStatus;
  if (round === 1) {
    targetStatuses = ['CONFIRMED'];
    newStatus = 'RSVP_PENDING';
  } else {
    // Round 2: include RSVP_CONFIRMED AND any late CONFIRMED joiners (who missed Round 1)
    targetStatuses = ['RSVP_CONFIRMED', 'CONFIRMED'];
    newStatus = 'FINAL_PENDING';
  }

  const registrations = await prisma.registration.findMany({
    where: { eventId, status: { in: targetStatuses } },
    include: {
      user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
      team: { select: { id: true, leaderId: true } },
    },
  });

  // Batch update status
  await prisma.registration.updateMany({
    where: { eventId, status: { in: targetStatuses } },
    data: { status: newStatus },
  });

  // Update event RSVP timestamp
  const eventUpdate = round === 1
    ? { rsvpRound1At: new Date() }
    : { rsvpRound2At: new Date() };
  await prisma.event.update({ where: { id: eventId }, data: eventUpdate });

  // Send RSVP emails — for team events, only email team leaders
  const { sendRsvpRequest } = await import('../services/email.js');
  const emailedUserIds = new Set();
  for (const reg of registrations) {
    // For team events: only email the team leader (they respond for the whole team)
    if (reg.team && reg.team.leaderId !== reg.user.id) continue;
    if (emailedUserIds.has(reg.user.id)) continue;
    emailedUserIds.add(reg.user.id);

    sendRsvpRequest(reg.user.email, {
      name: reg.user.profile?.fullName || 'Participant',
      eventName: event.name,
      round,
      deadline: round === 1 ? event.rsvpDeadline1 : event.rsvpDeadline2,
    }, reg.user.id).catch(() => {});
  }

  // Log
  await prisma.rsvpLog.createMany({
    data: registrations.map((r) => ({
      id: crypto.randomUUID(),
      registrationId: r.id,
      userId: r.userId,
      eventId,
      round,
      response: 'sent',
      previousStatus: targetStatuses.join(','),
      newStatus,
    })),
  });

  await redis.del(KEYS.eventsListCache());
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: `rsvp_round_${round}_triggered`, count: registrations.length }, req });

  notifyAdmin(
    `RSVP Round ${round} Triggered`,
    `${event.name}: ${registrations.length} participants notified`,
    'registration',
    { eventId, round, count: registrations.length }
  );

  return ok(res, { triggered: registrations.length, round, eventName: event.name });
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
  const finalPending = statusMap.FINAL_PENDING || 0;
  const finalConfirmed = statusMap.FINAL_CONFIRMED || 0;
  const finalDeclined = statusMap.FINAL_DECLINED || 0;
  const checkedIn = statusMap.CHECKED_IN || 0;
  const attended = statusMap.ATTENDED || 0;
  const noShow = statusMap.NO_SHOW || 0;

  const expectedAttendance = finalConfirmed + rsvpConfirmed + confirmed;

  return ok(res, {
    capacity: event.capacity,
    totalRegistered,
    confirmed,
    waitlisted,
    rsvpPending,
    rsvpConfirmed,
    rsvpDeclined,
    finalPending,
    finalConfirmed,
    finalDeclined,
    checkedIn,
    attended,
    noShow,
    expectedAttendance,
    rsvpRound1At: event.rsvpRound1At,
    rsvpRound2At: event.rsvpRound2At,
    rsvpDeadline1: event.rsvpDeadline1,
    rsvpDeadline2: event.rsvpDeadline2,
  });

  // Edge Case 15: Team RSVP Partial Attendance is inherently tracked
  // Each team member has their own registration status.
  // The metrics above already reflect individual member states.
  // Admin/OPS dashboards can filter by teamId to see per-team breakdown.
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

  // Calculate summary counts
  const statusCounts = {};
  for (const r of registrations) {
    statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
  }
  const promotedCount = registrations.filter(r => r.promotedFromWaitlistAt).length;

  // Summary section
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
    [`RSVP Declined (Round 1): ${statusCounts.RSVP_DECLINED || 0}`],
    [`Final Pending: ${statusCounts.FINAL_PENDING || 0}`],
    [`Final Confirmed: ${statusCounts.FINAL_CONFIRMED || 0}`],
    [`Final Declined (Round 2): ${statusCounts.FINAL_DECLINED || 0}`],
    [`Cancelled: ${statusCounts.CANCELLED || 0}`],
    [`No Show: ${statusCounts.NO_SHOW || 0}`],
    [`Auto-Promoted from Waitlist: ${promotedCount}`],
    [''],
    ['--- PARTICIPANT DETAILS ---'],
  ];

  // Build CSV
  const headers = [
    'HTP_ID', 'Name', 'Email', 'Phone', 'Type', 'College/Org', 'Department', 'Year',
    'Team', 'Status', 'Registered_At', 'RSVP1_Response', 'RSVP1_At', 'RSVP2_Response', 'RSVP2_At',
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
    r.rsvp1Response || '',
    r.rsvp1At?.toISOString() || '',
    r.rsvp2Response || '',
    r.rsvp2At?.toISOString() || '',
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

// ─── Promote participants from waitlist (exported for use by other controllers) ──
export async function promoteFromWaitlist(eventId, capacity, count) {
  if (!capacity) {
    const event = await prisma.event.findUnique({ where: { id: eventId }, select: { capacity: true } });
    capacity = event?.capacity || 0;
  }

  // Count current confirmed (non-declined, non-cancelled)
  const activeStatuses = ['CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED', 'FINAL_PENDING', 'FINAL_CONFIRMED', 'CHECKED_IN', 'ATTENDED'];
  const activeCount = await prisma.registration.count({
    where: { eventId, status: { in: activeStatuses } },
  });

  const slotsAvailable = count || Math.max(0, capacity - activeCount);
  if (slotsAvailable <= 0) return 0;

  // Get waitlisted registrations ordered by position (or registeredAt)
  const waitlisted = await prisma.registration.findMany({
    where: { eventId, status: 'WAITLISTED' },
    orderBy: [{ waitlistPosition: 'asc' }, { registeredAt: 'asc' }],
    take: slotsAvailable,
    include: { user: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } } },
  });

  if (waitlisted.length === 0) return 0;

  // Get event details for the email
  const eventDetails = await prisma.event.findUnique({ where: { id: eventId }, select: { name: true, day: true, date: true, venue: true, format: true } });

  const now = new Date();
  for (const reg of waitlisted) {
    await prisma.registration.update({
      where: { id: reg.id },
      data: { status: 'CONFIRMED', promotedFromWaitlistAt: now, confirmedAt: now },
    });

    await prisma.rsvpLog.create({
      data: {
        registrationId: reg.id,
        userId: reg.userId,
        eventId,
        round: 0,
        response: 'promoted',
        previousStatus: 'WAITLISTED',
        newStatus: 'CONFIRMED',
      },
    });

    // Send regular confirmation email (participant doesn't need to know it was from waitlist)
    const { sendRegistrationConfirmed } = await import('../services/email.js');
    sendRegistrationConfirmed(reg.user.email, {
      name: reg.user.profile?.fullName || 'Participant',
      htpId: reg.user.htpId,
      eventName: eventDetails?.name || 'Event',
      eventDay: eventDetails?.day || '',
      eventDate: eventDetails?.date ? new Date(eventDetails.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
      eventVenue: eventDetails?.venue || '',
      format: eventDetails?.format || '',
      frontendUrl: process.env.FRONTEND_URL,
    }, reg.userId).catch(() => {});
  }

  logger.info('Waitlist promotion', { eventId, promoted: waitlisted.length });
  return waitlisted.length;
}

// ─── Admin: Send RSVP reminders to non-responsive participants ────────────────
export async function sendReminders(req, res) {
  const { eventId, round } = req.body;
  if (![1, 2].includes(round)) return badRequest(res, 'Round must be 1 or 2');

  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, name: true, rsvpDeadline1: true, rsvpDeadline2: true } });
  if (!event) return notFound(res, 'Event not found');

  const targetStatus = round === 1 ? 'RSVP_PENDING' : 'FINAL_PENDING';
  const pending = await prisma.registration.findMany({
    where: { eventId, status: targetStatus },
    include: { user: { select: { id: true, email: true, profile: { select: { fullName: true } } } }, team: { select: { leaderId: true } } },
  });

  // For team events, only remind leaders
  const { sendRsvpRequest } = await import('../services/email.js');
  const reminded = new Set();
  for (const reg of pending) {
    if (reg.team && reg.team.leaderId !== reg.userId) continue;
    if (reminded.has(reg.userId)) continue;
    reminded.add(reg.userId);

    sendRsvpRequest(reg.user.email, {
      name: reg.user.profile?.fullName || 'Participant',
      eventName: event.name,
      round,
      deadline: round === 1 ? event.rsvpDeadline1 : event.rsvpDeadline2,
    }, reg.user.id).catch(() => {});
  }

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: `rsvp_reminder_round_${round}`, reminded: reminded.size }, req });

  return ok(res, { reminded: reminded.size, round });
}

// ─── Admin: Extend RSVP deadline ─────────────────────────────────────────────
export async function extendDeadline(req, res) {
  const { eventId, round, newDeadline } = req.body;
  if (![1, 2].includes(round)) return badRequest(res, 'Round must be 1 or 2');

  const field = round === 1 ? 'rsvpDeadline1' : 'rsvpDeadline2';
  await prisma.event.update({ where: { id: eventId }, data: { [field]: new Date(newDeadline) } });

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: 'extend_deadline', round, newDeadline }, req });

  return ok(res, { round, newDeadline });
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

// ─── Admin: Close waitlist — reject remaining waitlisted participants ─────────
export async function closeWaitlist(req, res) {
  const { eventId } = req.body;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, name: true, day: true, date: true, venue: true } });
  if (!event) return notFound(res, 'Event not found');

  const waitlisted = await prisma.registration.findMany({
    where: { eventId, status: 'WAITLISTED' },
    include: { user: { select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } } } },
  });

  if (waitlisted.length === 0) return ok(res, { rejected: 0 });

  // Bulk reject
  await prisma.registration.updateMany({
    where: { eventId, status: 'WAITLISTED' },
    data: { status: 'REJECTED' },
  });

  // Send polite "spots filled" email to each
  const { sendEmail } = await import('../services/email.js');
  const { baseTemplate, card, row, badge } = await import('../services/email.js');
  
  for (const reg of waitlisted) {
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
  }

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: 'close_waitlist', rejected: waitlisted.length }, req });

  return ok(res, { rejected: waitlisted.length, eventName: event.name });
}
