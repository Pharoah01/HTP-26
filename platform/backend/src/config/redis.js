import Redis from 'ioredis';
import { logger } from '../utils/logger.js';

// REDIS_URL format: redis://:PASSWORD@HOST:PORT
export const redis = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
});

redis.on('error', (err) => logger.error('Redis error', { error: err.message }));
redis.on('reconnecting', () => logger.warn('Redis reconnecting'));
redis.on('connect', () => logger.info('Redis connected'));

// Key prefix helpers
export const KEYS = {
  session: (id) => `htp:session:${id}`,
  sessionIdle: (id) => `htp:session:idle:${id}`,
  sessionAbsolute: (id) => `htp:session:abs:${id}`,
  qrScan: (tokenId) => `htp:qr:scan:${tokenId}`,
  qrRevoked: (tokenId) => `htp:qr:revoked:${tokenId}`,
  qrActiveScan: (tokenId) => `htp:qr:active:${tokenId}`,
  rateLimit: (ip) => `htp:rl:${ip}`,
  attendanceCache: (eventId) => `htp:attendance:${eventId}`,
  eventCache: (slug) => `htp:event:${slug}`,
  eventsListCache: () => 'htp:events:list',
  otpState: (userId) => `htp:otp:${userId}`,
  replacementQueue: (eventId) => `htp:replacement:queue:${eventId}`,
  // Platform operational modes
  platformMaintenance: () => 'htp:platform:maintenance',
  platformRegistrationFreeze: () => 'htp:platform:registration_freeze',
  platformEmergencyLockdown: () => 'htp:platform:emergency_lockdown',
};


export const SESSION_POLICY = {
  SUPER_ADMIN: { idle: 60 * 60, absolute: 24 * 60 * 60 },       // 1 hr idle, 24 hr max
  ADMIN:       { idle: 15 * 60, absolute: 12 * 60 * 60 },      // 15 min idle, 12 hr max
  OWASPHTP26:  { idle: 20 * 60, absolute: 12 * 60 * 60 },      // 20 min idle, 12 hr max
  PARTICIPANT: { idle: 45 * 60, absolute: 24 * 60 * 60 },      // 45 min idle, 24 hr max
};

export const TTL = {
  session: 60 * 60 * 24,          // 24 hours (max possible — role policy enforces tighter)
  qrScan: 60 * 60 * 24,           // 24 hours
  qrActiveScan: 5,                 // 5 seconds — race condition window
  eventCache: 60 * 5,             // 5 minutes
  attendanceCache: 60 * 2,        // 2 minutes
  otpState: 60 * 10,              // 10 minutes
};
