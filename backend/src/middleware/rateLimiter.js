import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redis } from '../config/redis.js';

const makeStore = (prefix) => new RedisStore({
  sendCommand: (command, ...args) => redis.call(command, ...args),
  prefix,
});

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 200 : 1000, // relaxed in dev
  standardHeaders: true,
  legacyHeaders: false,
  store: makeStore('rl:global:'),
  handler: (req, res) =>
    res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } }),
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 50 : 100, // 50 per 15 min in prod
  store: makeStore('rl:auth:'),
  handler: (req, res) =>
    res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many auth attempts' } }),
});

export const qrScanRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  store: makeStore('rl:qr:'),
  keyGenerator: (req) => req.user?.id || req.ip,
  handler: (req, res) =>
    res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Scan rate exceeded' } }),
});
