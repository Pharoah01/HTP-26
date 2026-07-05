import 'dotenv/config';
import app from './app.js';
import { logger } from './utils/logger.js';
import { redis } from './config/redis.js';
import { startCleanupJobs } from './jobs/cleanup.js';

const PORT = process.env.PORT || 3000;

async function start() {
  try {
    await redis.ping();
    logger.info('Redis connected');

    startCleanupJobs();

    app.listen(PORT, '127.0.0.1', () => {
      logger.info(`Server running on 127.0.0.1:${PORT} [${process.env.NODE_ENV || 'development'}]`);
    });
  } catch (err) {
    logger.error('Startup failed', { error: err.message });
    process.exit(1);
  }
}

process.on('SIGTERM', async () => {
  redis.disconnect();
  process.exit(0);
});

start();
