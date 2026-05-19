import { prisma } from '../config/db.js';
import { ok, created, notFound, conflict, forbidden } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { validateTeamName, normalizeTeamName } from '../utils/teamName.js';
import {
  sendTeamCreated,
  sendTeamInvite,
  sendTeamMemberJoined,
} from '../services/email.js';
import { notifyParticipant } from '../services/notifications.js';

export async function create(req, res) {
  const { name, eventId } = req.body;

  // Team name validation
  const nameCheck = validateTeamName(name);
  if (!nameCheck.valid) return conflict(res, 'INVALID_TEAM_NAME', nameCheck.reason);

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event || event.format !== 'TEAM') return conflict(res, 'CONFLICT', 'Event does not support teams');

  // Case-insensitive duplicate check via normalized name
  const normalized = normalizeTeamName(name);
  const allTeams = await prisma.team.findMany({ where: { eventId }, select: { name: true } });
  const duplicate = allTeams.some((t) => normalizeTeamName(t.name) === normalized);
  if (duplicate) return conflict(res, 'CONFLICT', 'Team name already taken for this event');

  const inTeam = await prisma.teamMember.findFirst({
    where: { userId: req.user.id, team: { eventId } },
  });
  if (inTeam) return conflict(res, 'CONFLICT', 'Already in a team for this event');

  const team = await prisma.$transaction(async (tx) => {
    const t = await tx.team.create({ data: { name: name.trim(), eventId, leaderId: req.user.id } });
    await tx.teamMember.create({ data: { teamId: t.id, userId: req.user.id } });
    return t;
  });

  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'team', resourceId: team.id, req });

  // Send team created email
  try {
    const [user, eventFull] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.user.id }, select: { email: true, profile: { select: { fullName: true } } } }),
      prisma.event.findUnique({ where: { id: eventId }, select: { name: true } }),
    ]);
    sendTeamCreated(user.email, {
      leaderName: user.profile?.fullName || user.email,
      teamName: team.name,
      eventName: eventFull.name,
      inviteCode: team.inviteCode,
      frontendUrl: process.env.FRONTEND_URL,
    }, req.user.id);
  } catch { /* ignore */ }

  return created(res, { team });
}

export async function myInvites(req, res) {
  const invites = await prisma.teamInvite.findMany({
    where: { receiverId: req.user.id, status: 'PENDING', expiresAt: { gt: new Date() } },
    include: {
      team: { select: { name: true, event: { select: { name: true } } } },
      sender: { select: { htpId: true, profile: { select: { fullName: true } } } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return ok(res, { invites });
}

export async function myTeam(req, res) {
  // Return ALL teams the user is a member of (one per event)
  const memberships = await prisma.teamMember.findMany({
    where: { userId: req.user.id },
    include: {
      team: {
        include: {
          members: { include: { user: { select: { id: true, htpId: true, email: true, profile: { select: { fullName: true } } } } } },
          event: { select: { id: true, name: true, day: true, teamMaxSize: true } },
        },
      },
    },
    orderBy: { joinedAt: 'desc' },
  });
  const teams = memberships.map((m) => m.team);
  // Keep backward-compat: also return single `team` (first/most recent)
  return ok(res, { team: teams[0] || null, teams });
}

export async function join(req, res) {
  const team = await prisma.team.findUnique({
    where: { inviteCode: req.body.inviteCode },
    include: { event: true, members: true },
  });
  if (!team) return notFound(res, 'Invalid invite code');
  if (team.isLocked) return conflict(res, 'CONFLICT', 'Team is locked');

  const maxSize = team.event.teamMaxSize || 4;
  if (team.members.length >= maxSize) return conflict(res, 'CONFLICT', 'Team is full');

  const inTeam = await prisma.teamMember.findFirst({
    where: { userId: req.user.id, team: { eventId: team.eventId } },
  });
  if (inTeam) return conflict(res, 'CONFLICT', 'Already in a team for this event');

  await prisma.teamMember.create({ data: { teamId: team.id, userId: req.user.id } });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'team', resourceId: team.id, metadata: { action: 'join' }, req });

  // Lock invite code if team is now full
  const newSize = team.members.length + 1;
  if (newSize >= (team.event.teamMaxSize || 4)) {
    prisma.team.update({ where: { id: team.id }, data: { isLocked: true } }).catch(() => {});
    prisma.teamInvite.updateMany({ where: { teamId: team.id, status: 'PENDING' }, data: { status: 'EXPIRED' } }).catch(() => {});
  }

  return ok(res, {}, 'Joined team');
}

export async function invite(req, res) {
  const team = await prisma.team.findFirst({
    where: { id: req.params.id, leaderId: req.user.id },
    include: { event: true, members: true },
  });
  if (!team) return forbidden(res, 'Only team leader can invite');

  const maxSize = team.event.teamMaxSize || 4;
  if (team.members.length >= maxSize) return conflict(res, 'CONFLICT', 'Team is full');

  // Look up by HTP-ID
  const receiver = await prisma.user.findUnique({ where: { htpId: req.body.receiverHtpId } });
  if (!receiver) return notFound(res, 'User not found with that HTP-ID');
  if (receiver.id === req.user.id) return conflict(res, 'CONFLICT', 'Cannot invite yourself');

  // Check receiver is not already in a team for this event
  const alreadyInTeam = await prisma.teamMember.findFirst({
    where: { userId: receiver.id, team: { eventId: team.eventId } },
  });
  if (alreadyInTeam) return conflict(res, 'CONFLICT', 'This participant is already in a team for this event');

  const existing = await prisma.teamInvite.findUnique({
    where: { teamId_receiverId: { teamId: team.id, receiverId: receiver.id } },
  });
  if (existing?.status === 'PENDING') return conflict(res, 'CONFLICT', 'Invite already sent and pending');

  const inv = await prisma.teamInvite.upsert({
    where: { teamId_receiverId: { teamId: team.id, receiverId: receiver.id } },
    create: {
      teamId: team.id, senderId: req.user.id, receiverId: receiver.id,
      expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
    },
    update: {
      senderId: req.user.id,
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      respondedAt: null,
    },
  });

  // Send invite email
  try {
    const sender = await prisma.user.findUnique({ where: { id: req.user.id }, select: { profile: { select: { fullName: true } } } });
    sendTeamInvite(receiver.email, {
      receiverName: receiver.profile?.fullName || receiver.htpId,
      senderName: sender.profile?.fullName || 'Team Leader',
      teamName: team.name,
      eventName: team.event.name,
      inviteCode: team.inviteCode,
      frontendUrl: process.env.FRONTEND_URL,
      expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }),
    }, receiver.id);
  } catch { /* ignore */ }

  // Notify the invited participant
  notifyParticipant(receiver.id, 'Team Invite Received', `You have been invited to join "${team.name}" for ${team.event.name}`, 'team', { teamId: team.id, inviteId: inv.id });

  return created(res, { invite: inv });
}

