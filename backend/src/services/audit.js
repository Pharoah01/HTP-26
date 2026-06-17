import { prisma } from '../config/db.js';
import { logger } from '../utils/logger.js';

export async function audit(params) {
  const { actorId, targetUserId, action, resource, resourceId, metadata, req } = params;
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actorId || null,
        targetUserId: targetUserId || null,
        action,
        resource,
        resourceId: resourceId || null,
        metadata: metadata || null,
        ipAddress: req?.ip || null,
        userAgent: req?.headers?.['user-agent'] || null,
      },
    });
  } catch (err) {
    // Audit failures must not break the main flow
    logger.error('Audit log failed', { error: err.message, action, resource });
  }
}
