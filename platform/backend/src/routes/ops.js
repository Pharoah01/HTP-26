import { Router } from 'express';
import { authenticate, isOps } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/ops.js';

const router = Router();

router.use(authenticate, isOps);

router.get('/dashboard/:eventId', validateUuidParams('eventId'), ctrl.dashboard);
router.get('/participants/lookup', ctrl.lookup);
router.get('/my-activity', ctrl.myActivity);
router.post('/incidents',
  validate(z.object({
    title: z.string().min(3).max(200),
    description: z.string().max(2000),
    severity: z.enum(['LOW','MEDIUM','HIGH','CRITICAL']).default('LOW'),
    eventId: z.string().uuid().optional(),
  })),
  ctrl.createIncident
);

router.post('/walk-in',
  validate(z.object({
    userId: z.string().uuid(),
    eventId: z.string().uuid(),
  })),
  ctrl.walkInRegister
);

export default router;
