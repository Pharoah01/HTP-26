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
  // Find locked events (event day has passed, attendance locked)
  const lockedEvents = await prisma.event.findMany({
    where: { isLocked: true },
    select: { id: true, name: true },
  });

  for (const event of lockedEvents) {
    const { count } = await prisma.registration.updateMany({
      where: {
        eventId: event.id,
        status: { in: ['FINAL_CONFIRMED', 'RSVP_CONFIRMED', 'CONFIRMED'] },
        attendance: { is: null }, // No attendance record = didn't check in
      },
      data: { status: 'NO_SHOW' },
    });
    if (count > 0) logger.info(`No-show detection: ${count} participants marked NO_SHOW for ${event.name}`);
  }
}

export function startCleanupJobs() {
  // Run immediately on startup, then on interval
  async function run() {
    try {
      await Promise.all([cleanExpiredSessions(), expireQrTokens(), detectNoShows()]);
    } catch (err) {
      logger.error('Cleanup job failed', { error: err.message });
    }
  }

  run();
  setInterval(run, INTERVAL_MS);
  logger.info('Cleanup jobs started (interval: 1h)');
}
