import { Router } from 'express';
import { authenticate, isSuperAdmin, isOps } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/attendance.js';

const router = Router();

router.get('/me', authenticate, ctrl.myAttendance);

router.get('/ops/:eventId', authenticate, isOps, validateUuidParams('eventId'), ctrl.eventAttendance);
router.post('/ops/mark', authenticate, isOps,
  validate(z.object({ registrationId: z.string().uuid(), status: z.enum(['PRESENT','ABSENT']) })),
  ctrl.mark
);
router.post('/ops/team-mark', authenticate, isOps,
  validate(z.object({
    eventId: z.string().uuid(),
    members: z.array(z.object({ registrationId: z.string().uuid(), present: z.boolean() })).min(1),
  })),
  ctrl.markTeamMembers
);
router.post('/ops/wristband/:attendanceId', authenticate, isOps, validateUuidParams('attendanceId'), ctrl.markWristband);
router.post('/ops/badge/:attendanceId', authenticate, isOps, validateUuidParams('attendanceId'), ctrl.markBadge);

router.patch('/admin/:id/override', authenticate, isSuperAdmin, validateUuidParams('id'),
  validate(z.object({ status: z.enum(['PRESENT','ABSENT','EXCUSED']), reason: z.string().max(500) })),
  ctrl.override
);
router.patch('/admin/:eventId/lock', authenticate, isSuperAdmin, validateUuidParams('eventId'), ctrl.lockEvent);

export default router;
