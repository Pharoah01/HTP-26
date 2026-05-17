import Redis from 'ioredis';
import { logger } from '../utils/logger.js';

// REDIS_URL format: redis://:PASSWORD@HOST:PORT
export const redis = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
  // TLS for production Redis (uncomment if using Redis over TLS)
  // tls: process.env.NODE_ENV === 'production' ? {} : undefined,
});

redis.on('error', (err) => logger.error('Redis error', { error: err.message }));
redis.on('reconnecting', () => logger.warn('Redis reconnecting'));
redis.on('connect', () => logger.info('Redis connected'));

// Key prefix helpers
export const KEYS = {
  session: (id) => `htp:session:${id}`,
  qrScan: (tokenId) => `htp:qr:scan:${tokenId}`,
  qrRevoked: (tokenId) => `htp:qr:revoked:${tokenId}`,
  qrActiveScan: (tokenId) => `htp:qr:active:${tokenId}`,   // 5s race-condition lock
  rateLimit: (ip) => `htp:rl:${ip}`,
  attendanceCache: (eventId) => `htp:attendance:${eventId}`,
  eventCache: (slug) => `htp:event:${slug}`,
  eventsListCache: () => 'htp:events:list',
  otpState: (userId) => `htp:otp:${userId}`,
  replacementQueue: (eventId) => `htp:replacement:queue:${eventId}`,
};

export const TTL = {
  session: 60 * 60 * 24 * 7,   // 7 days
  qrScan: 60 * 60 * 24,         // 24 hours
  qrActiveScan: 5,               // 5 seconds — race condition window
  eventCache: 60 * 5,           // 5 minutes
  attendanceCache: 60 * 2,      // 2 minutes
  otpState: 60 * 10,            // 10 minutes
};
