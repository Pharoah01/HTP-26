import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import * as ctrl from '../controllers/certificates.js';

const router = Router();

router.get('/me', authenticate, ctrl.myCertificates);
router.get('/verify/:certNumber', ctrl.verify); // public

export default router;
