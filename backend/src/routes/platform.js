import { Router } from 'express';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/platformMode.js';

const router = Router();

// ─── Public (no auth required) ───────────────────────────────────────────────
router.get('/status', ctrl.getStatus);

// ─── SUPER_ADMIN Only ────────────────────────────────────────────────────────
router.get('/status/full', authenticate, isSuperAdmin, ctrl.getFullStatus);

router.post('/maintenance',
  authenticate,
  isSuperAdmin,
  validate(z.object({
    enabled: z.boolean(),
    message: z.string().max(500).optional(),
    eta: z.string().optional(),
    reason: z.string().max(500).optional(),
  })),
  ctrl.toggleMaintenance
);

router.post('/freeze',
  authenticate,
  isSuperAdmin,
  validate(z.object({
    enabled: z.boolean(),
    message: z.string().max(500).optional(),
    reason: z.string().max(500).optional(),
  })),
  ctrl.toggleRegistrationFreeze
);

router.post('/lockdown',
  authenticate,
  isSuperAdmin,
  validate(z.object({
    enabled: z.boolean(),
    message: z.string().max(500).optional(),
    reason: z.string().max(500).optional(),
  })),
  ctrl.toggleEmergencyLockdown
);

// ─── Announcements (for projector timer) ─────────────────────────────────────
router.get('/announcement', ctrl.getAnnouncement);
router.post('/announcement',
  authenticate,
  isSuperAdmin,
  validate(z.object({ message: z.string().max(200) })),
  ctrl.setAnnouncement
);

export default router;
