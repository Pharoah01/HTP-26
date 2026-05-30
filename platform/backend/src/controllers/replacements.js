import { prisma } from '../config/db.js';
import { ok, created, notFound, conflict, forbidden } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { generateTempHtpId, generateHtpId } from '../utils/htpId.js';
import { sendReplacementApproved } from '../services/email.js';
import { notifyAdmin, notifyOps } from '../services/notifications.js';

export async function request(req, res) {
  const { eventId, originalUserId, replacementEmail, reason } = req.body;

  // Only SUPER_ADMIN, ADMIN, or OWASPHTP26 (MODS) can request replacements
  if (!['SUPER_ADMIN', 'ADMIN', 'OWASPHTP26'].includes(req.user.role)) {
    return forbidden(res, 'Only MODS or ADMIN can request replacements');
  }

  const existing = await prisma.replacement.findFirst({
    where: { eventId, originalUserId, status: { in: ['REQUESTED', 'APPROVED'] } },
  });
  if (existing) return conflict(res, 'CONFLICT', 'Replacement already requested');

  const replacement = await prisma.replacement.create({
    data: { eventId, originalUserId, reason: reason || null },
  });

  await audit({ actorId: req.user.id, action: 'REPLACEMENT_REQUEST', resource: 'replacement', resourceId: replacement.id, metadata: { originalUserId, eventId }, req });

  // Notify admin about new replacement request
  const originalUser = await prisma.user.findUnique({ where: { id: originalUserId }, select: { htpId: true, profile: { select: { fullName: true } } } });
  notifyAdmin(
    'Replacement Requested',
    `${originalUser?.profile?.fullName || originalUser?.htpId || 'Participant'} — replacement requested`,
    'replacement',
    { replacementId: replacement.id, eventId, originalUserId }
  );

  return created(res, { replacement });
}

export async function listAll(req, res) {
  const { status, eventId } = req.query;
  const where = {};
  if (status) where.status = status;
  if (eventId) where.eventId = eventId;

  const replacements = await prisma.replacement.findMany({
    where,
    include: {
      originalUser: { select: { htpId: true, email: true, profile: { select: { fullName: true, collegeName: true, phone: true } } } },
      replacementUser: { select: { htpId: true, email: true, profile: { select: { fullName: true, collegeName: true, phone: true } } } },
    },
    orderBy: { requestedAt: 'desc' },
  });

  // Enrich with event name
  const eventIds = [...new Set(replacements.map((r) => r.eventId))];
  const events = await prisma.event.findMany({ where: { id: { in: eventIds } }, select: { id: true, name: true, day: true } });
  const eventMap = Object.fromEntries(events.map((e) => [e.id, e]));

  const enriched = replacements.map((r) => ({
    ...r,
    event: eventMap[r.eventId] || null,
  }));

  return ok(res, { replacements: enriched });
}

