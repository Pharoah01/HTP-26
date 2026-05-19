import { prisma } from '../config/db.js';
import { ok } from '../utils/response.js';

// --- Overview metrics (extended) ---
export async function overview(req, res) {
  const [
    totalUsers, totalRegistrations, totalAttendance,
    totalTeams, totalQrTokens, totalReplacements,
    pendingReplacements, openIncidents, waitlisted,
    wristbanded, badged, cancelledRegs,
    events,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.registration.count({ where: { status: 'CONFIRMED' } }),
    prisma.attendance.count({ where: { status: 'PRESENT' } }),
    prisma.team.count(),
    prisma.qrToken.count({ where: { status: 'ACTIVE' } }),
    prisma.replacement.count(),
    prisma.replacement.count({ where: { status: 'REQUESTED' } }),
    prisma.incident.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
    prisma.registration.count({ where: { status: 'WAITLISTED' } }),
    prisma.attendance.count({ where: { wristbandIssued: true } }),
    prisma.attendance.count({ where: { badgeIssued: true } }),
    prisma.registration.count({ where: { status: 'CANCELLED' } }),
    prisma.event.findMany({
      select: {
        id: true, name: true, day: true, capacity: true, isOpen: true, isLocked: true,
        _count: { select: { registrations: true, attendances: true, teams: true } },
      },
      orderBy: { day: 'asc' },
    }),
  ]);

  // Per-event confirmed counts
  const confirmedPerEvent = await prisma.registration.groupBy({
    by: ['eventId'],
    where: { status: 'CONFIRMED' },
    _count: { id: true },
  });
  const confirmedMap = Object.fromEntries(confirmedPerEvent.map((r) => [r.eventId, r._count.id]));

  const presentPerEvent = await prisma.attendance.groupBy({
    by: ['eventId'],
    where: { status: 'PRESENT' },
    _count: { id: true },
  });
  const presentMap = Object.fromEntries(presentPerEvent.map((r) => [r.eventId, r._count.id]));

  const enrichedEvents = events.map((ev) => ({
    ...ev,
    confirmed: confirmedMap[ev.id] ?? 0,
    present:   presentMap[ev.id]   ?? 0,
    attendancePct: confirmedMap[ev.id]
      ? Math.round((presentMap[ev.id] ?? 0) / confirmedMap[ev.id] * 100)
      : 0,
  }));

  return ok(res, {
    totals: {
      totalUsers,
      confirmedRegistrations: totalRegistrations,
      present: totalAttendance,
      teams: totalTeams,
      activeQr: totalQrTokens,
      totalReplacements,
      pendingReplacements,
      openIncidents,
      waitlisted,
      wristbanded,
      badged,
      cancelled: cancelledRegs,
    },
    events: enrichedEvents,
  });
}

// --- Participant detail list (extended) ---
export async function participants(req, res) {
  const { search, event: eventId, status, college, page = 1, limit = 50 } = req.query;

  const where = {};
  if (search) {
    where.OR = [
      { email: { contains: search, mode: 'insensitive' } },
      { htpId: { contains: search, mode: 'insensitive' } },
      { profile: { fullName: { contains: search, mode: 'insensitive' } } },
      { profile: { phone: { contains: search, mode: 'insensitive' } } },
    ];
  }
  if (college) where.profile = { ...where.profile, collegeName: { contains: college, mode: 'insensitive' } };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true, htpId: true, email: true, role: true,
        isActive: true, profileComplete: true, createdAt: true, lastLoginAt: true,
        profile: {
          select: {
            fullName: true, phone: true, city: true, avatarUrl: true,
            userType: true, yearOfStudy: true, department: true, collegeName: true,
            designation: true, organization: true,
          },
        },
        registrations: {
          select: {
            id: true, status: true, registeredAt: true,
            event: { select: { id: true, name: true, day: true } },
            attendance: { select: { status: true, wristbandIssued: true, badgeIssued: true, markedAt: true } },
          },
        },
        qrTokens: {
          select: { id: true, eventId: true, status: true, scanCount: true, lastScannedAt: true },
          where: { status: { in: ['ACTIVE', 'USED'] } },
        },
      },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.count({ where }),
  ]);

  return ok(res, { participants: users }, null, { page: Number(page), limit: Number(limit), total });
}

