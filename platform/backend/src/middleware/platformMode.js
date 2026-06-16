import { redis } from '../config/redis.js';
import { fail } from '../utils/response.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { logger } from '../utils/logger.js';

// Redis keys for platform operational modes
export const PLATFORM_KEYS = {
  maintenance: 'htp:platform:maintenance',
  registrationFreeze: 'htp:platform:registration_freeze',
  emergencyLockdown: 'htp:platform:emergency_lockdown',
};

/**
 * Parse stored JSON from Redis safely.
 */
async function getModeState(key) {
  try {
    const raw = await redis.get(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed.enabled ? parsed : null;
  } catch (err) {
    logger.error('Failed to parse platform mode state', { key, error: err.message });
    return null;
  }
}

/**
 * Actions considered "write" operations during registration freeze / lockdown.
 */
function isWriteMethod(method) {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

/**
 * Paths that are always allowed regardless of platform mode.
 * Auth routes must always work so users can authenticate.
 * Health check must always respond.
 * Platform status endpoint is public.
 */
const ALWAYS_ALLOWED_PREFIXES = [
  '/api/v1/auth',
  '/health',
  '/api/v1/platform',
  '/api/v1/hackathon/template',
  '/api/v1/hackathon/consent/download',
];

function isAlwaysAllowed(path) {
  return ALWAYS_ALLOWED_PREFIXES.some((p) => path.startsWith(p));
}

/**
 * Extract role from JWT without requiring full auth middleware.
 * This does a lightweight decode — if the token is invalid or missing,
 * role will be null (which means the user is treated as non-SUPER_ADMIN).
 */
function extractRoleFromRequest(req) {
  try {
    // Check if authenticate middleware already ran (e.g. if route placed after auth)
    if (req.user?.role) return req.user.role;

    const authHeader = req.headers.authorization;
    const raw = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!raw) return null;

    const payload = verifyAccessToken(raw);
    return payload.role || null;
  } catch {
    return null;
  }
}

/**
 * Main platform mode middleware.
 * 
 * Priority order:
 * 1. SUPER_ADMIN always bypasses — no restrictions ever.
 * 2. Maintenance mode — blocks ALL non-SUPER_ADMIN requests (503).
 * 3. Emergency lockdown — blocks all write operations for non-SUPER_ADMIN (503).
 * 4. Registration freeze — blocks write operations for non-SUPER_ADMIN (503).
 */
export async function checkPlatformMode(req, res, next) {
  // Always allow essential paths (auth, health, platform status)
  if (isAlwaysAllowed(req.path)) return next();

  // Extract role from JWT — SUPER_ADMIN is NEVER restricted
  const role = extractRoleFromRequest(req);
  if (role === 'SUPER_ADMIN') return next();

  try {
    // --- Mode 1: Maintenance Mode (total block) ---
    const maintenance = await getModeState(PLATFORM_KEYS.maintenance);
    if (maintenance) {
      return fail(res, 503, 'MAINTENANCE_MODE', maintenance.message || 'Platform under maintenance', {
        mode: 'maintenance',
        message: maintenance.message,
        eta: maintenance.eta || null,
      });
    }

    // --- Mode 2: Emergency Lockdown (read-only for all non-SUPER_ADMIN) ---
    const lockdown = await getModeState(PLATFORM_KEYS.emergencyLockdown);
    if (lockdown) {
      if (isWriteMethod(req.method)) {
        return fail(res, 503, 'EMERGENCY_LOCKDOWN', lockdown.message || 'Platform operations temporarily suspended', {
          mode: 'lockdown',
          message: lockdown.message,
        });
      }
      // GET requests pass through (read-only access)
    }

    // --- Mode 3: Registration Freeze (blocks write operations) ---
    const freeze = await getModeState(PLATFORM_KEYS.registrationFreeze);
    if (freeze) {
      if (isWriteMethod(req.method)) {
        return fail(res, 503, 'REGISTRATION_FREEZE', freeze.message || 'Registrations temporarily unavailable', {
          mode: 'freeze',
          message: freeze.message,
        });
      }
      // GET requests pass through (browsing allowed)
    }

    next();
  } catch (err) {
    // If Redis is down, fail open (don't block all requests)
    logger.error('Platform mode check failed', { error: err.message });
    next();
  }
}
