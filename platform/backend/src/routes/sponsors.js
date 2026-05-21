import { Router } from 'express';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { validateUuidParams } from '../middleware/validate.js';
import * as ctrl from '../controllers/sponsors.js';

const router = Router();

// Public
router.get('/', ctrl.listPublic);

// Admin
router.get('/admin', authenticate, isAdmin, ctrl.listAll);
router.post('/admin', authenticate, isAdmin, ctrl.create);
router.patch('/admin/:id', authenticate, isAdmin, validateUuidParams('id'), ctrl.update);
router.delete('/admin/:id', authenticate, isAdmin, validateUuidParams('id'), ctrl.remove);

export default router;
