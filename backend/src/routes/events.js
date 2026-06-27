import { Router } from 'express';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/events.js';

const router = Router();

const eventSchema = z.object({
  slug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  name: z.string().min(2).max(120),
  description: z.string().max(2000),
  day: z.enum(['DAY1','DAY2','DAY3','DAY4','DAY5']),
  date: z.string().datetime(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  venue: z.string().max(200),
  format: z.enum(['INDIVIDUAL','TEAM']),
  capacity: z.number().int().min(1),
  teamMinSize: z.number().int().min(1).optional(),
  teamMaxSize: z.number().int().min(1).optional(),
  rules: z.array(z.any()).optional(),
  tags: z.array(z.string()).optional(),
});

// Public — list and detail by UUID (slug kept internal)
router.get('/', ctrl.list);
router.get('/:id', validateUuidParams('id'), ctrl.detailById);
// Legacy slug lookup (kept for backward compat, admin use)
router.get('/slug/:slug', ctrl.detail);

// Admin — :id must be UUID (write ops require SUPER_ADMIN)
router.post('/', authenticate, isSuperAdmin, validate(eventSchema), ctrl.create);
router.patch('/:id', authenticate, isSuperAdmin, validateUuidParams('id'), validate(eventSchema.partial()), ctrl.update);
router.delete('/:id', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.remove);
router.patch('/:id/lock', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.toggleLock);
router.patch('/:id/open', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.toggleOpen);

export default router;
