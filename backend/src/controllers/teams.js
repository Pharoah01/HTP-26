import { prisma } from '../config/db.js';
import { ok, created, notFound, conflict, forbidden, locked } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { validateTeamName, normalizeTeamName } from '../utils/teamName.js';
// Email imports kept for future use if needed
// import { sendTeamCreated, sendTeamInvite, sendTeamMemberJoined } from '../services/email.js';
import { notifyParticipant } from '../services/notifications.js';

export async function create(req, res) {
  const { name, eventId } = req.body;

  // Team name validation
  const nameCheck = validateTeamName(name);
  if (!nameCheck.valid) return conflict(res, 'INVALID_TEAM_NAME', nameCheck.reason);

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event || event.format !== 'TEAM') return conflict(res, 'CONFLICT', 'Event does not support teams');
  if (!event.isOpen) return locked(res, 'Registration is closed for this event');
  if (event.registrationPaused) return locked(res, 'Registration is temporarily paused');

  // Case-insensitive duplicate check via normalized name
  const normalized = normalizeTeamName(name);
  const allTeams = await prisma.team.findMany({ where: { eventId }, select: { name: true } });
  const duplicate = allTeams.some((t) => normalizeTeamName(t.name) === normalized);
  if (duplicate) return conflict(res, 'CONFLICT', 'Team name taken');

  const inTeam = await prisma.teamMember.findFirst({
    where: { userId: req.user.id, team: { eventId } },
  });
  if (inTeam) return conflict(res, 'CONFLICT', 'Already in a team for this event');

  const team = await prisma.$transaction(async (tx) => {
    const t = await tx.team.create({ data: { name: name.trim(), eventId, leaderId: req.user.id } });
    await tx.teamMember.create({ data: { teamId: t.id, userId: req.user.id } });
    return t;
  });

  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'team', resourceId: team.id, metadata: { teamName: team.name, eventId, eventName: event?.name }, req });

  // Send team created email
  // Team created — notification only, no email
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

  try {
    await prisma.teamMember.create({ data: { teamId: team.id, userId: req.user.id } });
  } catch (e) {
    if (e.code === 'P2002') return conflict(res, 'CONFLICT', 'Already a member of this team');
    throw e;
  }
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'team', resourceId: team.id, metadata: { action: 'join', teamName: team.name, userName: req.user.profile?.fullName, htpId: req.user.htpId }, req });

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
  if (!team) return forbidden(res, 'Not authorized');

  const maxSize = team.event.teamMaxSize || 4;
  if (team.members.length >= maxSize) return conflict(res, 'CONFLICT', 'Team is full');

  // Look up by HTP-ID
  const receiver = await prisma.user.findUnique({ where: { htpId: req.body.receiverHtpId } });
  if (!receiver) return notFound(res, 'User not found');
  if (receiver.id === req.user.id) return conflict(res, 'CONFLICT', 'Cannot invite yourself');

  // Check receiver is not already in a team for this event
  const alreadyInTeam = await prisma.teamMember.findFirst({
    where: { userId: receiver.id, team: { eventId: team.eventId } },
  });
  if (alreadyInTeam) return conflict(res, 'CONFLICT', 'User already in a team for this event');

  const existing = await prisma.teamInvite.findUnique({
    where: { teamId_receiverId: { teamId: team.id, receiverId: receiver.id } },
  });
  if (existing?.status === 'PENDING') return conflict(res, 'CONFLICT', 'Invite already pending');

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

  // Notify the invited participant (no email — notification only)
  notifyParticipant(receiver.id, 'Team Invite Received', `You have been invited to join "${team.name}" for ${team.event.name}`, 'team', { teamId: team.id, inviteId: inv.id });

  return created(res, { invite: inv });
}

export async function respondInvite(req, res) {
  const invite = await prisma.teamInvite.findFirst({
    where: { id: req.params.id, receiverId: req.user.id, status: 'PENDING' },
    include: { team: { include: { event: true, members: true } } },
  });
  if (!invite) return notFound(res, 'Invite not found');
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

  // If leader leaves, disband the entire team (Edge Case 1)
  if (team.leaderId === req.user.id) {
    return dissolve(req, res);
  }

  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId: team.id, userId: req.user.id } },
  });
  if (!membership) return notFound(res, 'Not a member of this team');

  await prisma.teamMember.delete({ where: { teamId_userId: { teamId: team.id, userId: req.user.id } } });

  // Cancel this member's registration for the team event
  await prisma.registration.updateMany({
    where: { userId: req.user.id, teamId: team.id, status: { notIn: ['CANCELLED', 'REJECTED'] } },
    data: { status: 'CANCELLED', cancelledAt: new Date() },
  });

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'team', resourceId: team.id, metadata: { action: 'leave', teamName: team.name, userName: req.user.profile?.fullName, htpId: req.user.htpId }, req });

  // Edge Case 4: Partial team detection
  const remainingMembers = team.members.length - 1;
  const event = await prisma.event.findUnique({ where: { id: team.eventId }, select: { teamMinSize: true, name: true } });
  if (event?.teamMinSize && remainingMembers < event.teamMinSize) {
    // Notify team leader about partial team
    notifyParticipant(team.leaderId, 'Team Below Minimum Size', `Your team now has ${remainingMembers} member(s), below the minimum of ${event.teamMinSize} for ${event.name}. Recruit replacements or withdraw.`, 'registration', { teamId: team.id, currentSize: remainingMembers, minSize: event.teamMinSize });
  }

  return ok(res, {}, 'Left team');
}

