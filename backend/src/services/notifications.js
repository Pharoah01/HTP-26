import { prisma } from '../config/db.js';
import { publish, CHANNELS } from './eventBus.js';
import { logger } from '../utils/logger.js';

/**
 * Create a notification and push it via SSE to relevant subscribers.
 *
 * Scope hierarchy:
 *   OPS         → visible to OWASPHTP26, ADMIN, SUPER_ADMIN
 *   ADMIN       → visible to ADMIN, SUPER_ADMIN
 *   SUPER_ADMIN → visible to SUPER_ADMIN only
 *   GLOBAL      → visible to all privileged roles
 */
export async function notify({ scope, category, priority = 'normal', title, message, metadata = null, recipientId = null }) {
  try {
    const notification = await prisma.notification.create({
      data: { scope, category, priority, title, message, metadata, recipientId },
    });

    // Push via SSE platform channel (subscribers filter by role client-side)
    await publish(CHANNELS.platform(), {
      type: 'notification',
      notification: { id: notification.id, scope, category, priority, title, message, createdAt: notification.createdAt },
    });

    return notification;
  } catch (err) {
    logger.error('Notification creation failed', { error: err.message, scope, title });
    return null;
  }
}

// ─── Convenience helpers ──────────────────────────────────────────────────────

export function notifyOps(title, message, category = 'attendance', metadata = null) {
  return notify({ scope: 'OPS', category, title, message, metadata });
}

export function notifyAdmin(title, message, category = 'registration', metadata = null) {
  return notify({ scope: 'ADMIN', category, title, message, metadata });
}

export function notifySuperAdmin(title, message, category = 'security', metadata = null) {
  return notify({ scope: 'SUPER_ADMIN', category, title, message, metadata });
}

export function notifyGlobal(title, message, category = 'incident', priority = 'high', metadata = null) {
  return notify({ scope: 'GLOBAL', category, priority, title, message, metadata });
}

// ─── Participant notifications (targeted to specific user) ────────────────────

export function notifyParticipant(userId, title, message, category = 'registration', metadata = null) {
  return notify({ scope: 'PARTICIPANT', category, title, message, metadata, recipientId: userId });
}
