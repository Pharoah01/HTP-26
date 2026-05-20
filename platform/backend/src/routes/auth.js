import { Router } from 'express';
import passport from 'passport';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { authenticate } from '../middleware/auth.js';
import * as authController from '../controllers/auth.js';

const router = Router();

// Initiate Google OAuth
router.get('/google', authRateLimiter, passport.authenticate('google', {
  scope: ['profile', 'email'],
  session: false,
}));

// OAuth callback
router.get('/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: `${process.env.FRONTEND_URL}/auth/error` }),
  authController.googleCallback
);

// Refresh access token (rotating refresh token)
router.post('/refresh', authRateLimiter, authController.refresh);

// Logout current session
router.post('/logout', authenticate, authController.logout);

// Current user + session policy
router.get('/me', authenticate, authController.me);

// Session info (remaining TTLs for frontend timer)
router.get('/session', authenticate, authController.sessionInfo);

// Active sessions (device list)
router.get('/sessions', authenticate, authController.activeSessions);

// Logout other devices
router.post('/sessions/logout-others', authenticate, authController.logoutOtherDevices);

export default router;
