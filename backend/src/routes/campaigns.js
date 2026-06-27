import { Router } from 'express';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/campaigns.js';

const router = Router();

// Campaigns
router.get('/', authenticate, isSuperAdmin, ctrl.list);
router.post('/', authenticate, isSuperAdmin,
  validate(z.object({
    name: z.string().max(200).optional(),
    subject: z.string().min(1).max(500),
    body: z.string().min(1),
    filters: z.object({}).passthrough().optional(),
    scheduledAt: z.string().optional(),
  })),
  ctrl.create
);
router.patch('/:id', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.update);
router.delete('/:id', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.remove);
router.post('/:id/send', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.send);
router.post('/preview-recipients', authenticate, isSuperAdmin,
  validate(z.object({ filters: z.object({}).passthrough() })),
  ctrl.previewRecipients
);

// Templates
router.get('/templates', authenticate, isSuperAdmin, ctrl.listTemplates);
router.post('/templates', authenticate, isSuperAdmin,
  validate(z.object({
    name: z.string().min(1).max(200),
    subject: z.string().min(1).max(500),
    body: z.string().min(1),
    category: z.string().optional(),
  })),
  ctrl.createTemplate
);
router.patch('/templates/:id', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.updateTemplate);
router.delete('/templates/:id', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.deleteTemplate);

export default router;