export async function respondInvite(req, res) {
  const invite = await prisma.teamInvite.findFirst({
    where: { id: req.params.id, receiverId: req.user.id, status: 'PENDING' },
    include: { team: { include: { event: true, members: true } } },
  });
  if (!invite) return notFound(res, 'Invite not found or expired');
  if (invite.expiresAt < new Date()) {
    await prisma.teamInvite.update({ where: { id: invite.id }, data: { status: 'EXPIRED' } });
    return conflict(res, 'CONFLICT', 'Invite expired');
  }

  if (!req.body.accept) {
    await prisma.teamInvite.update({ where: { id: invite.id }, data: { status: 'REJECTED', respondedAt: new Date() } });
    return ok(res, {}, 'Invite rejected');
  }

  const maxSize = invite.team.event.teamMaxSize || 4;
  if (invite.team.members.length >= maxSize) return conflict(res, 'CONFLICT', 'Team is full');

  await prisma.$transaction([
    prisma.teamInvite.update({ where: { id: invite.id }, data: { status: 'ACCEPTED', respondedAt: new Date() } }),
    prisma.teamMember.create({ data: { teamId: invite.teamId, userId: req.user.id } }),
  ]);
  return ok(res, {}, 'Joined team');
}

export async function leaveTeam(req, res) {
  const team = await prisma.team.findUnique({ where: { id: req.params.id }, include: { members: true } });
  if (!team) return notFound(res, 'Team not found');
  if (team.leaderId === req.user.id) return conflict(res, 'CONFLICT', 'Leader cannot leave — dissolve the team instead');

  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId: team.id, userId: req.user.id } },
  });
  if (!membership) return notFound(res, 'You are not a member of this team');

  await prisma.teamMember.delete({ where: { teamId_userId: { teamId: team.id, userId: req.user.id } } });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'team', resourceId: team.id, metadata: { action: 'leave' }, req });
  return ok(res, {}, 'Left team');
}

export async function removeMember(req, res) {
  const team = await prisma.team.findFirst({ where: { id: req.params.id, leaderId: req.user.id } });
  if (!team) return forbidden(res, 'Only team leader can remove members');
  if (req.params.userId === req.user.id) return conflict(res, 'CONFLICT', 'Leader cannot remove themselves');

  await prisma.teamMember.deleteMany({ where: { teamId: team.id, userId: req.params.userId } });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'team', resourceId: team.id, metadata: { removed: req.params.userId }, req });
  return ok(res, {}, 'Member removed');
}

// Full transactional disband: revoke QR tokens, cancel registrations, expire invites, delete team
export async function dissolve(req, res) {
  const team = await prisma.team.findFirst({
    where: { id: req.params.id, leaderId: req.user.id },
    include: { members: { select: { userId: true } } },
  });
  if (!team) return forbidden(res, 'Only team leader can dissolve team');

  const memberIds = team.members.map((m) => m.userId);

  await prisma.$transaction(async (tx) => {
    // Revoke active QR tokens for all members for this event
    await tx.qrToken.updateMany({
      where: { userId: { in: memberIds }, eventId: team.eventId, status: 'ACTIVE' },
      data: { status: 'REVOKED', revokedAt: new Date(), revokeReason: 'Team disbanded' },
    });

    // Cancel team registrations for this event
    await tx.registration.updateMany({
      where: { teamId: team.id, status: { in: ['CONFIRMED', 'PENDING'] } },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });

    // Expire pending invites
    await tx.teamInvite.updateMany({
      where: { teamId: team.id, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    });

    // Delete team (cascade removes TeamMember rows)
    await tx.team.delete({ where: { id: team.id } });
  });

  await audit({
    actorId: req.user.id, action: 'DELETE', resource: 'team', resourceId: team.id,
    metadata: { action: 'disband', memberCount: memberIds.length }, req,
  });
  return ok(res, {}, 'Team disbanded');
}
