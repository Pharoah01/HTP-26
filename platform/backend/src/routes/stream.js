import { Router } from 'express';
import { authenticate, isOps, isAdmin } from '../middleware/auth.js';
import { validateUuidParams } from '../middleware/validate.js';
import { subscribe, unsubscribe, CHANNELS } from '../services/eventBus.js';
import { prisma } from '../config/db.js';
import { logger } from '../utils/logger.js';

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────
function sseHeaders(res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // disable Nginx buffering
  res.flushHeaders();
}

function sendEvent(res, type, data) {
  res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function getEventStats(eventId) {
  const [confirmed, present, absent, replaced, wristbanded, pendingReplacements] = await Promise.all([
    prisma.registration.count({ where: { eventId, status: 'CONFIRMED' } }),
    prisma.attendance.count({ where: { eventId, status: 'PRESENT' } }),
    prisma.attendance.count({ where: { eventId, status: 'ABSENT' } }),
    prisma.attendance.count({ where: { eventId, status: 'REPLACED' } }),
    prisma.attendance.count({ where: { eventId, wristbandIssued: true } }),
    prisma.replacement.count({ where: { eventId, status: { in: ['REQUESTED', 'APPROVED'] } } }),
  ]);
  return { confirmed, present, absent, replaced, wristbanded, pendingReplacements };
}

async function getPlatformStats() {
  const [totalUsers, totalRegistrations, totalAttendance, openIncidents] = await Promise.all([
    prisma.user.count(),
    prisma.registration.count({ where: { status: 'CONFIRMED' } }),
    prisma.attendance.count({ where: { status: 'PRESENT' } }),
    prisma.incident.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
  ]);
  return { totalUsers, totalRegistrations, totalAttendance, openIncidents };
}

// ── Event stream (ops + admin) ────────────────────────────────────────────────
router.get('/event/:eventId',
  authenticate, isOps,
  validateUuidParams('eventId'),
  async (req, res) => {
    const { eventId } = req.params;
    sseHeaders(res);

    // Send initial snapshot immediately
    try {
      const stats = await getEventStats(eventId);
      sendEvent(res, 'stats', stats);
    } catch (err) {
      logger.error('SSE initial snapshot failed', { eventId, error: err.message });
    }

    // Send heartbeat every 30s to keep connection alive through proxies
    const heartbeat = setInterval(() => {
      try { res.write(': heartbeat\n\n'); } catch { clearInterval(heartbeat); }
    }, 30_000);

    // Subscribe to Redis pub/sub channel for this event
    const channel = CHANNELS.event(eventId);
    subscribe(channel, res);

    // Cleanup on disconnect
    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe(channel, res);
    });
  }
);

// ── Platform stream (admin only) ──────────────────────────────────────────────
router.get('/platform',
  authenticate, isAdmin,
  async (req, res) => {
    sseHeaders(res);

    // Send initial snapshot
    try {
      const stats = await getPlatformStats();
      sendEvent(res, 'stats', stats);
    } catch (err) {
      logger.error('SSE platform snapshot failed', { error: err.message });
    }

    const heartbeat = setInterval(() => {
      try { res.write(': heartbeat\n\n'); } catch { clearInterval(heartbeat); }
    }, 30_000);

    const channel = CHANNELS.platform();
    subscribe(channel, res);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe(channel, res);
    });
  }
);

export default router;
