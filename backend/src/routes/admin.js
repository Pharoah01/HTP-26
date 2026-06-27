import { Router } from 'express';
import { authenticate, isAdmin, isSuperAdmin } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/admin.js';

const router = Router();

// All admin routes require at least ADMIN role for authentication
router.use(authenticate, isAdmin);

// ─── Read-only routes (ADMIN + SUPER_ADMIN) ─────────────────────────────────
router.get('/users', ctrl.listUsers);
router.get('/users/:id', validateUuidParams('id'), ctrl.getUser);
router.get('/incidents', ctrl.listIncidents);
router.get('/certificates', ctrl.listCertificates);
router.get('/notifications', ctrl.notifications);
router.get('/duplicates', ctrl.duplicateSuspects);

// ─── Read routes restricted to SUPER_ADMIN ───────────────────────────────────
router.get('/audit-logs', isSuperAdmin, ctrl.auditLogs);
router.get('/metrics', isSuperAdmin, ctrl.metrics);
router.get('/email-logs', isSuperAdmin, ctrl.emailLogs);

// ─── Write routes (SUPER_ADMIN only) ────────────────────────────────────────
router.patch('/users/:id/role', isSuperAdmin, validateUuidParams('id'),
  validate(z.object({ role: z.enum(['SUPER_ADMIN','ADMIN','OWASPHTP26','PARTICIPANT']) })),
  ctrl.assignRole
);
router.patch('/users/:id/deactivate', isSuperAdmin, validateUuidParams('id'), ctrl.deactivate);
router.patch('/users/:id/reactivate', isSuperAdmin, validateUuidParams('id'), ctrl.reactivate);

router.patch('/incidents/:id/resolve', isSuperAdmin, validateUuidParams('id'), ctrl.resolveIncident);

router.post('/certificates/generate', isSuperAdmin, ctrl.generateCertificates);
router.patch('/certificates/:id/revoke', isSuperAdmin, validateUuidParams('id'), ctrl.revokeCertificate);

router.post('/notifications/read', isSuperAdmin, ctrl.markNotificationsRead);

export default router;
