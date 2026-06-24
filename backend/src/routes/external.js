import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../config/db.js';
import { ok, notFound, unauthorized } from '../utils/response.js';
import { logger } from '../utils/logger.js';

const router = Router();

// Rate limit external API — 30 requests per minute per IP
const externalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  handler: (req, res) => res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } }),
});
router.use(externalLimiter);

/**
 * API Key middleware for external integrations.
 * The calling service must send: Authorization: Bearer <EXTERNAL_API_KEY>
 * Set EXTERNAL_API_KEY in .env
 */
function requireApiKey(req, res, next) {
  const key = req.headers.authorization?.replace('Bearer ', '');
  if (!key || key !== process.env.EXTERNAL_API_KEY) {
    return unauthorized(res, 'Invalid API key');
  }
  next();
}

/**
 * GET /api/v1/external/verify/:htpId
 * 
 * External integration endpoint.
 * Validates an HTP-ID and returns participant details.
 * Requires API key in Authorization header.
 * 
 * Response:
 * {
 *   success: true,
 *   data: {
 *     htpId, name, email, phone, college, department, yearOfStudy, userType, isActive
 *   }
 * }
 */
router.get('/verify/:htpId', requireApiKey, async (req, res) => {
  const { htpId } = req.params;

  // Validate format
  if (!htpId || !htpId.startsWith('HTP-')) {
    return notFound(res, 'Invalid HTP-ID format');
  }

  const user = await prisma.user.findUnique({
    where: { htpId: htpId.toUpperCase() },
    select: {
      htpId: true,
      email: true,
      isActive: true,
      profileComplete: true,
      profile: {
        select: {
          fullName: true,
          phone: true,
          city: true,
          userType: true,
          yearOfStudy: true,
          department: true,
          collegeName: true,
          designation: true,
          organization: true,
        },
      },
    },
  });

  if (!user) return notFound(res, 'Participant not found');
  if (!user.isActive) return notFound(res, 'Account is inactive');
  if (!user.profileComplete) return notFound(res, 'Profile not completed');

  logger.info('External verify', { htpId, ip: req.ip });

  // Fetch CSS Battle team name — only if participant attended (PRESENT)
  const userId = (await prisma.user.findUnique({ where: { htpId: htpId.toUpperCase() }, select: { id: true } }))?.id;
  let teamName = null;
  let cssBattleStatus = null;

  if (userId) {
    const cssBattleEvent = await prisma.event.findFirst({ where: { day: 'DAY3' }, select: { id: true } });
    if (cssBattleEvent) {
      const reg = await prisma.registration.findUnique({
        where: { userId_eventId: { userId, eventId: cssBattleEvent.id } },
        select: { status: true, team: { select: { name: true } }, attendance: { select: { status: true } } },
      });
      if (reg) {
        const isPresent = reg.attendance?.status === 'PRESENT';
        const isConfirmed = ['CONFIRMED', 'RSVP_CONFIRMED'].includes(reg.status);
        if (isPresent || isConfirmed) {
          teamName = reg.team?.name || null;
          cssBattleStatus = isPresent ? 'PRESENT' : reg.status;
        }
      }
    }
  }

  return ok(res, {
    htpId: user.htpId,
    name: user.profile?.fullName || '',
    email: user.email,
    phone: user.profile?.phone || '',
    college: user.profile?.collegeName || user.profile?.organization || '',
    department: user.profile?.department || user.profile?.designation || '',
    yearOfStudy: user.profile?.yearOfStudy?.replace('YEAR_', '') || '',
    userType: user.profile?.userType || '',
    city: user.profile?.city || '',
    isActive: user.isActive,
    teamName,
    cssBattleStatus,
  });
});

/**
 * POST /api/v1/external/verify-batch
 * 
 * Validate multiple HTP-IDs at once.
 * Body: { htpIds: ["HTP-2026-X7K2", "HTP-2026-AB3C"] }
 */
router.post('/verify-batch', requireApiKey, async (req, res) => {
  const { htpIds } = req.body;
  if (!Array.isArray(htpIds) || htpIds.length === 0) {
    return notFound(res, 'htpIds array required');
  }
  if (htpIds.length > 50) {
    return notFound(res, 'Maximum 50 IDs per request');
  }

  const users = await prisma.user.findMany({
    where: { htpId: { in: htpIds.map(id => id.toUpperCase()) }, isActive: true, profileComplete: true },
    select: {
      htpId: true,
      email: true,
      profile: {
        select: { fullName: true, phone: true, userType: true, collegeName: true, department: true, yearOfStudy: true },
      },
    },
  });

  const results = users.map(u => ({
    htpId: u.htpId,
    name: u.profile?.fullName || '',
    email: u.email,
    phone: u.profile?.phone || '',
    college: u.profile?.collegeName || '',
    department: u.profile?.department || '',
    yearOfStudy: u.profile?.yearOfStudy?.replace('YEAR_', '') || '',
    userType: u.profile?.userType || '',
  }));

  return ok(res, { participants: results, found: results.length, requested: htpIds.length });
});

export default router;
