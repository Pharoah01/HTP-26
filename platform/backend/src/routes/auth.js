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

// Refresh access token
router.post('/refresh', authRateLimiter, authController.refresh);

// Logout
router.post('/logout', authenticate, authController.logout);

// Current user
router.get('/me', authenticate, authController.me);

export default router;
