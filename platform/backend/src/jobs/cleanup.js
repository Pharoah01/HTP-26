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

export function startCleanupJobs() {
  // Run immediately on startup, then on interval
  async function run() {
    try {
      await Promise.all([cleanExpiredSessions(), expireQrTokens()]);
    } catch (err) {
      logger.error('Cleanup job failed', { error: err.message });
    }
  }

  run();
  setInterval(run, INTERVAL_MS);
  logger.info('Cleanup jobs started (interval: 1h)');
}
