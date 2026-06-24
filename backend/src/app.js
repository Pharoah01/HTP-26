import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import passport from 'passport';

import { configurePassport } from './config/passport.js';
import { globalRateLimiter } from './middleware/rateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestId } from './middleware/requestId.js';
import { checkPlatformMode } from './middleware/platformMode.js';
import { logger } from './utils/logger.js';

// Routes
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import eventRoutes from './routes/events.js';
import registrationRoutes from './routes/registrations.js';
import teamRoutes from './routes/teams.js';
import qrRoutes from './routes/qr.js';
import attendanceRoutes from './routes/attendance.js';
import replacementRoutes from './routes/replacements.js';
import certificateRoutes from './routes/certificates.js';
import adminRoutes from './routes/admin.js';
import superAdminRoutes from './routes/superAdmin.js';
import opsRoutes from './routes/ops.js';
import assetRoutes from './routes/assets.js';
import streamRoutes from './routes/stream.js';
import monitorRoutes from './routes/monitor.js';
import healthRoutes from './routes/health.js';
import sponsorRoutes from './routes/sponsors.js';
import rsvpRoutes from './routes/rsvp.js';
import campaignRoutes from './routes/campaigns.js';
import hackathonRoutes from './routes/hackathon.js';
import platformRoutes from './routes/platform.js';
import externalRoutes from './routes/external.js';

const app = express();

// --- Trust Proxy ---
// Required when behind Cloudflare, ngrok, Nginx, or any reverse proxy.
// '1' = trust the first proxy hop (Cloudflare/ngrok → server).
// This lets express-rate-limit and req.ip see the real client IP from
// X-Forwarded-For instead of the proxy's IP.
app.set('trust proxy', 1);

// --- Security Headers ---
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'", process.env.BACKEND_URL, process.env.FRONTEND_URL].filter(Boolean),
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
    },
  },
  hsts: {
    maxAge: 31536000,      
    includeSubDomains: true,
    preload: true,
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

// --- Open Redirect Protection ---
// Reject any request with a ?redirect= param pointing off-origin
app.use((req, res, next) => {
  const redirect = req.query.redirect || req.query.next || req.query.url;
  if (redirect) {
    try {
      const parsed = new URL(redirect, process.env.FRONTEND_URL);
      const allowed = new URL(process.env.FRONTEND_URL);
      if (parsed.origin !== allowed.origin) {
        return res.status(400).json({ success: false, error: { code: 'INVALID_REDIRECT', message: 'Invalid redirect target' } });
      }
    } catch {
      return res.status(400).json({ success: false, error: { code: 'INVALID_REDIRECT', message: 'Invalid redirect parameter' } });
    }
  }
  next();
});

// --- CORS ---
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? process.env.FRONTEND_URL
    : [
        'http://localhost:5173',
        'http://localhost:3000',
        process.env.FRONTEND_URL,
      ].filter(Boolean),
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'Cache-Control'],
}));

// --- Core Middleware ---
app.use(compression());
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(cookieParser(process.env.COOKIE_SECRET));
app.use(requestId);

// --- Logging ---
// Intercept res.json to capture error codes for logging
app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    res._logBody = body;
    return originalJson(body);
  };
  next();
});

app.use(morgan((tokens, req, res) => {
  const status = tokens.status(req, res);
  const method = tokens.method(req, res);
  const url = tokens.url(req, res);
  const ms = tokens['response-time'](req, res);
  const size = tokens.res(req, res, 'content-length') || '-';
  const base = `${method} ${url} ${status} ${ms} ms - ${size}`;
  if (status && parseInt(status) >= 400) {
    const code = res._logBody?.error?.code || '';
    const msg = res._logBody?.error?.message || '';
    return `${base} [${code}] ${msg}`;
  }
  return base;
}, {
  stream: { write: (msg) => logger.info(msg.trim()) },
  skip: (req) => req.path === '/health',
}));

// --- Passport ---
configurePassport(passport);
app.use(passport.initialize());

// --- Rate Limiting ---
app.use('/api/', globalRateLimiter);

// --- Health (no auth, no rate limit — for load balancer / monitoring) ---
app.use('/', healthRoutes);

// --- Platform Status (public, no auth) ---
app.use('/api/v1/platform', platformRoutes);

// --- Platform Mode Enforcement ---
// Applied after auth routes are mounted but before protected routes.
// SUPER_ADMIN always bypasses. Auth routes are excluded via path allowlist.
app.use('/api/', checkPlatformMode);

// --- Routes ---
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/profile', profileRoutes);
app.use('/api/v1/events', eventRoutes);
app.use('/api/v1/registrations', registrationRoutes);
app.use('/api/v1/teams', teamRoutes);
app.use('/api/v1/qr', qrRoutes);
app.use('/api/v1/attendance', attendanceRoutes);
app.use('/api/v1/replacements', replacementRoutes);
app.use('/api/v1/certificates', certificateRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/super-admin', superAdminRoutes);
app.use('/api/v1/ops', opsRoutes);
app.use('/api/v1/assets', assetRoutes);
app.use('/api/v1/stream', streamRoutes);
app.use('/api/v1/monitor', monitorRoutes);
app.use('/api/v1/sponsors', sponsorRoutes);
app.use('/api/v1/rsvp', rsvpRoutes);
app.use('/api/v1/campaigns', campaignRoutes);
app.use('/api/v1/hackathon', hackathonRoutes);
app.use('/api/v1/external', externalRoutes);


import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';

const __dir = dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = join(__dir, '../../frontend/dist');

if (process.env.SERVE_FRONTEND === 'true' && existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST, { maxAge: '1h' }));
  // SPA fallback — all non-API routes serve index.html
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(join(FRONTEND_DIST, 'index.html'));
  });
  logger.info('Serving frontend from dist/');
}

// --- 404 ---
app.use((req, res) => {
  res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } });
});

// --- Error Handler ---
app.use(errorHandler);

export default app;
