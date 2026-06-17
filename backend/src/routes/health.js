import { Router } from 'express';
import { prisma } from '../config/db.js';
import { redis } from '../config/redis.js';

const router = Router();

// Basic liveness — is the process running?
router.get('/live', (req, res) => {
  res.status(200).json({ status: 'alive', timestamp: new Date().toISOString() });
});

// Readiness — can the app serve traffic? (DB + Redis connected)
router.get('/ready', async (req, res) => {
  const checks = { database: false, redis: false };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = true;
  } catch { /* failed */ }

  try {
    await redis.ping();
    checks.redis = true;
  } catch { /* failed */ }

  const healthy = checks.database && checks.redis;
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ready' : 'degraded',
    checks,
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Full health — detailed system info (no auth required for load balancer checks)
router.get('/health', async (req, res) => {
  const checks = { database: false, redis: false };
  let dbLatency = 0;
  let redisLatency = 0;

  try {
    const start = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbLatency = Date.now() - start;
    checks.database = true;
  } catch { /* failed */ }

  try {
    const start = Date.now();
    await redis.ping();
    redisLatency = Date.now() - start;
    checks.redis = true;
  } catch { /* failed */ }

  const healthy = checks.database && checks.redis;
  const mem = process.memoryUsage();

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'degraded',
    checks,
    latency: { database: `${dbLatency}ms`, redis: `${redisLatency}ms` },
    memory: {
      rss: `${Math.round(mem.rss / 1024 / 1024)}MB`,
      heap: `${Math.round(mem.heapUsed / 1024 / 1024)}/${Math.round(mem.heapTotal / 1024 / 1024)}MB`,
    },
    uptime: Math.floor(process.uptime()),
    node: process.version,
    timestamp: new Date().toISOString(),
  });
});

export default router;
