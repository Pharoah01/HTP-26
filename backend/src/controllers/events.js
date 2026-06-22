import { prisma } from '../config/db.js';
import { redis, KEYS, TTL } from '../config/redis.js';
import { ok, created, notFound, conflict } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { logger } from '../utils/logger.js';

export async function list(req, res) {
  try {
    const cached = await redis.get(KEYS.eventsListCache());
    if (cached) return ok(res, { events: JSON.parse(cached) });

    const events = await prisma.event.findMany({
      orderBy: { day: 'asc' },
      select: {
        id: true, slug: true, name: true, description: true, day: true,
        date: true, startTime: true, endTime: true, venue: true,
        plusCode: true, building: true, floor: true, room: true,
        venueInstructions: true, mapsUrl: true, reportingTime: true,
        format: true, capacity: true, teamMinSize: true, teamMaxSize: true,
        isOpen: true, isLocked: true, registrationPaused: true,
        rsvpTriggeredAt: true, rsvpDeadline: true,
        posterUrl: true, tags: true, rules: true,
        consentTemplateUrl: true, consentRequired: true,
        _count: { select: { registrations: true } },
      },
    });

    // Enrich with confirmed participant counts (team-aware)
    const eventIds = events.map((e) => e.id);
    const counts = await prisma.registration.groupBy({
      by: ['eventId'],
      where: { eventId: { in: eventIds }, status: { in: ['REGISTERED', 'CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED'] } },
      _count: { id: true },
    });
    const countMap = Object.fromEntries(counts.map((c) => [c.eventId, c._count.id]));
    const enriched = events.map((e) => ({ ...e, confirmedCount: countMap[e.id] ?? 0 }));

    await redis.setex(KEYS.eventsListCache(), TTL.eventCache, JSON.stringify(enriched));
    return ok(res, { events: enriched });
  } catch (err) {
    logger.error('events.list error', { error: err.message, stack: err.stack?.split('\n')[1] });
    return ok(res, { events: [] });
  }
}

export async function detail(req, res) {
  const cached = await redis.get(KEYS.eventCache(req.params.slug));
  if (cached) return ok(res, { event: JSON.parse(cached) });

  const event = await prisma.event.findUnique({
    where: { slug: req.params.slug },
    include: { _count: { select: { registrations: true } } },
  });
  if (!event) return notFound(res, 'Event not found');

  const confirmedCount = await prisma.registration.count({
    where: { eventId: event.id, status: { in: ['REGISTERED', 'CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED'] } },
  });
  const enriched = { ...event, confirmedCount };

  await redis.setex(KEYS.eventCache(req.params.slug), TTL.eventCache, JSON.stringify(enriched));
  return ok(res, { event: enriched });
}

// Detail by UUID — used for public event pages (hides slug from URL)
export async function detailById(req, res) {
  const cacheKey = `htp:event:id:${req.params.id}`;
  const cached = await redis.get(cacheKey);
  if (cached) return ok(res, { event: JSON.parse(cached) });

  const event = await prisma.event.findUnique({
    where: { id: req.params.id },
    include: { _count: { select: { registrations: true } } },
  });
  if (!event) return notFound(res, 'Event not found');

  const confirmedCount = await prisma.registration.count({
    where: { eventId: event.id, status: { in: ['REGISTERED', 'CONFIRMED', 'RSVP_PENDING', 'RSVP_CONFIRMED'] } },
  });
  const enriched = { ...event, confirmedCount };

  await redis.setex(cacheKey, TTL.eventCache, JSON.stringify(enriched));
  return ok(res, { event: enriched });
}

export async function create(req, res) {
  const existing = await prisma.event.findUnique({ where: { slug: req.body.slug } });
  if (existing) return conflict(res, 'CONFLICT', 'Slug already exists');

  const event = await prisma.event.create({ data: req.body });
  await redis.del(KEYS.eventsListCache());
  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'event', resourceId: event.id, req });
  return created(res, { event });
}

export async function update(req, res) {
  // Get current event to detect capacity/venue changes
  const current = await prisma.event.findUnique({ where: { id: req.params.id }, select: { capacity: true, building: true, floor: true, room: true, venue: true, mapsUrl: true, name: true } });
  const event = await prisma.event.update({ where: { id: req.params.id }, data: req.body });
  await redis.del(KEYS.eventsListCache());
  await redis.del(KEYS.eventCache(event.slug));
  await redis.del(`htp:event:id:${event.id}`);
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: event.id, metadata: { changes: req.body }, req });

  // Edge Case 11: Capacity increased — auto-promotion disabled (admin manages manually)
  // if (current && req.body.capacity && req.body.capacity > current.capacity) {
  //   const { promoteFromWaitlist } = await import('./rsvp.js');
  //   const promoted = await promoteFromWaitlist(event.id, req.body.capacity).catch(() => 0);
  //   if (promoted > 0) {
  //     logger.info('Capacity increase auto-promotion', { eventId: event.id, oldCapacity: current.capacity, newCapacity: req.body.capacity, promoted });
  //   }
  // }

  // Edge Case 18: Venue change → notify confirmed participants
  const venueChanged = current && (
    (req.body.venue && req.body.venue !== current.venue) ||
    (req.body.building && req.body.building !== current.building) ||
    (req.body.floor && req.body.floor !== current.floor) ||
    (req.body.room && req.body.room !== current.room)
  );
  if (venueChanged) {
    // Notify all confirmed participants about venue change (fire-and-forget)
    prisma.registration.findMany({
      where: { eventId: event.id, status: { in: ['CONFIRMED', 'RSVP_CONFIRMED'] } },
      select: { userId: true },
    }).then(async (regs) => {
      const { notifyParticipant } = await import('../services/notifications.js');
      for (const reg of regs) {
        notifyParticipant(reg.userId, 'Venue Updated', `Venue for ${event.name} has been updated. Check your dashboard for new directions.`, 'registration', { eventId: event.id });
      }
      logger.info('Venue change notification sent', { eventId: event.id, notified: regs.length });
    }).catch(() => {});
  }

  return ok(res, { event });
}

export async function remove(req, res) {
  const event = await prisma.event.delete({ where: { id: req.params.id } });
  await redis.del(KEYS.eventsListCache());
  await redis.del(KEYS.eventCache(event.slug));
  await audit({ actorId: req.user.id, action: 'DELETE', resource: 'event', resourceId: req.params.id, req });
  return ok(res, {}, 'Event deleted');
}

export async function toggleLock(req, res) {
  const event = await prisma.event.findUnique({ where: { id: req.params.id } });
  if (!event) return notFound(res, 'Event not found');
  const updated = await prisma.event.update({
    where: { id: req.params.id },
    data: { isLocked: !event.isLocked },
  });
  // Bust both the per-event cache and the list cache
  await Promise.all([
    redis.del(KEYS.eventCache(updated.slug)),
    redis.del(KEYS.eventsListCache()),
  ]);
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: event.id, metadata: { isLocked: updated.isLocked }, req });
  return ok(res, { isLocked: updated.isLocked });
}

export async function toggleOpen(req, res) {
  const event = await prisma.event.findUnique({ where: { id: req.params.id } });
  if (!event) return notFound(res, 'Event not found');
  const updated = await prisma.event.update({
    where: { id: req.params.id },
    data: { isOpen: !event.isOpen },
  });
  // Bust both the per-event cache and the list cache
  await Promise.all([
    redis.del(KEYS.eventCache(updated.slug)),
    redis.del(KEYS.eventsListCache()),
  ]);
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'event', resourceId: event.id, metadata: { isOpen: updated.isOpen }, req });
  return ok(res, { isOpen: updated.isOpen });
}
