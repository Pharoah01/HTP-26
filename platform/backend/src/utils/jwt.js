import jwt from 'jsonwebtoken';

const ACCESS_TTL = '15m';
const REFRESH_TTL = '7d';

export function signAccessToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: ACCESS_TTL,
    issuer: 'hacktheplanet',
    audience: 'users',
  });
}

export function signRefreshToken(payload) {
  return jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
    expiresIn: REFRESH_TTL,
    issuer: 'hacktheplanet',
    audience: 'users',
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET, {
    issuer: 'hacktheplanet',
    audience: 'users',
  });
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, process.env.JWT_REFRESH_SECRET, {
    issuer: 'hacktheplanet',
    audience: 'users',
  });
}

// Signed QR token (short-lived, event-specific)
// Payload: sub (userId UUID), htpId, eventId, qrId, regId, qrType, ver
// Does NOT expose: email, phone, internal metadata
export function signQrToken(payload) {
  return jwt.sign(payload, process.env.QR_SECRET, {
    expiresIn: '30d', // valid for event duration
    issuer: 'hacktheplanet-qr',
    audience: 'ops',
  });
}

export function verifyQrToken(token) {
  return jwt.verify(token, process.env.QR_SECRET, {
    issuer: 'hacktheplanet-qr',
    audience: 'ops',
  });
}
