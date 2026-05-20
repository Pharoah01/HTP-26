import { prisma } from '../config/db.js';
import { redis, KEYS, SESSION_POLICY } from '../config/redis.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { ok, unauthorized, fail } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { randomUUID } from 'crypto';

// ─── Cookie config ────────────────────────────────────────────────────────────
const isCrossOrigin = process.env.FRONTEND_URL &&
  !process.env.FRONTEND_URL.includes('localhost');

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || isCrossOrigin,
  sameSite: isCrossOrigin ? 'none' : 'strict',
  maxAge: 24 * 60 * 60 * 1000, // 24 hours max (role policy enforces tighter)
  path: '/api/v1/auth',
};

function clearRefreshCookie(res) {
  res.clearCookie('refresh_token', {
    path: '/api/v1/auth',
    secure: process.env.NODE_ENV === 'production' || isCrossOrigin,
    sameSite: isCrossOrigin ? 'none' : 'strict',
  });
}

// ─── Session helpers ──────────────────────────────────────────────────────────

function getPolicy(role) {
  return SESSION_POLICY[role] || SESSION_POLICY.PARTICIPANT;
}

async function createSession(userId, role, req) {
  const sessionId = randomUUID();
  const policy = getPolicy(role);
  const now = Date.now();

  const accessToken = signAccessToken({ sub: userId, role, sid: sessionId });
  const refreshToken = signRefreshToken({ sub: userId, sid: sessionId });

  // Persist session in DB
  await prisma.session.create({
    data: {
      id: sessionId,
      userId,
      refreshToken,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      expiresAt: new Date(now + policy.absolute * 1000),
    },
  });

  // Redis: session state (userId for fast auth lookup)
  await redis.setex(KEYS.session(sessionId), policy.absolute, userId);
  // Redis: idle timeout (sliding — refreshed on activity)
  await redis.setex(KEYS.sessionIdle(sessionId), policy.idle, '1');
  // Redis: absolute expiry (fixed — never refreshed)
  await redis.setex(KEYS.sessionAbsolute(sessionId), policy.absolute, '1');

  return { sessionId, accessToken, refreshToken };
}

async function revokeSession(sessionId) {
  await prisma.session.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  }).catch(() => {});
  await redis.del(KEYS.session(sessionId));
  await redis.del(KEYS.sessionIdle(sessionId));
  await redis.del(KEYS.sessionAbsolute(sessionId));
}

// Refresh the idle timer (called on every authenticated API request)
export async function touchSession(sessionId, role) {
  const policy = getPolicy(role);
  // Only refresh idle — absolute stays fixed
  await redis.expire(KEYS.sessionIdle(sessionId), policy.idle);
}

// ─── Validate session (called by auth middleware) ─────────────────────────────

export async function validateSession(sessionId) {
  // Check absolute expiry first (cheapest — single Redis GET)
  const absValid = await redis.exists(KEYS.sessionAbsolute(sessionId));
  if (!absValid) return { valid: false, reason: 'absolute_expired' };

  // Check idle timeout
  const idleValid = await redis.exists(KEYS.sessionIdle(sessionId));
  if (!idleValid) return { valid: false, reason: 'idle_expired' };

  // Check session exists (not revoked)
  const sessionUserId = await redis.get(KEYS.session(sessionId));
  if (!sessionUserId) return { valid: false, reason: 'revoked' };

  return { valid: true, userId: sessionUserId };
}

// ─── Google OAuth callback ────────────────────────────────────────────────────

export async function googleCallback(req, res) {
  const user = req.user;
  const { accessToken, refreshToken } = await createSession(user.id, user.role, req);

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), lastLoginIp: req.ip },
  });

  await audit({ actorId: user.id, action: 'LOGIN', resource: 'session', resourceId: user.id, metadata: { ip: req.ip, userAgent: req.headers['user-agent'] }, req });

  res.cookie('refresh_token', refreshToken, COOKIE_OPTS);
  res.redirect(`${process.env.FRONTEND_URL}/auth/callback?token=${accessToken}`);
}

// ─── Refresh (rotating refresh token) ─────────────────────────────────────────

