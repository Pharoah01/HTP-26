import { Router } from 'express';
import { authenticate, isAdmin, isSuperAdmin } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import multer from 'multer';
import * as ctrl from '../controllers/hackathon.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// Public: download consent template (no auth required)
router.get('/template/:eventId', ctrl.downloadTemplate);

// Admin: download submitted consent file
// MUST be before /consent/:teamId/:eventId to avoid route collision
router.get('/consent/download/:id', validateUuidParams('id'), (req, res, next) => {
  
  if (!req.headers.authorization && req.query.token) {
    req.headers.authorization = `Bearer ${req.query.token}`;
  }
  next();
}, authenticate, isAdmin, ctrl.downloadConsent);

// Participant: upload consent form (team leader)
router.post('/consent/upload', authenticate, upload.single('file'), ctrl.uploadConsent);

// Admin: list all consents
router.get('/consents', authenticate, isAdmin, ctrl.listConsents);

// Admin: review consent (approve/reject)
router.patch('/consent/:id/review', authenticate, isSuperAdmin, validateUuidParams('id'),
  validate(z.object({
    action: z.enum(['approve', 'reject']),
    notes: z.string().max(1000).optional(),
    rejectionReason: z.string().max(500).optional(),
  })),
  ctrl.reviewConsent
);

// Admin: eligibility dashboard
router.get('/eligibility/:eventId', authenticate, isAdmin, validateUuidParams('eventId'), ctrl.eligibilityDashboard);

// Admin: upload consent template
router.post('/template/upload', authenticate, isSuperAdmin, upload.single('file'), ctrl.uploadTemplate);

// Participant: get consent status (parameterized — must be last among /consent/* GETs)
router.get('/consent/:teamId/:eventId', authenticate, ctrl.getConsentStatus);

export default router;
