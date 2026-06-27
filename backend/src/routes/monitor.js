import { Router } from 'express';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import * as ctrl from '../controllers/monitor.js';

const router = Router();
router.use(authenticate, isSuperAdmin);

router.get('/overview',     ctrl.overview);
router.get('/participants', ctrl.participants);
router.get('/teams',        ctrl.teams);
router.get('/qr',           ctrl.qrMonitor);
router.get('/ops-activity', ctrl.opsActivity);
router.get('/analytics',    ctrl.analytics);
router.get('/export',       ctrl.exportData);

export default router;