export async function refresh(req, res) {
  const token = req.signedCookies?.refresh_token || req.cookies?.refresh_token;
  if (!token) return unauthorized(res, 'No refresh token');

  try {
    const payload = verifyRefreshToken(token);
    const sessionId = payload.sid;

    // Validate session state in Redis
    const sessionState = await validateSession(sessionId);
    if (!sessionState.valid) {
      clearRefreshCookie(res);
      return unauthorized(res, `Session ${sessionState.reason}`);
    }

    // DB validation: check token matches and not revoked
    const session = await prisma.session.findUnique({ where: { id: sessionId } });
    if (!session || session.revokedAt || session.refreshToken !== token) {
      // Possible token reuse attack — revoke entire session
      if (session && !session.revokedAt) {
        await revokeSession(sessionId);
        await audit({ actorId: session.userId, action: 'LOGOUT', resource: 'session', resourceId: sessionId, metadata: { reason: 'refresh_token_reuse_detected' }, req });
      }
      clearRefreshCookie(res);
      return unauthorized(res, 'Invalid session');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, isActive: true },
    });
    if (!user?.isActive) {
      await revokeSession(sessionId);
      clearRefreshCookie(res);
      return unauthorized(res, 'Account deactivated');
    }

    // ── Rotate refresh token ──────────────────────────────────────────────
    const newRefreshToken = signRefreshToken({ sub: user.id, sid: sessionId });
    const newAccessToken = signAccessToken({ sub: user.id, role: user.role, sid: sessionId });

    // Invalidate old refresh token, store new one
    await prisma.session.update({
      where: { id: sessionId },
      data: { refreshToken: newRefreshToken, ipAddress: req.ip, userAgent: req.headers['user-agent'] },
    });

    // Refresh idle timer on token rotation
    await touchSession(sessionId, user.role);

    res.cookie('refresh_token', newRefreshToken, COOKIE_OPTS);
    return ok(res, {
      accessToken: newAccessToken,
      sessionPolicy: {
        idleTimeout: getPolicy(user.role).idle,
        absoluteExpiry: getPolicy(user.role).absolute,
        warningBefore: 60, // show warning 60s before idle expiry
      },
    });
  } catch {
    clearRefreshCookie(res);
    return unauthorized(res, 'Invalid refresh token');
  }
}

// ─── Logout ───────────────────────────────────────────────────────────────────

export async function logout(req, res) {
  const token = req.signedCookies?.refresh_token || req.cookies?.refresh_token;

  if (token) {
    try {
      const payload = verifyRefreshToken(token);
      await revokeSession(payload.sid);
    } catch { /* ignore */ }
  }

  clearRefreshCookie(res);
  await audit({ actorId: req.user.id, action: 'LOGOUT', resource: 'session', resourceId: req.user.id, req });
  return ok(res, {}, 'Logged out');
}

// ─── Session info (for frontend session management) ───────────────────────────

export async function sessionInfo(req, res) {
  const policy = getPolicy(req.user.role);
  const sessionId = req.sessionId; // set by auth middleware

  // Get remaining TTLs from Redis
  const [idleTTL, absTTL] = await Promise.all([
    redis.ttl(KEYS.sessionIdle(sessionId)),
    redis.ttl(KEYS.sessionAbsolute(sessionId)),
  ]);

  return ok(res, {
    sessionId,
    role: req.user.role,
    idleTimeout: policy.idle,
    absoluteExpiry: policy.absolute,
    idleRemaining: Math.max(0, idleTTL),
    absoluteRemaining: Math.max(0, absTTL),
    warningBefore: 60,
  });
}

// ─── Active sessions (user can view their devices) ────────────────────────────

export async function activeSessions(req, res) {
  const sessions = await prisma.session.findMany({
    where: { userId: req.user.id, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, ipAddress: true, userAgent: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });

  // Check which are still alive in Redis
  const alive = [];
  for (const s of sessions) {
    const exists = await redis.exists(KEYS.session(s.id));
    if (exists) alive.push({ ...s, current: s.id === req.sessionId });
  }

  return ok(res, { sessions: alive });
}

// ─── Logout other devices ─────────────────────────────────────────────────────

export async function logoutOtherDevices(req, res) {
  const sessions = await prisma.session.findMany({
    where: { userId: req.user.id, revokedAt: null, id: { not: req.sessionId } },
    select: { id: true },
  });

  for (const s of sessions) {
    await revokeSession(s.id);
  }

  await audit({ actorId: req.user.id, action: 'LOGOUT', resource: 'session', metadata: { type: 'logout_other_devices', count: sessions.length }, req });
  return ok(res, { revoked: sessions.length }, 'Other devices logged out');
}

// ─── Current user ─────────────────────────────────────────────────────────────

export async function me(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: {
      id: true, htpId: true, email: true, role: true,
      profileComplete: true, createdAt: true,
      profile: {
        select: { fullName: true, avatarUrl: true, userType: true, city: true },
      },
    },
  });

  const policy = getPolicy(user.role);
  return ok(res, {
    user,
    sessionPolicy: {
      idleTimeout: policy.idle,
      absoluteExpiry: policy.absolute,
      warningBefore: 60,
    },
  });
}
