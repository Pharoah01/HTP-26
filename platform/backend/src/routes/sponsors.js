import { Router } from 'express';
import { authenticate, isAdmin, isSuperAdmin } from '../middleware/auth.js';
import { validateUuidParams } from '../middleware/validate.js';
import * as ctrl from '../controllers/sponsors.js';

const router = Router();

// Public
router.get('/', ctrl.listPublic);

// Super Admin only
router.get('/admin', authenticate, isSuperAdmin, ctrl.listAll);
router.post('/admin', authenticate, isSuperAdmin, ctrl.create);
router.patch('/admin/:id', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.update);
router.delete('/admin/:id', authenticate, isSuperAdmin, validateUuidParams('id'), ctrl.remove);

export default router;
