import { verifyAccessToken } from '../utils/jwt.js';
import { prisma } from '../config/db.js';
import { unauthorized, forbidden } from '../utils/response.js';
import { validateSession, touchSession } from '../controllers/auth.js';

// Attach user to req if valid JWT present
// Also accepts token via ?token= query param for SSE connections
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    const queryToken = req.path.startsWith('/') && req.query.token;
    const raw = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : queryToken;
    if (!raw) return unauthorized(res);

    const payload = verifyAccessToken(raw);

    // Backend-enforced session validation via Redis
    if (payload.sid) {
      const sessionState = await validateSession(payload.sid);
      if (!sessionState.valid) {
        return unauthorized(res, `Session expired (${sessionState.reason})`);
      }

      // Touch idle timer — this API call counts as activity
      await touchSession(payload.sid, payload.role);
      req.sessionId = payload.sid;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, htpId: true, email: true, role: true, isActive: true, profileComplete: true, profile: { select: { fullName: true } } },
    });

    if (!user || !user.isActive) return unauthorized(res, 'Account not found or deactivated');

    req.user = user;
    next();
  } catch {
    return unauthorized(res, 'Invalid or expired token');
  }
}

// Require specific roles
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return unauthorized(res);
    if (!roles.includes(req.user.role)) return forbidden(res);
    next();
  };
}

// Require profile to be complete
export function requireProfile(req, res, next) {
  if (!req.user?.profileComplete) {
    return forbidden(res, 'Profile completion required');
  }
  next();
}

// Shorthand role guards
export const isSuperAdmin = requireRole('SUPER_ADMIN');
export const isAdmin = requireRole('SUPER_ADMIN', 'ADMIN');
export const isOps = requireRole('SUPER_ADMIN', 'ADMIN', 'OWASPHTP26');
export const isParticipant = requireRole('SUPER_ADMIN', 'ADMIN', 'PARTICIPANT');
