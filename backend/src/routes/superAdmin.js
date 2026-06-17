import { Router } from 'express';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { z } from 'zod';
import * as resetCtrl from '../controllers/reset.js';
import * as superCtrl from '../controllers/superAdmin.js';

const router = Router();

// All routes require SUPER_ADMIN
router.use(authenticate, isSuperAdmin);

// ─── Platform Reset (destructive) ────────────────────────────────────────────
router.post('/reset',
  validate(z.object({
    type: z.enum(['PARTICIPANT_RESET', 'OPERATIONAL_RESET', 'FULL_EVENT_RESET']),
    confirmPhrase: z.string(),
  })),
  resetCtrl.executeReset
);

// ─── Platform Health & Diagnostics ───────────────────────────────────────────
router.get('/health', superCtrl.platformHealth);

// ─── Force Logout All Users ──────────────────────────────────────────────────
router.post('/force-logout',
  validate(z.object({ confirmPhrase: z.string() })),
  superCtrl.forceLogoutAll
);

// ─── Cache Purge ─────────────────────────────────────────────────────────────
router.post('/cache-purge',
  validate(z.object({ confirmPhrase: z.string() })),
  superCtrl.cachePurge
);

// ─── RBAC Management ─────────────────────────────────────────────────────────
router.get('/roles', superCtrl.listRoles);

// ─── Notification Reset (separate from platform reset) ───────────────────────
router.post('/notifications/reset',
  validate(z.object({ confirmPhrase: z.string() })),
  superCtrl.resetNotifications
);

// ─── System Audit Logs (all, unfiltered) ─────────────────────────────────────
router.get('/audit-logs', superCtrl.fullAuditLogs);

export default router;
