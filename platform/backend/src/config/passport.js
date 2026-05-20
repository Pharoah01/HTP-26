import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { prisma } from './db.js';
import { generateHtpId } from '../utils/htpId.js';
import { logger } from '../utils/logger.js';

export function configurePassport(passport) {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: `${process.env.BACKEND_URL}/api/v1/auth/google/callback`,
    scope: ['profile', 'email'],
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const email = profile.emails?.[0]?.value;
      if (!email) return done(new Error('No email from Google'), null);

      let user = await prisma.user.findUnique({ where: { googleId: profile.id } });

      if (!user) {
        // Check if email already exists (link accounts)
        user = await prisma.user.findUnique({ where: { email } });

        if (user) {
          // Existing user — link Google account
          // If user has a temp HTP-ID (from replacement flow), upgrade to permanent ID
          const updateData = { googleId: profile.id, emailVerified: true };
          if (user.htpId && user.htpId.startsWith('HTP-TEMP-')) {
            const permanentId = await generateHtpId();
            updateData.htpId = permanentId;
            logger.info('HTP-ID upgraded from temp', { oldId: user.htpId, newId: permanentId, userId: user.id });
            await prisma.auditLog.create({
              data: {
                actorId: null,
                targetUserId: user.id,
                action: 'UPDATE',
                resource: 'user',
                resourceId: user.id,
                metadata: { oldHtpId: user.htpId, newHtpId: permanentId, source: 'google_oauth_upgrade', note: 'temp_id_upgraded_to_permanent' },
              },
            }).catch(() => {});
          }
          user = await prisma.user.update({
            where: { id: user.id },
            data: updateData,
          });
        } else {
          const htpId = await generateHtpId();
          user = await prisma.user.create({
            data: {
              email,
              googleId: profile.id,
              htpId,
              emailVerified: true,
            },
          });
          // Audit log: new participant identity created with randomized HTP-ID
          logger.info('HTP-ID assigned', { htpId, userId: user.id, event: 'new_user_created' });
          await prisma.auditLog.create({
            data: {
              actorId: null, // system-generated on first login
              targetUserId: user.id,
              action: 'CREATE',
              resource: 'user',
              resourceId: user.id,
              metadata: { htpId, source: 'google_oauth', note: 'randomized_htp_id_assigned' },
            },
          }).catch(() => {}); // never block login
        }
      }

      if (!user.isActive) return done(null, false, { message: 'Account deactivated' });

      // Update avatarUrl from Google profile on every login
      const avatarUrl = profile.photos?.[0]?.value || null;
      if (avatarUrl && user.profileComplete) {
        await prisma.profile.updateMany({
          where: { userId: user.id },
          data: { avatarUrl },
        });
      }

      return done(null, user);
    } catch (err) {
      return done(err, null);
    }
  }));
}
