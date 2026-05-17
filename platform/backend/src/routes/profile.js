import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { z } from 'zod';
import * as profileController from '../controllers/profile.js';

const router = Router();

const YEAR_OF_STUDY = z.enum(['YEAR_I', 'YEAR_II', 'YEAR_III', 'YEAR_IV']);

const studentSchema = z.object({
  fullName: z.string().min(2).max(100),
  phone: z.string().regex(/^\+?[0-9]{7,15}$/).optional(),
  city: z.string().max(100).optional(),
  userType: z.literal('STUDENT'),
  yearOfStudy: YEAR_OF_STUDY,
  department: z.string().max(100),
  collegeName: z.string().max(200),
});

const professionalSchema = z.object({
  fullName: z.string().min(2).max(100),
  phone: z.string().regex(/^\+?[0-9]{7,15}$/).optional(),
  city: z.string().max(100).optional(),
  userType: z.literal('PROFESSIONAL'),
  designation: z.string().max(100),
  organization: z.string().max(200),
});

const profileSchema = z.discriminatedUnion('userType', [studentSchema, professionalSchema]);

const updateSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  phone: z.string().regex(/^\+?[0-9]{7,15}$/).optional(),
  city: z.string().max(100).optional(),
  yearOfStudy: YEAR_OF_STUDY.optional(),
  department: z.string().max(100).optional(),
  collegeName: z.string().max(200).optional(),
  designation: z.string().max(100).optional(),
  organization: z.string().max(200).optional(),
});

router.post('/complete', authenticate, validate(profileSchema), profileController.complete);
router.get('/', authenticate, profileController.get);
router.patch('/', authenticate, validate(updateSchema), profileController.update);

export default router;
