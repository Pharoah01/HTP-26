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
// After an event is locked, mark FINAL_CONFIRMED participants who didn't check in as NO_SHOW
async function detectNoShows() {
  const lockedEvents = await prisma.event.findMany({
    where: { isLocked: true },
    select: { id: true, name: true },
  });

  for (const event of lockedEvents) {
    const { count } = await prisma.registration.updateMany({
      where: {
        eventId: event.id,
        status: { in: ['FINAL_CONFIRMED', 'RSVP_CONFIRMED', 'CONFIRMED'] },
        attendance: { is: null },
      },
      data: { status: 'NO_SHOW' },
    });
    if (count > 0) logger.info(`No-show detection: ${count} participants marked NO_SHOW for ${event.name}`);
  }
}

// Edge Case 14: RSVP Non-Response Handling
// Auto-decline participants who didn't respond by the deadline
async function autoDeclineExpiredRsvp() {
  const now = new Date();

  // Round 1: deadline passed, still RSVP_PENDING → auto-decline
  const round1Events = await prisma.event.findMany({
    where: { rsvpDeadline1: { lt: now }, rsvpRound1At: { not: null } },
    select: { id: true, name: true },
  });

  for (const event of round1Events) {
    const { count } = await prisma.registration.updateMany({
      where: { eventId: event.id, status: 'RSVP_PENDING' },
      data: { status: 'RSVP_DECLINED', rsvp1Response: 'auto_declined', rsvp1At: now },
    });
    if (count > 0) {
      logger.info(`RSVP auto-decline: ${count} non-responsive participants for ${event.name} (Round 1)`);
      // Promote from waitlist
      const { promoteFromWaitlist } = await import('../controllers/rsvp.js');
      promoteFromWaitlist(event.id).catch(() => {});
    }
  }

  // Round 2: deadline passed, still FINAL_PENDING → auto-decline
  const round2Events = await prisma.event.findMany({
    where: { rsvpDeadline2: { lt: now }, rsvpRound2At: { not: null } },
    select: { id: true, name: true },
  });

  for (const event of round2Events) {
    const { count } = await prisma.registration.updateMany({
      where: { eventId: event.id, status: 'FINAL_PENDING' },
      data: { status: 'FINAL_DECLINED', rsvp2Response: 'auto_declined', rsvp2At: now },
    });
    if (count > 0) {
      logger.info(`RSVP auto-decline: ${count} non-responsive participants for ${event.name} (Round 2)`);
      const { promoteFromWaitlist } = await import('../controllers/rsvp.js');
      promoteFromWaitlist(event.id).catch(() => {});
    }
  }
}

export function startCleanupJobs() {
  // Run immediately on startup, then on interval
  async function run() {
    try {
      await Promise.all([cleanExpiredSessions(), expireQrTokens(), detectNoShows(), autoDeclineExpiredRsvp()]);
    } catch (err) {
      logger.error('Cleanup job failed', { error: err.message });
    }
  }

  run();
  setInterval(run, INTERVAL_MS);
  logger.info('Cleanup jobs started (interval: 1h)');
}
