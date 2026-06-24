import { prisma } from '../config/db.js';
import { ok, created, notFound, badRequest, forbidden, conflict } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { logger } from '../utils/logger.js';
import { notifyParticipant, notifyAdmin } from '../services/notifications.js';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';

const CONSENT_DIR = join(process.cwd(), 'uploads', 'consent');
const TEMPLATE_DIR = join(process.cwd(), 'uploads', 'consent-templates');
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB

// ─── Get consent status for a team ───────────────────────────────────────────
export async function getConsentStatus(req, res) {
  const { teamId, eventId } = req.params;

  const consent = await prisma.hackathonConsent.findUnique({
    where: { teamId_eventId: { teamId, eventId } },
  });

  return ok(res, { consent: consent || { status: 'AWAITING_CONSENT' } });
}

// ─── Upload consent form (team leader only) ──────────────────────────────────
export async function uploadConsent(req, res) {
  const { teamId, eventId } = req.body;

  // Verify team leader
  const team = await prisma.team.findUnique({ where: { id: teamId } });
  if (!team) return notFound(res, 'Team not found');
  if (team.leaderId !== req.user.id) return forbidden(res, 'Only team leader can upload consent');

  // Verify event requires consent
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { consentRequired: true, name: true } });
  if (!event?.consentRequired) return badRequest(res, 'This event does not require consent');

  // Check file
  if (!req.file) return badRequest(res, 'PDF file required');
  if (req.file.size > MAX_FILE_SIZE) return badRequest(res, 'File too large (max 20MB)');
  if (req.file.mimetype !== 'application/pdf') return badRequest(res, 'Only PDF files allowed');

  // Save file with descriptive name: TeamName-LeaderHTPID-consent-timestamp.pdf
  await mkdir(CONSENT_DIR, { recursive: true });
  const timestamp = new Date().toISOString().slice(0, 10);
  const safeTeamName = team.name.replace(/[^a-zA-Z0-9]/g, '-').slice(0, 30);
  const leaderHtpId = req.user.htpId || 'unknown';
  const fileName = `${safeTeamName}-${leaderHtpId}-consent-${timestamp}.pdf`;
  const filePath = join(CONSENT_DIR, fileName);
  await writeFile(filePath, req.file.buffer);

  // Upsert consent record
  const consent = await prisma.hackathonConsent.upsert({
    where: { teamId_eventId: { teamId, eventId } },
    create: {
      teamId,
      eventId,
      status: 'CONSENT_SUBMITTED',
      fileUrl: `/uploads/consent/${fileName}`,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      uploadedById: req.user.id,
      uploadedAt: new Date(),
    },
    update: {
      status: 'CONSENT_SUBMITTED',
      fileUrl: `/uploads/consent/${fileName}`,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      uploadedById: req.user.id,
      uploadedAt: new Date(),
      resubmissionCount: { increment: 1 },
      rejectionReason: null,
    },
  });

  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'hackathon_consent', resourceId: consent.id, metadata: { teamId, eventId, fileName }, req });

  notifyAdmin('Consent Submitted', `Team ${team.name} submitted consent form for review`, 'registration', { teamId, eventId, consentId: consent.id });

  return ok(res, { consent });
}

// ─── Admin: List all consent submissions ─────────────────────────────────────
export async function listConsents(req, res) {
  const { eventId, status } = req.query;
  const where = {};
  if (eventId) where.eventId = eventId;
  if (status) where.status = status;

  const consents = await prisma.hackathonConsent.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
  });

  // Enrich with team data + registration statuses
  const teamIds = consents.map(c => c.teamId);
  const teams = await prisma.team.findMany({
    where: { id: { in: teamIds } },
    include: { members: { include: { user: { select: { id: true, htpId: true, email: true, profile: { select: { fullName: true, phone: true, collegeName: true } } } } } } },
  });
  const teamMap = Object.fromEntries(teams.map(t => [t.id, t]));

  // Fetch registration statuses for all team members
  const allMemberIds = teams.flatMap(t => t.members.map(m => m.user.id));
  const eventIds = [...new Set(consents.map(c => c.eventId))];
  const registrations = await prisma.registration.findMany({
    where: { userId: { in: allMemberIds }, eventId: { in: eventIds } },
    select: { userId: true, eventId: true, status: true },
  });
  const regMap = {};
  for (const r of registrations) {
    regMap[`${r.userId}-${r.eventId}`] = r.status;
  }

  const enriched = consents.map(c => ({
    ...c,
    team: teamMap[c.teamId] ? {
      name: teamMap[c.teamId].name,
      leaderId: teamMap[c.teamId].leaderId,
      members: teamMap[c.teamId].members.map(m => ({
        userId: m.user.id,
        htpId: m.user.htpId,
        name: m.user.profile?.fullName,
        phone: m.user.profile?.phone,
        college: m.user.profile?.collegeName,
        registrationStatus: regMap[`${m.user.id}-${c.eventId}`] || null,
      })),
    } : null,
  }));

  return ok(res, { consents: enriched });
}

