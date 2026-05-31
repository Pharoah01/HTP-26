import { Router } from 'express';
import { authenticate, isAdmin, isSuperAdmin } from '../middleware/auth.js';
import { validate, validateUuidParams } from '../middleware/validate.js';
import { z } from 'zod';
import * as ctrl from '../controllers/rsvp.js';

const router = Router();

// Participant: respond to RSVP
router.post('/respond', authenticate,
  validate(z.object({
    registrationId: z.string().uuid(),
    response: z.enum(['confirmed', 'declined']),
    absentMembers: z.array(z.string().uuid()).optional(),
  })),
  ctrl.respondRsvp
);

// Admin: trigger RSVP round for an event
router.post('/trigger', authenticate, isSuperAdmin,
  validate(z.object({
    eventId: z.string().uuid(),
    round: z.number().int().min(1).max(2),
  })),
  ctrl.triggerRsvpRound
);

// Admin: get RSVP metrics for an event
router.get('/metrics/:eventId', authenticate, isAdmin, validateUuidParams('eventId'), ctrl.rsvpMetrics);

// Admin: promote from waitlist manually
router.post('/promote', authenticate, isSuperAdmin,
  validate(z.object({
    eventId: z.string().uuid(),
    count: z.number().int().min(1).max(100).optional(),
  })),
  ctrl.promoteWaitlist
);

// Admin: force status change
router.post('/force-status', authenticate, isSuperAdmin,
  validate(z.object({
    registrationId: z.string().uuid(),
    newStatus: z.enum([
      'PENDING', 'CONFIRMED', 'WAITLISTED', 'CANCELLED', 'REJECTED',
      'RSVP_PENDING', 'RSVP_CONFIRMED', 'RSVP_DECLINED',
      'FINAL_PENDING', 'FINAL_CONFIRMED', 'FINAL_DECLINED',
      'CHECKED_IN', 'ATTENDED', 'NO_SHOW',
    ]),
  })),
  ctrl.forceStatus
);

// Admin: export registrations as CSV
router.get('/export/:eventId', authenticate, isAdmin, validateUuidParams('eventId'), ctrl.exportCsv);

// Admin: send reminders to non-responsive participants
router.post('/reminders', authenticate, isSuperAdmin,
  validate(z.object({
    eventId: z.string().uuid(),
    round: z.number().int().min(1).max(2),
  })),
  ctrl.sendReminders
);

// Admin: extend RSVP deadline
router.post('/extend-deadline', authenticate, isSuperAdmin,
  validate(z.object({
    eventId: z.string().uuid(),
    round: z.number().int().min(1).max(2),
    newDeadline: z.string(),
  })),
  ctrl.extendDeadline
);

// Admin: pause/resume registrations
router.post('/toggle-pause', authenticate, isSuperAdmin,
  validate(z.object({ eventId: z.string().uuid() })),
  ctrl.toggleRegistrationPause
);

// Admin: close waitlist (reject remaining waitlisted)
router.post('/close-waitlist', authenticate, isSuperAdmin,
  validate(z.object({ eventId: z.string().uuid() })),
  ctrl.closeWaitlist
);

export default router;