// ── Team monitoring ───────────────────────────────────────────────────────────
export async function teams(req, res) {
  const { search, eventId, page = 1, limit = 50 } = req.query;

  const where = {};
  if (eventId) where.eventId = eventId;
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { leader: { htpId: { contains: search, mode: 'insensitive' } } },
      { leader: { profile: { fullName: { contains: search, mode: 'insensitive' } } } },
    ];
  }

  const [teamList, total] = await Promise.all([
    prisma.team.findMany({
      where,
      include: {
        event: { select: { id: true, name: true, day: true, teamMaxSize: true } },
        leader: { select: { htpId: true, profile: { select: { fullName: true } } } },
        members: {
          include: {
            user: {
              select: {
                htpId: true,
                profile: { select: { fullName: true } },
                registrations: {
                  where: { status: 'CONFIRMED' },
                  select: { attendance: { select: { status: true, wristbandIssued: true } } },
                },
              },
            },
          },
        },
        registrations: { select: { status: true, registeredAt: true } },
      },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
    }),
    prisma.team.count({ where }),
  ]);

  const enrichedTeams = teamList.map((t) => ({
    ...t,
    maxSize: t.event?.teamMaxSize,
    registration: t.registrations?.[0] || null,
  }));

  return ok(res, { teams: enrichedTeams }, null, { page: Number(page), limit: Number(limit), total });
}

// ── QR monitoring ─────────────────────────────────────────────────────────────
export async function qrMonitor(req, res) {
  const { eventId } = req.query;

  const where = {};
  if (eventId) where.eventId = eventId;

  const [active, used, revoked, expired, highScan] = await Promise.all([
    prisma.qrToken.count({ where: { ...where, status: 'ACTIVE' } }),
    prisma.qrToken.count({ where: { ...where, status: 'USED' } }),
    prisma.qrToken.count({ where: { ...where, status: 'REVOKED' } }),
    prisma.qrToken.count({ where: { ...where, status: 'EXPIRED' } }),
    // Tokens scanned more than once (potential duplicate scan attempts)
    prisma.qrToken.findMany({
      where: { ...where, scanCount: { gt: 1 } },
      include: {
        user: { select: { htpId: true, profile: { select: { fullName: true } } } },
        event: { select: { name: true, day: true } },
      },
      orderBy: { scanCount: 'desc' },
      take: 20,
    }),
  ]);

  const recentRevoked = await prisma.qrToken.findMany({
    where: { ...where, status: 'REVOKED' },
    include: {
      user: { select: { htpId: true, profile: { select: { fullName: true } } } },
      event: { select: { name: true, day: true } },
    },
    orderBy: { revokedAt: 'desc' },
    take: 20,
  });

  return ok(res, {
    stats: { active, used, revoked, expired },
    highScanTokens: highScan,
    recentlyRevoked: recentRevoked,
  });
}

// ── OPS activity monitoring ───────────────────────────────────────────────────
export async function opsActivity(req, res) {
  const { from, to } = req.query;
  const dateFilter = {};
  if (from) dateFilter.gte = new Date(from);
  if (to)   dateFilter.lte = new Date(to);

  const where = {
    action: { in: ['SCAN', 'MARK_ATTENDANCE', 'OVERRIDE', 'REPLACEMENT_APPROVE', 'INCIDENT_CREATE'] },
    ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}),
  };

  const [logs, byAction, byActor] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        actor: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } },
        targetUser: { select: { htpId: true, profile: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.auditLog.groupBy({
      by: ['action'],
      where,
      _count: { action: true },
    }),
    prisma.auditLog.groupBy({
      by: ['actorId'],
      where: { ...where, actorId: { not: null } },
      _count: { actorId: true },
      orderBy: { _count: { actorId: 'desc' } },
      take: 10,
    }),
  ]);

  // Enrich actor names
  const actorIds = byActor.map((a) => a.actorId).filter(Boolean);
  const actors = await prisma.user.findMany({
    where: { id: { in: actorIds } },
    select: { id: true, htpId: true, profile: { select: { fullName: true } } },
  });
  const actorMap = Object.fromEntries(actors.map((a) => [a.id, a]));

  return ok(res, {
    actionBreakdown: Object.fromEntries(byAction.map((b) => [b.action, b._count.action])),
    topActors: byActor.map((a) => ({
      htpId: actorMap[a.actorId]?.htpId,
      name: actorMap[a.actorId]?.profile?.fullName,
      count: a._count.actorId,
    })),
    recentLogs: logs.map((l) => ({
      ...l,
      actorHtpId: l.actor?.htpId,
      actorName: l.actor?.profile?.fullName,
      targetHtpId: l.targetUser?.htpId,
      targetName: l.targetUser?.profile?.fullName,
    })),
  });
}

