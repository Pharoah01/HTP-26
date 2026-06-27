import { Router } from 'express';
import { authenticate, isAdmin, isSuperAdmin, isOps } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/replacements.js';

const router = Router();

router.post('/', authenticate, isOps,
  validate(z.object({
    eventId: z.string().uuid(),
    originalUserId: z.string().uuid(),
    replacementEmail: z.string().email().optional(),
    reason: z.string().max(1000).optional(),
  })),
  ctrl.request
);
router.get('/admin', authenticate, isAdmin, ctrl.listAll);
router.patch('/admin/:id/approve', authenticate, isSuperAdmin, validateUuidParams('id'),
  validate(z.object({ replacementEmail: z.string().email().optional() })),
  ctrl.approve
);
router.patch('/admin/:id/reject', authenticate, isSuperAdmin, validateUuidParams('id'),
  validate(z.object({ reason: z.string().max(500).optional() })),
  ctrl.reject
);
router.post('/ops/:id/checkin', authenticate, isOps, validateUuidParams('id'), ctrl.checkin);

export default router;
