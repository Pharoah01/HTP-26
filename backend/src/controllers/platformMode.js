import { redis } from '../config/redis.js';
import { ok, fail, forbidden } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { logger } from '../utils/logger.js';
import { PLATFORM_KEYS } from '../middleware/platformMode.js';

/**
 * GET /platform/status
 * Public endpoint — returns current platform mode state.
 * No auth required so the frontend can check before rendering.
 */
export async function getStatus(req, res) {
  try {
    const [maintenanceRaw, freezeRaw, lockdownRaw] = await Promise.all([
      redis.get(PLATFORM_KEYS.maintenance),
      redis.get(PLATFORM_KEYS.registrationFreeze),
      redis.get(PLATFORM_KEYS.emergencyLockdown),
    ]);

    const maintenance = maintenanceRaw ? JSON.parse(maintenanceRaw) : { enabled: false };
    const registrationFreeze = freezeRaw ? JSON.parse(freezeRaw) : { enabled: false };
    const emergencyLockdown = lockdownRaw ? JSON.parse(lockdownRaw) : { enabled: false };

    return ok(res, {
      maintenance,
      registrationFreeze,
      emergencyLockdown,
    });
  } catch (err) {
    logger.error('Failed to get platform status', { error: err.message });
    return ok(res, {
      maintenance: { enabled: false },
      registrationFreeze: { enabled: false },
      emergencyLockdown: { enabled: false },
    });
  }
}

/**
 * GET /platform/status/full
 * SUPER_ADMIN only — includes session counts and last-updated metadata.
 */
export async function getFullStatus(req, res) {
  try {
    const [maintenanceRaw, freezeRaw, lockdownRaw] = await Promise.all([
      redis.get(PLATFORM_KEYS.maintenance),
      redis.get(PLATFORM_KEYS.registrationFreeze),
      redis.get(PLATFORM_KEYS.emergencyLockdown),
    ]);

    const maintenance = maintenanceRaw ? JSON.parse(maintenanceRaw) : { enabled: false };
    const registrationFreeze = freezeRaw ? JSON.parse(freezeRaw) : { enabled: false };
    const emergencyLockdown = lockdownRaw ? JSON.parse(lockdownRaw) : { enabled: false };

    // Active sessions count
    let activeSessions = 0;
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', 'htp:session:*', 'COUNT', 200);
      cursor = next;
      // Only count base session keys (not idle/abs sub-keys)
      activeSessions += keys.filter((k) => !k.includes(':idle:') && !k.includes(':abs:')).length;
    } while (cursor !== '0');

    // Online users (unique user sessions)
    const onlineUsers = activeSessions;

    return ok(res, {
      maintenance,
      registrationFreeze,
      emergencyLockdown,
      activeSessions,
      onlineUsers,
    });
  } catch (err) {
    logger.error('Failed to get full platform status', { error: err.message });
    return fail(res, 500, 'INTERNAL_ERROR', 'Failed to fetch platform status');
  }
}

/**
 * POST /platform/maintenance
 * SUPER_ADMIN only — enable or disable maintenance mode.
 */
export async function toggleMaintenance(req, res) {
  if (req.user.role !== 'SUPER_ADMIN') return forbidden(res);

  const { enabled, message, eta } = req.body;

  // Get previous state for audit
  const previousRaw = await redis.get(PLATFORM_KEYS.maintenance);
  const previousState = previousRaw ? JSON.parse(previousRaw) : { enabled: false };

  const newState = {
    enabled: Boolean(enabled),
    message: message || 'Platform under maintenance. Please check back later.',
    eta: eta || null,
    updatedBy: req.user.id,
    updatedAt: new Date().toISOString(),
  };

  if (enabled) {
    await redis.set(PLATFORM_KEYS.maintenance, JSON.stringify(newState));
  } else {
    await redis.del(PLATFORM_KEYS.maintenance);
    newState.enabled = false;
  }

  // Audit log
  await audit({
    actorId: req.user.id,
    action: enabled ? 'MAINTENANCE_ENABLED' : 'MAINTENANCE_DISABLED',
    resource: 'platform_mode',
    metadata: {
      mode: 'maintenance',
      previousState,
      newState,
      reason: req.body.reason || null,
    },
    req,
  });

  logger.warn(`Maintenance mode ${enabled ? 'ENABLED' : 'DISABLED'}`, {
    adminId: req.user.id,
    ip: req.ip,
    message: newState.message,
    eta: newState.eta,
  });

  return ok(res, { maintenance: newState }, `Maintenance mode ${enabled ? 'enabled' : 'disabled'}`);
}