// ── Analytics ─────────────────────────────────────────────────────────────────
export async function analytics(req, res) {
  const [
    regsByEvent, regsByCollege, regsByDay,
    attendanceByEvent, teamsByEvent,
  ] = await Promise.all([
    // Registrations per event
    prisma.registration.groupBy({
      by: ['eventId'],
      where: { status: { in: ['CONFIRMED', 'PENDING'] } },
      _count: { id: true },
    }),
    // Registrations by college (top 15)
    prisma.profile.groupBy({
      by: ['collegeName'],
      where: { collegeName: { not: null } },
      _count: { userId: true },
      orderBy: { _count: { userId: 'desc' } },
      take: 15,
    }),
    // Registrations by day of week (registration trend)
    prisma.$queryRaw`
      SELECT DATE_TRUNC('day', "registeredAt") as day, COUNT(*) as count
      FROM "Registration"
      WHERE status IN ('CONFIRMED', 'PENDING')
      GROUP BY 1
      ORDER BY 1 DESC
      LIMIT 14
    `,
    // Attendance per event
    prisma.attendance.groupBy({
      by: ['eventId'],
      where: { status: 'PRESENT' },
      _count: { id: true },
    }),
    // Teams per event
    prisma.team.groupBy({
      by: ['eventId'],
      _count: { id: true },
    }),
  ]);

  // Enrich with event names
  const events = await prisma.event.findMany({
    select: { id: true, name: true, day: true, capacity: true },
  });
  const eventMap = Object.fromEntries(events.map((e) => [e.id, e]));

  const regMap  = Object.fromEntries(regsByEvent.map((r) => [r.eventId, r._count.id]));
  const attMap  = Object.fromEntries(attendanceByEvent.map((r) => [r.eventId, r._count.id]));
  const teamMap = Object.fromEntries(teamsByEvent.map((r) => [r.eventId, r._count.id]));

  const eventStats = events.map((ev) => ({
    id: ev.id, name: ev.name, day: ev.day, capacity: ev.capacity,
    registrations: regMap[ev.id] ?? 0,
    attendance:    attMap[ev.id] ?? 0,
    teams:         teamMap[ev.id] ?? 0,
    attendancePct: regMap[ev.id]
      ? Math.round((attMap[ev.id] ?? 0) / regMap[ev.id] * 100)
      : 0,
    capacityPct: Math.round((regMap[ev.id] ?? 0) / ev.capacity * 100),
  }));

  return ok(res, {
    eventStats,
    collegeDistribution: regsByCollege.map((r) => ({ college: r.collegeName, count: r._count.userId })),
    registrationTrend: regsByDay.map((r) => ({
      day: r.day,
      count: Number(r.count), // $queryRaw returns BigInt — convert to Number for JSON
    })),
  });
}

