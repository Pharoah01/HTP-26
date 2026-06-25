import { prisma } from '../config/db.js';
import { logger, modsLogger, superAdminLogger } from '../utils/logger.js';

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

    // Write to role-specific logs
    const logEntry = { actorId, action, resource, resourceId, metadata, ip: req?.ip };
    const role = req?.user?.role;
    if (role === 'OWASPHTP26') {
      modsLogger.info('MOD_ACTION', { ...logEntry, actorName: req.user.profile?.fullName || req.user.htpId });
    } else if (role === 'SUPER_ADMIN') {
      superAdminLogger.info('SUPER_ADMIN_ACTION', { ...logEntry, actorName: req.user.profile?.fullName || req.user.htpId });
    } else if (role === 'ADMIN') {
      superAdminLogger.info('ADMIN_ACTION', { ...logEntry, actorName: req.user.profile?.fullName || req.user.htpId });
    }
  } catch (err) {
    // Audit failures must not break the main flow
    logger.error('Audit log failed', { error: err.message, action, resource });
  }
}