// ─── Admin: Review consent (approve/reject) ──────────────────────────────────
export async function reviewConsent(req, res) {
  const { id } = req.params;
  const { action, notes, rejectionReason } = req.body; // action: "approve" | "reject"

  const consent = await prisma.hackathonConsent.findUnique({ where: { id } });
  if (!consent) return notFound(res, 'Consent not found');

  if (action === 'approve') {
    await prisma.hackathonConsent.update({
      where: { id },
      data: { status: 'CONSENT_APPROVED', reviewedById: req.user.id, reviewedAt: new Date(), reviewNotes: notes || null },
    });

    // Notify team leader
    const team = await prisma.team.findUnique({ where: { id: consent.teamId } });
    if (team) {
      notifyParticipant(team.leaderId, 'Consent Approved', 'Your team consent form has been approved. Your team is now eligible for the hackathon.', 'registration', { teamId: consent.teamId });
    }

    await audit({ actorId: req.user.id, action: 'APPROVE', resource: 'hackathon_consent', resourceId: id, metadata: { action: 'approve' }, req });
  } else if (action === 'reject') {
    await prisma.hackathonConsent.update({
      where: { id },
      data: { status: 'CONSENT_REJECTED', reviewedById: req.user.id, reviewedAt: new Date(), reviewNotes: notes || null, rejectionReason: rejectionReason || 'Submission does not meet requirements' },
    });

    // Notify team leader
    const team = await prisma.team.findUnique({ where: { id: consent.teamId } });
    if (team) {
      notifyParticipant(team.leaderId, 'Consent Rejected', `Your consent form was rejected: ${rejectionReason || 'Does not meet requirements'}. Please resubmit.`, 'registration', { teamId: consent.teamId, reason: rejectionReason });
    }

    await audit({ actorId: req.user.id, action: 'REJECT', resource: 'hackathon_consent', resourceId: id, metadata: { action: 'reject', reason: rejectionReason }, req });
  } else {
    return badRequest(res, 'Action must be "approve" or "reject"');
  }

  return ok(res, { status: action === 'approve' ? 'CONSENT_APPROVED' : 'CONSENT_REJECTED' });
}