// ── Export data ───────────────────────────────────────────────────────────────
export async function exportData(req, res) {
  const { type, eventId } = req.query;

  let data = [];
  let filename = `htp-export-${type}-${Date.now()}`;

  if (type === 'registrations') {
    const where = {};
    if (eventId) where.eventId = eventId;
    const raw = await prisma.registration.findMany({
      where,
      include: {
        user: { select: { htpId: true, email: true, profile: { select: { fullName: true, phone: true, userType: true, collegeName: true, department: true, yearOfStudy: true, designation: true, organization: true, city: true } } } },
        event: { select: { name: true, day: true } },
        team: { select: { name: true } },
        attendance: { select: { status: true, wristbandIssued: true, badgeIssued: true, markedAt: true } },
      },
      orderBy: { registeredAt: 'desc' },
    });
    data = raw.map((r) => ({
      htpId: r.user.htpId,
      email: r.user.email,
      fullName: r.user.profile?.fullName ?? '',
      phone: r.user.profile?.phone ?? '',
      userType: r.user.profile?.userType ?? '',
      collegeName: r.user.profile?.collegeName ?? '',
      department: r.user.profile?.department ?? '',
      yearOfStudy: r.user.profile?.yearOfStudy ?? '',
      designation: r.user.profile?.designation ?? '',
      organization: r.user.profile?.organization ?? '',
      city: r.user.profile?.city ?? '',
      eventName: r.event.name,
      eventDay: r.event.day,
      teamName: r.team?.name ?? '',
      registrationStatus: r.status,
      registeredAt: r.registeredAt,
      confirmedAt: r.confirmedAt ?? '',
      attendanceStatus: r.attendance?.status ?? 'NOT_CHECKED_IN',
      wristbandIssued: r.attendance?.wristbandIssued ?? false,
      badgeIssued: r.attendance?.badgeIssued ?? false,
      checkedInAt: r.attendance?.markedAt ?? '',
    }));
    filename = `registrations${eventId ? `-${eventId.slice(0,8)}` : ''}`;
  } else if (type === 'attendance') {
    const where = {};
    if (eventId) where.eventId = eventId;
    const raw = await prisma.attendance.findMany({
      where,
      include: {
        user: { select: { htpId: true, email: true, profile: { select: { fullName: true, phone: true, collegeName: true, userType: true } } } },
        event: { select: { name: true, day: true } },
      },
      orderBy: { markedAt: 'desc' },
    });
    data = raw.map((a) => ({
      htpId: a.user.htpId,
      email: a.user.email,
      fullName: a.user.profile?.fullName ?? '',
      phone: a.user.profile?.phone ?? '',
      userType: a.user.profile?.userType ?? '',
      collegeName: a.user.profile?.collegeName ?? '',
      eventName: a.event.name,
      eventDay: a.event.day,
      attendanceStatus: a.status,
      markedAt: a.markedAt ?? '',
      wristbandIssued: a.wristbandIssued,
      badgeIssued: a.badgeIssued,
      isOverride: a.isOverride,
      overrideReason: a.overrideReason ?? '',
    }));
    filename = `attendance${eventId ? `-${eventId.slice(0,8)}` : ''}`;
  } else if (type === 'participants') {
    const raw = await prisma.user.findMany({
      include: {
        profile: true,
        registrations: { include: { event: { select: { name: true, day: true } }, attendance: { select: { status: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    data = raw.map((u) => ({
      htpId: u.htpId,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      profileComplete: u.profileComplete,
      fullName: u.profile?.fullName ?? '',
      phone: u.profile?.phone ?? '',
      userType: u.profile?.userType ?? '',
      collegeName: u.profile?.collegeName ?? '',
      department: u.profile?.department ?? '',
      yearOfStudy: u.profile?.yearOfStudy ?? '',
      designation: u.profile?.designation ?? '',
      organization: u.profile?.organization ?? '',
      city: u.profile?.city ?? '',
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt ?? '',
      registeredEvents: u.registrations.map((r) => r.event.name).join('; '),
      attendedEvents: u.registrations.filter((r) => r.attendance?.status === 'PRESENT').map((r) => r.event.name).join('; '),
    }));
    filename = 'participants';
  } else if (type === 'teams') {
    const where = {};
    if (eventId) where.eventId = eventId;
    const raw = await prisma.team.findMany({
      where,
      include: {
        event: { select: { name: true, day: true } },
        leader: { select: { htpId: true, profile: { select: { fullName: true } } } },
        members: { include: { user: { select: { htpId: true, profile: { select: { fullName: true } } } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    data = raw.map((t) => ({
      teamName: t.name,
      eventName: t.event.name,
      eventDay: t.event.day,
      leaderHtpId: t.leader.htpId,
      leaderName: t.leader.profile?.fullName ?? '',
      memberCount: t.members.length,
      members: t.members.map((m) => `${m.user.profile?.fullName ?? ''} (${m.user.htpId})`).join('; '),
      isLocked: t.isLocked,
      createdAt: t.createdAt,
    }));
    filename = `teams${eventId ? `-${eventId.slice(0,8)}` : ''}`;
  } else if (type === 'incidents') {
    const raw = await prisma.incident.findMany({
      include: { reporter: { select: { htpId: true, profile: { select: { fullName: true } } } } },
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
    });
    data = raw.map((i) => ({
      title: i.title,
      description: i.description,
      severity: i.severity,
      status: i.status,
      reporterHtpId: i.reporter.htpId,
      reporterName: i.reporter.profile?.fullName ?? '',
      createdAt: i.createdAt,
      resolvedAt: i.resolvedAt ?? '',
    }));
    filename = 'incidents';
  }

  return ok(res, { data, filename, type, total: data.length });
}
