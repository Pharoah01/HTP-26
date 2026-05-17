import { prisma } from '../config/db.js';
import { redis, KEYS, TTL } from '../config/redis.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { ok, unauthorized, fail } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { randomUUID } from 'crypto';

// Cookie is cross-origin when using tunnels (ngrok/cloudflare) in dev
// sameSite:'none' + secure:true required for cross-origin HTTPS
// sameSite:'strict' + secure:false works for same-origin localhost
const isCrossOrigin = process.env.FRONTEND_URL &&
  !process.env.FRONTEND_URL.includes('localhost');

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || isCrossOrigin,
  sameSite: isCrossOrigin ? 'none' : 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  path: '/api/v1/auth',
};

export async function googleCallback(req, res) {
  const user = req.user;
  const sessionId = randomUUID();

  const accessToken = signAccessToken({ sub: user.id, role: user.role, sid: sessionId });
  const refreshToken = signRefreshToken({ sub: user.id, sid: sessionId });

  // Persist session
  await prisma.session.create({
    data: {
      id: sessionId,
      userId: user.id,
      refreshToken,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      expiresAt: new Date(Date.now() + TTL.session * 1000),
    },
  });

  // Cache session in Redis
  await redis.setex(KEYS.session(sessionId), TTL.session, user.id);

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), lastLoginIp: req.ip },
  });

  await audit({ actorId: user.id, action: 'LOGIN', resource: 'user', resourceId: user.id, req });

  res.cookie('refresh_token', refreshToken, COOKIE_OPTS);
  res.redirect(`${process.env.FRONTEND_URL}/auth/callback?token=${accessToken}`);
}

export async function refresh(req, res) {
  const token = req.signedCookies?.refresh_token || req.cookies?.refresh_token;
  if (!token) return unauthorized(res, 'No refresh token');

  try {
    const payload = verifyRefreshToken(token);

    const session = await prisma.session.findUnique({ where: { id: payload.sid } });
    if (!session || session.revokedAt || session.refreshToken !== token) {
      return unauthorized(res, 'Invalid session');
    }
    if (session.expiresAt < new Date()) return unauthorized(res, 'Session expired');

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, isActive: true },
    });
    if (!user?.isActive) return unauthorized(res);

    const accessToken = signAccessToken({ sub: user.id, role: user.role, sid: payload.sid });
    return ok(res, { accessToken });
  } catch {
    return unauthorized(res, 'Invalid refresh token');
  }
}

export async function logout(req, res) {
  const token = req.signedCookies?.refresh_token || req.cookies?.refresh_token;

  if (token) {
    try {
      const payload = verifyRefreshToken(token);
      await prisma.session.update({
        where: { id: payload.sid },
        data: { revokedAt: new Date() },
      });
      await redis.del(KEYS.session(payload.sid));
    } catch { /* ignore */ }
  }

  res.clearCookie('refresh_token', {
    path: '/api/v1/auth',
    secure: process.env.NODE_ENV === 'production' || isCrossOrigin,
    sameSite: isCrossOrigin ? 'none' : 'strict',
  });
  await audit({ actorId: req.user.id, action: 'LOGOUT', resource: 'user', resourceId: req.user.id, req });
  return ok(res, {}, 'Logged out');
}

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
  return ok(res, { user });
}
