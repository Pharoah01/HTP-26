import { Router } from 'express';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/admin.js';

const router = Router();

router.use(authenticate, isAdmin);

router.get('/users', ctrl.listUsers);
router.get('/users/:id', validateUuidParams('id'), ctrl.getUser);
router.patch('/users/:id/role', validateUuidParams('id'),
  validate(z.object({ role: z.enum(['SUPER_ADMIN','ADMIN','OWASPHTP26','PARTICIPANT']) })),
  ctrl.assignRole
);
router.patch('/users/:id/deactivate', validateUuidParams('id'), ctrl.deactivate);
router.patch('/users/:id/reactivate', validateUuidParams('id'), ctrl.reactivate);

router.get('/audit-logs', ctrl.auditLogs);
router.get('/metrics', ctrl.metrics);

router.get('/incidents', ctrl.listIncidents);
router.patch('/incidents/:id/resolve', validateUuidParams('id'), ctrl.resolveIncident);

router.post('/certificates/generate', ctrl.generateCertificates);
router.patch('/certificates/:id/revoke', validateUuidParams('id'), ctrl.revokeCertificate);
router.get('/certificates', ctrl.listCertificates);

router.get('/email-logs', ctrl.emailLogs);

router.get('/notifications', ctrl.notifications);
router.post('/notifications/read', ctrl.markNotificationsRead);
router.get('/duplicates', ctrl.duplicateSuspects);

export default router;