/**
 * POST /platform/freeze
 * SUPER_ADMIN only — enable or disable registration freeze.
 */
export async function toggleRegistrationFreeze(req, res) {
  if (req.user.role !== 'SUPER_ADMIN') return forbidden(res);

  const { enabled, message } = req.body;

  const previousRaw = await redis.get(PLATFORM_KEYS.registrationFreeze);
  const previousState = previousRaw ? JSON.parse(previousRaw) : { enabled: false };

  const newState = {
    enabled: Boolean(enabled),
    message: message || 'Registrations are temporarily unavailable.',
    updatedBy: req.user.id,
    updatedAt: new Date().toISOString(),
  };

  if (enabled) {
    await redis.set(PLATFORM_KEYS.registrationFreeze, JSON.stringify(newState));
  } else {
    await redis.del(PLATFORM_KEYS.registrationFreeze);
    newState.enabled = false;
  }

  await audit({
    actorId: req.user.id,
    action: enabled ? 'REGISTRATION_FREEZE_ENABLED' : 'REGISTRATION_FREEZE_DISABLED',
    resource: 'platform_mode',
    metadata: {
      mode: 'registration_freeze',
      previousState,
      newState,
      reason: req.body.reason || null,
    },
    req,
  });

  logger.warn(`Registration freeze ${enabled ? 'ENABLED' : 'DISABLED'}`, {
    adminId: req.user.id,
    ip: req.ip,
  });

  return ok(res, { registrationFreeze: newState }, `Registration freeze ${enabled ? 'enabled' : 'disabled'}`);
}

/**
 * POST /platform/lockdown
 * SUPER_ADMIN only — enable or disable emergency lockdown.
 */
export async function toggleEmergencyLockdown(req, res) {
  if (req.user.role !== 'SUPER_ADMIN') return forbidden(res);

  const { enabled, message } = req.body;

  const previousRaw = await redis.get(PLATFORM_KEYS.emergencyLockdown);
  const previousState = previousRaw ? JSON.parse(previousRaw) : { enabled: false };

  const newState = {
    enabled: Boolean(enabled),
    message: message || 'Platform operations temporarily suspended.',
    updatedBy: req.user.id,
    updatedAt: new Date().toISOString(),
  };

  if (enabled) {
    await redis.set(PLATFORM_KEYS.emergencyLockdown, JSON.stringify(newState));
  } else {
    await redis.del(PLATFORM_KEYS.emergencyLockdown);
    newState.enabled = false;
  }

  await audit({
    actorId: req.user.id,
    action: enabled ? 'EMERGENCY_LOCKDOWN_ENABLED' : 'EMERGENCY_LOCKDOWN_DISABLED',
    resource: 'platform_mode',
    metadata: {
      mode: 'emergency_lockdown',
      previousState,
      newState,
      reason: req.body.reason || null,
    },
    req,
  });

  logger.warn(`Emergency lockdown ${enabled ? 'ENABLED' : 'DISABLED'}`, {
    adminId: req.user.id,
    ip: req.ip,
  });

  return ok(res, { emergencyLockdown: newState }, `Emergency lockdown ${enabled ? 'enabled' : 'disabled'}`);
}


// ─── Announcements (projector timer) ─────────────────────────────────────────

const ANNOUNCEMENT_KEY = 'htp:platform:announcement';

/**
 * GET /platform/announcement
 * Public — returns current live announcement (for timer projector screen).
 */
export async function getAnnouncement(req, res) {
  try {
    const message = await redis.get(ANNOUNCEMENT_KEY) || '';
    return ok(res, { message });
  } catch {
    return ok(res, { message: '' });
  }
}

/**
 * POST /platform/announcement
 * SUPER_ADMIN — set or clear the live announcement.
 * Send { message: "" } to clear.
 */
export async function setAnnouncement(req, res) {
  const { message } = req.body;
  if (message) {
    await redis.set(ANNOUNCEMENT_KEY, message);
  } else {
    await redis.del(ANNOUNCEMENT_KEY);
  }
  logger.info('Announcement updated', { message: message || '(cleared)', by: req.user.id });
  return ok(res, { message }, message ? 'Announcement set' : 'Announcement cleared');
}
