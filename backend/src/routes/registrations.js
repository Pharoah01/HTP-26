import { Router } from 'express';
import { authenticate, isAdmin, isSuperAdmin, requireProfile } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/registrations.js';

const router = Router();

const registerSchema = z.object({
  eventId: z.string().uuid(),
  teamId: z.string().uuid().optional(),
});

router.post('/', authenticate, requireProfile, validate(registerSchema), ctrl.register);
router.get('/me', authenticate, ctrl.myRegistrations);
router.delete('/:id', authenticate, validateUuidParams('id'), ctrl.cancel);
router.get('/capacity/:eventId', validateUuidParams('eventId'), ctrl.capacityInfo);

router.get('/admin', authenticate, isAdmin, ctrl.listAll);
router.patch('/admin/:id/status', authenticate, isSuperAdmin, validateUuidParams('id'),
  validate(z.object({ status: z.enum(['REGISTERED','CONFIRMED','REJECTED','WAITLISTED']) })),
  ctrl.updateStatus
);
router.post('/admin/bulk-confirm', authenticate, isSuperAdmin,
  validate(z.object({ eventId: z.string().uuid() })),
  ctrl.bulkConfirm
);

export default router;