// ─── Hackathon eligibility dashboard ─────────────────────────────────────────
export async function eligibilityDashboard(req, res) {
  const { eventId } = req.params;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, name: true, capacity: true } });
  if (!event) return notFound(res, 'Event not found');

  // Get all teams for this event
  const teams = await prisma.team.findMany({
    where: { eventId },
    include: { members: true },
  });

  // Get registration statuses
  const registrations = await prisma.registration.findMany({
    where: { eventId, teamId: { not: null } },
    select: { teamId: true, status: true },
  });

  // Get consent statuses
  const consents = await prisma.hackathonConsent.findMany({
    where: { eventId },
  });
  const consentMap = Object.fromEntries(consents.map(c => [c.teamId, c]));

  // Group registrations by team
  const teamRegMap = {};
  for (const r of registrations) {
    if (!teamRegMap[r.teamId]) teamRegMap[r.teamId] = [];
    teamRegMap[r.teamId].push(r.status);
  }

  // Calculate metrics
  let confirmedTeams = 0;
  let rsvpConfirmed = 0;
  let consentApproved = 0;
  let eligibleTeams = 0;
  let pendingReview = 0;
  let waitlistedTeams = 0;

  for (const team of teams) {
    const statuses = teamRegMap[team.id] || [];
    const consent = consentMap[team.id];
    const isRegistered = statuses.some(s => ['REGISTERED', 'CONFIRMED', 'RSVP_CONFIRMED'].includes(s));
    const isConfirmed = statuses.some(s => ['CONFIRMED', 'RSVP_CONFIRMED'].includes(s));
    const isWaitlisted = statuses.every(s => s === 'WAITLISTED') && statuses.length > 0;
    const isRsvpConfirmed = statuses.some(s => ['RSVP_CONFIRMED'].includes(s));
    const isConsentApproved = consent?.status === 'CONSENT_APPROVED';
    const isConsentPending = consent?.status === 'CONSENT_SUBMITTED' || consent?.status === 'CONSENT_UNDER_REVIEW';

    if (isRegistered) confirmedTeams++; // "confirmed" here means actively registered (any non-cancelled status)
    if (isWaitlisted) waitlistedTeams++;
    if (isRsvpConfirmed) rsvpConfirmed++;
    if (isConsentApproved) consentApproved++;
    if (isConsentPending) pendingReview++;
    if (isConfirmed && isConsentApproved) eligibleTeams++;
  }

  return ok(res, {
    eventName: event.name,
    capacity: event.capacity,
    totalTeams: teams.length,
    confirmedTeams, // teams with active registrations
    rsvpConfirmed,
    consentApproved,
    eligibleTeams,
    pendingReview,
    waitlistedTeams,
  });
}

// ─── Check hackathon eligibility for QR scan ─────────────────────────────────
export async function checkEligibility(teamId, eventId) {
  const consent = await prisma.hackathonConsent.findUnique({
    where: { teamId_eventId: { teamId, eventId } },
  });

  if (!consent || consent.status !== 'CONSENT_APPROVED') {
    return { eligible: false, reason: consent?.status === 'CONSENT_REJECTED' ? 'Consent form rejected' : 'Consent form not approved' };
  }

  return { eligible: true };
}

// ─── Admin: Upload consent template ──────────────────────────────────────────
export async function uploadTemplate(req, res) {
  const { eventId } = req.body;
  if (!req.file) return badRequest(res, 'PDF file required');
  if (req.file.mimetype !== 'application/pdf') return badRequest(res, 'Only PDF files allowed');

  await mkdir(TEMPLATE_DIR, { recursive: true });
  const fileName = `consent-template-${eventId.slice(0, 8)}.pdf`;
  const filePath = join(TEMPLATE_DIR, fileName);
  await writeFile(filePath, req.file.buffer);

  const templateUrl = `/uploads/consent-templates/${fileName}`;
  await prisma.event.update({ where: { id: eventId }, data: { consentTemplateUrl: templateUrl, consentRequired: true } });

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: eventId, metadata: { action: 'upload_consent_template', fileName }, req });

  return ok(res, { templateUrl });
}

// ─── Public: Download consent template ───────────────────────────────────────
export async function downloadTemplate(req, res) {
  const { eventId } = req.params;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { consentTemplateUrl: true, name: true } });
  if (!event?.consentTemplateUrl) return notFound(res, 'Consent template not available yet');

  const filePath = join(process.cwd(), event.consentTemplateUrl);

  try {
    const { statSync } = await import('fs');
    statSync(filePath);
  } catch {
    return notFound(res, 'Consent template not available yet');
  }

  res.download(filePath, `Parental Consent Form.docx`);
}

// ─── Serve uploaded consent files (admin only) ───────────────────────────────
export async function downloadConsent(req, res) {
  const { id } = req.params;
  const consent = await prisma.hackathonConsent.findUnique({ where: { id } });
  if (!consent?.fileUrl) return notFound(res, 'File not found');

  const filePath = join(process.cwd(), consent.fileUrl);

  try {
    const { statSync } = await import('fs');
    statSync(filePath);
  } catch {
    return notFound(res, 'File not found');
  }

  const fileName = consent.fileName || 'consent.pdf';

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);

  const { createReadStream } = await import('fs');
  createReadStream(filePath).pipe(res);
}
