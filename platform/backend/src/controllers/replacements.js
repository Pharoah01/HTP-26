import { prisma } from '../config/db.js';
import { ok, created, notFound, conflict, forbidden } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { generateTempHtpId } from '../utils/htpId.js';
import { sendReplacementApproved } from '../services/email.js';

export async function request(req, res) {
  const { eventId, originalUserId, replacementEmail, reason } = req.body;

  // Only ADMIN or OWASPHTP26 (MODS) can request replacements
  if (req.user.role !== 'ADMIN' && req.user.role !== 'OWASPHTP26') {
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
      originalUser: { select: { htpId: true, profile: { select: { fullName: true } } } },
      replacementUser: { select: { htpId: true, profile: { select: { fullName: true } } } },
    },
    orderBy: { requestedAt: 'desc' },
  });
  return ok(res, { replacements });
}

export async function approve(req, res) {
  const replacement = await prisma.replacement.findUnique({ where: { id: req.params.id } });
  if (!replacement) return notFound(res, 'Replacement not found');
  if (replacement.status !== 'REQUESTED') return conflict(res, 'CONFLICT', 'Not in requested state');

  let replacementUserId = null;
  let tempHtpId = null;
  let isTempId = false;

  if (req.body.replacementEmail) {
    const user = await prisma.user.findUnique({ where: { email: req.body.replacementEmail } });
    if (user) {
      replacementUserId = user.id;
    } else {
      // Walk-in: generate secure randomized temp HTP-ID
      isTempId = true;
      tempHtpId = await generateTempHtpId();
    }
  } else {
    isTempId = true;
    tempHtpId = await generateTempHtpId();
  }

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

  await audit({ actorId: req.user.id, action: 'REPLACEMENT_APPROVE', resource: 'replacement', resourceId: replacement.id, req });

  // Audit log temp HTP-ID creation separately for traceability
  if (isTempId && tempHtpId) {
    await audit({
      actorId: req.user.id,
      action: 'CREATE',
      resource: 'temp_htp_id',
      resourceId: replacement.id,
      metadata: { tempHtpId, replacementId: replacement.id, eventId: replacement.eventId, note: 'randomized_temp_id_assigned' },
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
