import { Router } from 'express';
import { authenticate, isSuperAdmin, isOps } from '../middleware/auth.js';
import { qrScanRateLimiter } from '../middleware/rateLimiter.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/qr.js';

const router = Router();

// --- Participant endpoints ---

// Individual QR - participant fetches their own QR for an event
router.get('/me/:eventId',
  authenticate,
  validateUuidParams('eventId'),
  ctrl.getMyQr
);

// Team QR - any team member can fetch the team QR for their event
router.get('/team/:teamId/:eventId',
  authenticate,
  validateUuidParams('teamId', 'eventId'),
  ctrl.getTeamQr
);

// Regenerate individual QR — SUPER_ADMIN only
router.post('/regenerate/:eventId',
  authenticate,
  isSuperAdmin,
  validateUuidParams('eventId'),
  ctrl.regenerate
);

// --- OPS endpoints ---

// Scan QR - handles both individual and team QR tokens
router.post('/scan',
  authenticate,
  isOps,
  qrScanRateLimiter,
  validate(z.object({
    token: z.string().min(10),
    eventId: z.string().uuid(),
    deskId: z.string().max(50).optional(), // optional desk identifier for multi-desk ops
  })),
  ctrl.scan
);

// --- Admin endpoints ---

// Revoke any QR token — SUPER_ADMIN only
router.post('/revoke/:tokenId',
  authenticate,
  isSuperAdmin,
  validateUuidParams('tokenId'),
  validate(z.object({ reason: z.string().max(500).optional() })),
  ctrl.revoke
);

export default router;
