import { Router } from 'express';
import { authenticate, requireProfile } from '../middleware/auth.js';
import { validate, validateUuidParams, htpIdSchema } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/teams.js';

const router = Router();

router.post('/', authenticate, requireProfile,
  validate(z.object({ name: z.string().min(2).max(80), eventId: z.string().uuid() })),
  ctrl.create
);
router.get('/me', authenticate, ctrl.myTeam);
router.get('/invites/me', authenticate, ctrl.myInvites);
router.post('/join', authenticate, requireProfile,
  validate(z.object({ inviteCode: z.string().uuid() })),
  ctrl.join
);
router.post('/:id/invite', authenticate, validateUuidParams('id'),
  validate(z.object({ receiverHtpId: htpIdSchema })),
  ctrl.invite
);
router.post('/invites/:id/respond', authenticate, validateUuidParams('id'),
  validate(z.object({ accept: z.boolean() })),
  ctrl.respondInvite
);
router.delete('/:id/members/:userId', authenticate, validateUuidParams('id', 'userId'), ctrl.removeMember);
router.post('/:id/leave', authenticate, validateUuidParams('id'), ctrl.leaveTeam);
router.patch('/:id/rename', authenticate, validateUuidParams('id'),
  validate(z.object({ name: z.string().min(2).max(80) })),
  ctrl.rename
);
router.delete('/:id', authenticate, validateUuidParams('id'), ctrl.dissolve);

export default router;
