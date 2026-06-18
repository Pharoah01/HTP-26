import { prisma } from '../config/db.js';
import { logger } from '../utils/logger.js';

// Run every hour
const INTERVAL_MS = 60 * 60 * 1000;

async function cleanExpiredSessions() {
  const { count } = await prisma.session.deleteMany({
    where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { not: null } }] },
  });
  if (count > 0) logger.info(`Cleanup: removed ${count} expired/revoked sessions`);
}

async function expireQrTokens() {
  const { count } = await prisma.qrToken.updateMany({
    where: { status: 'ACTIVE', expiresAt: { lt: new Date() } },
    data: { status: 'EXPIRED' },
  });
  if (count > 0) logger.info(`Cleanup: expired ${count} QR tokens`);
}

// Edge Case 20: No-Show Tracking
// After an event is locked, mark RSVP_CONFIRMED participants who didn't check in as NO_SHOW
async function detectNoShows() {
  const lockedEvents = await prisma.event.findMany({
    where: { isLocked: true },
    select: { id: true, name: true },
  });

  for (const event of lockedEvents) {
    const { count } = await prisma.registration.updateMany({
      where: {
        eventId: event.id,
        status: { in: ['RSVP_CONFIRMED', 'CONFIRMED'] },
        attendance: { is: null },
      },
      data: { status: 'NO_SHOW' },
    });
    if (count > 0) logger.info(`No-show detection: ${count} participants marked NO_SHOW for ${event.name}`);
  }
}

// Edge Case 14: RSVP Non-Response Handling
// Auto-expire participants who didn't respond by the deadline
async function autoExpireRsvp() {
  const now = new Date();

  // Deadline passed, still RSVP_PENDING → RSVP_EXPIRED
  const events = await prisma.event.findMany({
    where: { rsvpDeadline: { lt: now }, rsvpTriggeredAt: { not: null } },
    select: { id: true, name: true },
  });

  for (const event of events) {
    const { count } = await prisma.registration.updateMany({
      where: { eventId: event.id, status: 'RSVP_PENDING' },
      data: { status: 'RSVP_EXPIRED', rsvpResponse: 'expired', rsvpAt: now },
    });
    if (count > 0) {
      logger.info(`RSVP expired: ${count} non-responsive participants for ${event.name}`);
      // Promote from waitlist
      const { promoteFromWaitlist } = await import('../controllers/rsvp.js');
      promoteFromWaitlist(event.id).catch(() => {});
    }
  }
}

export function startCleanupJobs() {
  // Run immediately on startup, then on interval
  async function run() {
    try {
      await Promise.all([cleanExpiredSessions(), expireQrTokens()]);
      // NOTE: detectNoShows() and autoExpireRsvp() are NOT auto-run.
      // They should only be triggered manually by SUPER_ADMIN post-event.
    } catch (err) {
      logger.error('Cleanup job failed', { error: err.message });
    }
  }

  run();
  setInterval(run, INTERVAL_MS);
  logger.info('Cleanup jobs started (interval: 1h)');
}