export async function approve(req, res) {
  const replacement = await prisma.replacement.findUnique({ where: { id: req.params.id } });
  if (!replacement) return notFound(res, 'Replacement not found');
  if (replacement.status !== 'REQUESTED') return conflict(res, 'CONFLICT', 'Not in requested state');

  let replacementUserId = null;
  let tempHtpId = null;
  let isTempId = false;

  if (req.body.replacementEmail) {
    // Check if user already exists on platform
    let user = await prisma.user.findUnique({ where: { email: req.body.replacementEmail } });

    if (user) {
      // Existing user — link them directly
      replacementUserId = user.id;
    } else {
      // New walk-in: create user with a proper HTP-ID, track temp ID in Replacement table
      isTempId = true;
      tempHtpId = await generateTempHtpId();
      const permanentId = await generateHtpId();

      // Create the user account with a valid permanent HTP-ID
      user = await prisma.user.create({
        data: {
          email: req.body.replacementEmail,
          htpId: permanentId,
          role: 'PARTICIPANT',
          emailVerified: false,
          profileComplete: false,
        },
      });
      replacementUserId = user.id;

      // Create basic profile from replacement request metadata
      const reason = replacement.reason || '';
      const namePart = reason.match(/Replacement person:\s*([^|]+)/)?.[1]?.trim();
      const phonePart = reason.match(/Phone:\s*([^|]+)/)?.[1]?.trim();
      const collegePart = reason.match(/College:\s*([^|]+)/)?.[1]?.trim();

      if (namePart) {
        try {
          await prisma.profile.create({
            data: {
              userId: user.id,
              fullName: namePart,
              phone: phonePart || null,
              collegeName: collegePart || null,
              userType: 'STUDENT',
            },
          });
          await prisma.user.update({ where: { id: user.id }, data: { profileComplete: true } });
        } catch (profileErr) {
          // Phone might be duplicate — create profile without phone
          if (profileErr.code === 'P2002') {
            await prisma.profile.create({
              data: { userId: user.id, fullName: namePart, collegeName: collegePart || null, userType: 'STUDENT' },
            }).catch(() => {});
            await prisma.user.update({ where: { id: user.id }, data: { profileComplete: true } }).catch(() => {});
          }
        }
      }

      // Email the replacement participant — login via Google OAuth
      try {
        const { sendReplacementApproved } = await import('../services/email.js');
        const event = await prisma.event.findUnique({ where: { id: replacement.eventId }, select: { name: true, day: true } });
        sendReplacementApproved(req.body.replacementEmail, {
          name: 'Replacement Participant',
          htpId: tempHtpId,
          eventName: event?.name || 'Event',
          eventDay: event?.day || '',
          tempHtpId,
        }, user.id);
      } catch { /* email failure must not block approval */ }
    }
  } else {
    // No email provided — generate temp ID without creating account
    isTempId = true;
    tempHtpId = await generateTempHtpId();
  }

  // Update replacement record
  const updated = await prisma.replacement.update({
    where: { id: req.params.id },
    data: {
      status: 'APPROVED',
      replacementUserId,
      isTempId,
      tempHtpId,
      approvedAt: new Date(),
      approvedById: req.user.id,
    },
  });

  // If replacement user exists, swap them into the team (remove original, add replacement)
  if (replacementUserId) {
    const originalReg = await prisma.registration.findFirst({
      where: { userId: replacement.originalUserId, eventId: replacement.eventId },
      select: { id: true, teamId: true },
    });
    if (originalReg?.teamId) {
      // Remove original member from team
      await prisma.teamMember.deleteMany({
        where: { teamId: originalReg.teamId, userId: replacement.originalUserId },
      }).catch(() => {});

      // Cancel original member's registration
      await prisma.registration.update({
        where: { id: originalReg.id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      }).catch(() => {});

      // Add replacement user to the team in their place
      await prisma.teamMember.upsert({
        where: { teamId_userId: { teamId: originalReg.teamId, userId: replacementUserId } },
        create: { teamId: originalReg.teamId, userId: replacementUserId },
        update: {},
      }).catch(() => {});

      // Create a CONFIRMED registration for the replacement user
      await prisma.registration.upsert({
        where: { userId_eventId: { userId: replacementUserId, eventId: replacement.eventId } },
        create: { userId: replacementUserId, eventId: replacement.eventId, teamId: originalReg.teamId, status: 'CONFIRMED', confirmedAt: new Date() },
        update: { status: 'CONFIRMED', teamId: originalReg.teamId, confirmedAt: new Date() },
      }).catch(() => {});
    }
  }

  await audit({ actorId: req.user.id, action: 'REPLACEMENT_APPROVE', resource: 'replacement', resourceId: replacement.id, metadata: { replacementUserId, tempHtpId, isTempId }, req });

  if (isTempId && tempHtpId) {
    await audit({
      actorId: req.user.id,
      action: 'CREATE',
      resource: 'temp_htp_id',
      resourceId: replacement.id,
      metadata: { tempHtpId, replacementId: replacement.id, eventId: replacement.eventId },
      req,
    });
  }

  // Notify replacement user if known
  try {
    if (replacementUserId) {
      const repUser = await prisma.user.findUnique({
        where: { id: replacementUserId },
        select: { email: true, htpId: true, profile: { select: { fullName: true } } },
      });
      const event = await prisma.event.findUnique({ where: { id: replacement.eventId }, select: { name: true, day: true } });
      sendReplacementApproved(repUser.email, {
        name: repUser.profile?.fullName || repUser.email,
        htpId: repUser.htpId,
        eventName: event.name,
        eventDay: event.day,
        tempHtpId: null,
      }, replacementUserId);
    } else if (tempHtpId) {
      // Walk-in — no email to send (no account yet)
    }
  } catch { /* ignore */ }

  notifyOps('Replacement Approved', `Replacement approved — ${tempHtpId || 'existing user'}`, 'replacement', { replacementId: replacement.id, eventId: replacement.eventId });

  return ok(res, { replacement: updated });
}

export async function reject(req, res) {
  const replacement = await prisma.replacement.findUnique({ where: { id: req.params.id } });
  if (!replacement) return notFound(res, 'Replacement not found');

  await prisma.replacement.update({
    where: { id: req.params.id },
    data: { status: 'REJECTED', notes: req.body.reason || null },
  });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'replacement', resourceId: replacement.id, metadata: { status: 'REJECTED' }, req });
  return ok(res, {}, 'Replacement rejected');
}

export async function checkin(req, res) {
  const replacement = await prisma.replacement.findUnique({ where: { id: req.params.id } });
  if (!replacement) return notFound(res, 'Replacement not found');
  if (replacement.status !== 'APPROVED') return conflict(res, 'CONFLICT', 'Replacement not approved');

  // Mark original participant as REPLACED in attendance
  const originalReg = await prisma.registration.findFirst({
    where: { userId: replacement.originalUserId, eventId: replacement.eventId },
  });

  if (originalReg) {
    const attendance = await prisma.attendance.upsert({
      where: { registrationId: originalReg.id },
      create: {
        userId: replacement.originalUserId,
        eventId: replacement.eventId,
        registrationId: originalReg.id,
        status: 'REPLACED',
        markedAt: new Date(),
        markedById: req.user.id,
      },
      update: { status: 'REPLACED', markedAt: new Date(), markedById: req.user.id },
    });

    await prisma.replacement.update({
      where: { id: replacement.id },
      data: { status: 'COMPLETED', completedAt: new Date(), attendanceId: attendance.id },
    });
  }

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'replacement', resourceId: replacement.id, metadata: { status: 'COMPLETED' }, req });
  return ok(res, { tempHtpId: replacement.tempHtpId }, 'Replacement checked in');
}