export async function removeMember(req, res) {
  const team = await prisma.team.findFirst({
    where: { id: req.params.id, leaderId: req.user.id },
    include: { members: true, event: { select: { teamMaxSize: true } } },
  });
  if (!team) return forbidden(res, 'Not authorized');
  if (req.params.userId === req.user.id) return conflict(res, 'CONFLICT', 'Cannot remove yourself');

  await prisma.teamMember.deleteMany({ where: { teamId: team.id, userId: req.params.userId } });

  // Cancel removed member's registration
  await prisma.registration.updateMany({
    where: { userId: req.params.userId, teamId: team.id, status: { notIn: ['CANCELLED', 'REJECTED'] } },
    data: { status: 'CANCELLED', cancelledAt: new Date() },
  }).catch(() => {});

  // Unlock team if now below max size (so leader can add new members)
  const remainingCount = team.members.length - 1;
  const maxSize = team.event?.teamMaxSize || 4;
  if (team.isLocked && remainingCount < maxSize) {
    await prisma.team.update({ where: { id: team.id }, data: { isLocked: false } });
  }

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'team', resourceId: team.id, metadata: { removed: req.params.userId, teamName: team.name }, req });
  return ok(res, {}, 'Member removed');
}

// Rename team (leader only, before registration)
export async function rename(req, res) {
  const team = await prisma.team.findUnique({ where: { id: req.params.id } });
  if (!team) return notFound(res, 'Team not found');
  if (team.leaderId !== req.user.id) return forbidden(res, 'Only team leader can rename');
  if (team.isLocked) return conflict(res, 'CONFLICT', 'Cannot rename after registration');

  const { name } = req.body;
  const nameCheck = validateTeamName(name);
  if (!nameCheck.valid) return conflict(res, 'INVALID_TEAM_NAME', nameCheck.reason);

  // Duplicate check
  const normalized = normalizeTeamName(name);
  const allTeams = await prisma.team.findMany({ where: { eventId: team.eventId, id: { not: team.id } }, select: { name: true } });
  const duplicate = allTeams.some((t) => normalizeTeamName(t.name) === normalized);
  if (duplicate) return conflict(res, 'CONFLICT', 'Team name taken');

  const updated = await prisma.team.update({ where: { id: team.id }, data: { name: name.trim() } });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'team', resourceId: team.id, metadata: { action: 'rename', oldName: team.name, newName: name.trim() }, req });
  return ok(res, { team: updated }, 'Team renamed');
}

// Full transactional disband: revoke QR tokens, cancel registrations, expire invites, delete team
export async function dissolve(req, res) {
  const team = await prisma.team.findFirst({
    where: { id: req.params.id, leaderId: req.user.id },
    include: { members: { select: { userId: true, user: { select: { email: true, profile: { select: { fullName: true } } } } } } },
  });
  if (!team) return forbidden(res, 'Not authorized');

  const memberIds = team.members.map((m) => m.userId);
  const memberEmails = team.members.map((m) => ({ email: m.user.email, name: m.user.profile?.fullName }));

  await prisma.$transaction(async (tx) => {
    // Revoke active QR tokens for all members for this event
    await tx.qrToken.updateMany({
      where: { userId: { in: memberIds }, eventId: team.eventId, status: 'ACTIVE' },
      data: { status: 'REVOKED', revokedAt: new Date(), revokeReason: 'Team disbanded' },
    });

    // Cancel ALL team registrations (including RSVP statuses)
    await tx.registration.updateMany({
      where: { teamId: team.id, status: { notIn: ['CANCELLED', 'REJECTED'] } },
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

  // Waitlist promotion disabled — admin manages manually
  // const { promoteFromWaitlist } = await import('./rsvp.js');
  // promoteFromWaitlist(team.eventId).catch(() => {});

  // Notify all team members
  for (const member of memberEmails) {
    notifyParticipant(memberIds[memberEmails.indexOf(member)], 'Team Disbanded', `Your team "${team.name}" has been disbanded by the leader. Your registration has been cancelled.`, 'registration', { teamId: team.id, teamName: team.name });
  }

  await audit({
    actorId: req.user.id, action: 'DELETE', resource: 'team', resourceId: team.id,
    metadata: { action: 'disband', memberCount: memberIds.length, reason: 'leader_dissolved' }, req,
  });
  return ok(res, {}, 'Team disbanded');
}
