import nodemailer from 'nodemailer';
import { google } from 'googleapis';
import { logger } from '../utils/logger.js';
import { prisma } from '../config/db.js';

// ── Transport ─────────────────────────────────────────────────────────────────
// Priority order:
//   1. Gmail API (OAuth2) — no rate limits, best deliverability, no password
//   2. Generic SMTP       — any provider (SendGrid, Mailgun, etc.)
//   3. Dev mode           — no transport, emails logged to DB only

let _smtpTransport = null;

async function buildTransport() {
  // ── Mode 1: Gmail API via OAuth2 ──────────────────────────────────────────
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_USER } = process.env;
  if (GMAIL_CLIENT_ID && GMAIL_CLIENT_SECRET && GMAIL_REFRESH_TOKEN && GMAIL_USER) {
    try {
      const oauth2Client = new google.auth.OAuth2(
        GMAIL_CLIENT_ID,
        GMAIL_CLIENT_SECRET,
        'https://developers.google.com/oauthplayground'
      );
      oauth2Client.setCredentials({ refresh_token: GMAIL_REFRESH_TOKEN });
      const { token: accessToken } = await oauth2Client.getAccessToken();

      return nodemailer.createTransport({
        service: 'gmail',
        auth: {
          type: 'OAuth2',
          user: GMAIL_USER,
          clientId: GMAIL_CLIENT_ID,
          clientSecret: GMAIL_CLIENT_SECRET,
          refreshToken: GMAIL_REFRESH_TOKEN,
          accessToken,
        },
      });
    } catch (err) {
      logger.error('Gmail OAuth2 setup failed, falling back to SMTP', { error: err.message });
    }
  }

  // ── Mode 2: Generic SMTP fallback ─────────────────────────────────────────
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    if (!_smtpTransport) {
      _smtpTransport = nodemailer.createTransport({
        host: SMTP_HOST,
        port: parseInt(SMTP_PORT || '587'),
        secure: parseInt(SMTP_PORT || '587') === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
        pool: true,
        maxConnections: 5,
      });
    }
    return _smtpTransport;
  }

  // ── Mode 3: Dev — no transport ────────────────────────────────────────────
  return null;
}

function getSenderAddress() {
  return process.env.GMAIL_USER
    ? `"Hack The Planet 2026" <${process.env.GMAIL_USER}>`
    : `"Hack The Planet 2026" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`;
}

// ── Base template ─────────────────────────────────────────────────────────────
function baseTemplate(content) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Hack The Planet 2026</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #0a0714; color: #f4f0ff; font-family: 'Courier New', Courier, monospace; font-size: 14px; }
    .wrapper { max-width: 600px; margin: 0 auto; padding: 32px 16px; }
    .header { border-bottom: 2px solid #5f3ac7; padding-bottom: 20px; margin-bottom: 28px; text-align: center; }
    .header h1 { font-size: 22px; letter-spacing: 0.1em; text-transform: uppercase; color: #9b7dff; }
    .header p { font-size: 11px; color: #c6b8e8; margin-top: 6px; letter-spacing: 0.08em; text-transform: uppercase; }
    .card { background: rgba(28,18,52,0.9); border: 1px solid #5f3ac7; padding: 24px; margin-bottom: 20px; }
    .card h2 { font-size: 14px; color: #9b7dff; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 14px; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #2e2350; font-size: 13px; }
    .row:last-child { border-bottom: none; }
    .label { color: #c6b8e8; }
    .value { color: #f4f0ff; font-weight: bold; }
    .badge { display: inline-block; padding: 3px 10px; border: 1px solid #6f35ff; color: #9b7dff; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
    .badge-green { border-color: #22c55e; color: #22c55e; }
    .badge-red { border-color: #ef4444; color: #ef4444; }
    .btn { display: inline-block; padding: 12px 28px; background: #6f35ff; color: #fff; text-decoration: none; font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; font-weight: bold; margin-top: 16px; }
    .note { font-size: 11px; color: #c6b8e8; border-left: 3px solid #5f3ac7; padding-left: 12px; margin-top: 16px; line-height: 1.6; }
    .footer { text-align: center; font-size: 11px; color: #5f3ac7; margin-top: 32px; padding-top: 20px; border-top: 1px solid #2e2350; line-height: 1.8; }
    .htpid { font-size: 18px; color: #6f35ff; letter-spacing: 0.12em; font-weight: bold; text-align: center; padding: 16px; border: 1px solid #6f35ff; margin: 16px 0; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>⚡ Hack The Planet</h1>
      <p>OWASP Student Chapter · Sathyabama Institute of Science and Technology</p>
    </div>
    ${content}
    <div class="footer">
      <p>OWASP Student Chapter · SIST</p>
      <p>This is an automated message. Do not reply to this email.</p>
      <p style="margin-top:8px;color:#2e2350;">© 2026 Hack The Planet. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;
}

// --- Email templates ---

export const templates = {

  // 1. Registration confirmation + QR ticket
  registrationConfirmed({ name, htpId, eventName, eventDate, eventVenue, eventDay, format, teamName, frontendUrl }) {
    const subject = `✓ Registration Confirmed - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Registration Confirmed</h2>
        <p style="color:#22c55e;margin-bottom:16px;">✓ You are registered for <strong>${eventName}</strong></p>
        <div class="row"><span class="label">Participant</span><span class="value">${name}</span></div>
        <div class="row"><span class="label">HTP-ID</span><span class="value">${htpId}</span></div>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Day</span><span class="value">${eventDay}</span></div>
        <div class="row"><span class="label">Date</span><span class="value">${eventDate}</span></div>
        <div class="row"><span class="label">Venue</span><span class="value">${eventVenue}</span></div>
        <div class="row"><span class="label">Format</span><span class="value">${format}</span></div>
        ${teamName ? `<div class="row"><span class="label">Team</span><span class="value">${teamName}</span></div>` : ''}
      </div>
      <div class="card">
        <h2>Your QR Ticket</h2>
        <p style="color:#c6b8e8;margin-bottom:12px;">Access your QR ticket from the dashboard. Present it at the event entrance for check-in.</p>
        <a href="${frontendUrl}/dashboard" class="btn">Open Dashboard →</a>
        <p class="note">Keep your QR ticket ready on event day. Do not share it with others. Each QR is unique to your registration.</p>
      </div>
      <div class="card">
        <h2>Important</h2>
        <p class="note">Carry your College/Institution ID card along with your QR ticket. Walk-in participation is not permitted without prior registration.</p>
      </div>
    `);
    return { subject, html };
  },

  // 2. Registration cancelled
  registrationCancelled({ name, htpId, eventName, eventDay }) {
    const subject = `Registration Cancelled - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Registration Cancelled</h2>
        <p style="color:#ef4444;margin-bottom:16px;">✗ Your registration for <strong>${eventName}</strong> has been cancelled.</p>
        <div class="row"><span class="label">Participant</span><span class="value">${name}</span></div>
        <div class="row"><span class="label">HTP-ID</span><span class="value">${htpId}</span></div>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Day</span><span class="value">${eventDay}</span></div>
        <div class="row"><span class="label">Status</span><span class="value" style="color:#ef4444;">CANCELLED</span></div>
      </div>
      <p class="note">If you did not request this cancellation, please contact the organizing team immediately at owasp@sist.sathyabama.ac.in</p>
    `);
    return { subject, html };
  },

  // 3. Waitlist promoted
  waitlistPromoted({ name, htpId, eventName, eventDate, eventVenue, frontendUrl }) {
    const subject = `⚡ You're In! Waitlist Promoted - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Waitlist Promoted - You're Confirmed!</h2>
        <p style="color:#22c55e;margin-bottom:16px;">A slot opened up and you have been promoted from the waitlist.</p>
        <div class="row"><span class="label">Participant</span><span class="value">${name}</span></div>
        <div class="row"><span class="label">HTP-ID</span><span class="value">${htpId}</span></div>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Date</span><span class="value">${eventDate}</span></div>
        <div class="row"><span class="label">Venue</span><span class="value">${eventVenue}</span></div>
        <div class="row"><span class="label">Status</span><span class="value" style="color:#22c55e;">CONFIRMED</span></div>
      </div>
      <a href="${frontendUrl}/dashboard" class="btn">Get Your QR Ticket →</a>
    `);
    return { subject, html };
  },

  // 4. Team invite
  teamInvite({ receiverName, senderName, teamName, eventName, inviteCode, frontendUrl, expiresAt }) {
    const subject = `Team Invite: Join "${teamName}" for ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Team Invitation</h2>
        <p style="margin-bottom:16px;color:#c6b8e8;"><strong style="color:#9b7dff;">${senderName}</strong> has invited you to join their team.</p>
        <div class="row"><span class="label">Team</span><span class="value">${teamName}</span></div>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Invited By</span><span class="value">${senderName}</span></div>
        <div class="row"><span class="label">Expires</span><span class="value">${expiresAt}</span></div>
      </div>
      <div class="card">
        <h2>Invite Code</h2>
        <div class="htpid">${inviteCode}</div>
        <p style="color:#c6b8e8;font-size:12px;">Use this code on the Teams page, or click the button below to respond.</p>
        <a href="${frontendUrl}/teams" class="btn">Respond to Invite →</a>
      </div>
      <p class="note">This invite expires on ${expiresAt}. If you did not expect this invite, you can safely ignore this email.</p>
    `);
    return { subject, html };
  },

  // 5. Team created
  teamCreated({ leaderName, teamName, eventName, inviteCode, frontendUrl }) {
    const subject = `Team Created: "${teamName}" | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Team Created Successfully</h2>
        <div class="row"><span class="label">Team Name</span><span class="value">${teamName}</span></div>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Leader</span><span class="value">${leaderName}</span></div>
      </div>
      <div class="card">
        <h2>Invite Code — Share with Teammates</h2>
        <div class="htpid">${inviteCode}</div>
        <p style="color:#c6b8e8;font-size:12px;">Share this code with your teammates so they can join your team.</p>
        <a href="${frontendUrl}/teams" class="btn">Manage Team →</a>
      </div>
      <p class="note">Remember to register your team for the event after all members have joined.</p>
    `);
    return { subject, html };
  },

  // 6. Team member joined
  teamMemberJoined({ leaderName, memberName, teamName, eventName, currentSize, maxSize }) {
    const subject = `New Member Joined "${teamName}" | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Team Update</h2>
        <p style="color:#22c55e;margin-bottom:16px;">✓ <strong>${memberName}</strong> has joined your team.</p>
        <div class="row"><span class="label">Team</span><span class="value">${teamName}</span></div>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Members</span><span class="value">${currentSize} / ${maxSize}</span></div>
      </div>
    `);
    return { subject, html };
  },

  // 7. Attendance confirmed (check-in)
  attendanceConfirmed({ name, htpId, eventName, eventDay, checkedInAt }) {
    const subject = `✓ Checked In - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Attendance Confirmed</h2>
        <p style="color:#22c55e;margin-bottom:16px;">✓ Your attendance has been marked for <strong>${eventName}</strong>.</p>
        <div class="row"><span class="label">Participant</span><span class="value">${name}</span></div>
        <div class="row"><span class="label">HTP-ID</span><span class="value">${htpId}</span></div>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Day</span><span class="value">${eventDay}</span></div>
        <div class="row"><span class="label">Checked In At</span><span class="value">${checkedInAt}</span></div>
        <div class="row"><span class="label">Status</span><span class="value" style="color:#22c55e;">PRESENT</span></div>
      </div>
      <p class="note">Thank you for participating in Hack The Planet 2026. Your attendance has been recorded.</p>
    `);
    return { subject, html };
  },

  // 8. Certificate issued
  certificateIssued({ name, htpId, eventName, certNumber, issuedAt }) {
    const subject = `🏆 Certificate Issued - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Certificate of Participation</h2>
        <p style="color:#9b7dff;margin-bottom:16px;">Congratulations on completing <strong>${eventName}</strong>!</p>
        <div class="row"><span class="label">Participant</span><span class="value">${name}</span></div>
        <div class="row"><span class="label">HTP-ID</span><span class="value">${htpId}</span></div>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Certificate No.</span><span class="value">${certNumber}</span></div>
        <div class="row"><span class="label">Issued On</span><span class="value">${issuedAt}</span></div>
      </div>
      <p class="note">Your certificate will be delivered within 5 days of event completion. Certificate number: <strong>${certNumber}</strong></p>
    `);
    return { subject, html };
  },

  // 9. Replacement approved
  replacementApproved({ name, htpId, eventName, eventDay, tempHtpId }) {
    const subject = `Replacement Approved - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Replacement Request Approved</h2>
        <p style="color:#22c55e;margin-bottom:16px;">Your replacement request has been approved.</p>
        <div class="row"><span class="label">Event</span><span class="value">${eventName}</span></div>
        <div class="row"><span class="label">Day</span><span class="value">${eventDay}</span></div>
        ${tempHtpId ? `<div class="row"><span class="label">Temp HTP-ID</span><span class="value" style="color:#6f35ff;">${tempHtpId}</span></div>` : ''}
        <div class="row"><span class="label">Status</span><span class="value" style="color:#22c55e;">APPROVED</span></div>
      </div>
      <p class="note">Please report to the registration desk on event day with this approval and a valid ID.</p>
    `);
    return { subject, html };
  },

  // 10. Welcome / profile complete
  welcome({ name, htpId, frontendUrl }) {
    const subject = `Welcome to Hack The Planet 2026 - ${htpId}`;
    const html = baseTemplate(`
      <div class="card">
        <h2>Welcome to Hack The Planet 2026</h2>
        <p style="color:#c6b8e8;margin-bottom:16px;">Your profile is complete. You can now register for events.</p>
        <div class="htpid">${htpId}</div>
        <p style="color:#c6b8e8;font-size:12px;text-align:center;">This is your unique participant ID. Keep it safe.</p>
      </div>
      <div class="card">
        <h2>Next Steps</h2>
        <div class="row"><span class="label">1.</span><span class="value">Browse events and register</span></div>
        <div class="row"><span class="label">2.</span><span class="value">Create or join a team (for team events)</span></div>
        <div class="row"><span class="label">3.</span><span class="value">Get your QR ticket from the dashboard</span></div>
        <div class="row"><span class="label">4.</span><span class="value">Present QR at event entrance</span></div>
      </div>
      <a href="${frontendUrl}/events" class="btn">Browse Events →</a>
    `);
    return { subject, html };
  },
};

// --- Send function ---
export async function sendEmail({ to, subject, html, type = 'general', userId = null, metadata = null }) {
  const from = getSenderAddress();

  logger.info('Email queued', { to, subject, type });

  const transport = await buildTransport();
  let status = 'sent';
  let messageId = null;

  if (!transport) {
    status = 'dev';
    logger.info('Email (no transport — dev mode)', { to, subject, type });
  } else {
    try {
      const info = await transport.sendMail({ from, to, subject, html });
      messageId = info.messageId;
      logger.info('Email sent', { to, subject, messageId, type });
    } catch (err) {
      status = 'failed';
      logger.error('Email failed', { to, subject, type, error: err.message });
    }
  }

  // Always log to DB - never throw
  try {
    await prisma.emailLog.create({
      data: { to, subject, type, status, messageId, userId, metadata },
    });
  } catch (err) {
    logger.error('EmailLog DB write failed', { error: err.message });
  }

  return { status, messageId };
}

// --- Convenience wrappers ---
export async function sendRegistrationConfirmed(to, data, userId) {
  const { subject, html } = templates.registrationConfirmed(data);
  return sendEmail({ to, subject, html, type: 'registration_confirmed', userId, metadata: { eventName: data.eventName } });
}

export async function sendRegistrationCancelled(to, data, userId) {
  const { subject, html } = templates.registrationCancelled(data);
  return sendEmail({ to, subject, html, type: 'registration_cancelled', userId, metadata: { eventName: data.eventName } });
}

export async function sendWaitlistPromoted(to, data, userId) {
  const { subject, html } = templates.waitlistPromoted(data);
  return sendEmail({ to, subject, html, type: 'waitlist_promoted', userId, metadata: { eventName: data.eventName } });
}

export async function sendTeamInvite(to, data, userId) {
  const { subject, html } = templates.teamInvite(data);
  return sendEmail({ to, subject, html, type: 'team_invite', userId, metadata: { teamName: data.teamName } });
}

export async function sendTeamCreated(to, data, userId) {
  const { subject, html } = templates.teamCreated(data);
  return sendEmail({ to, subject, html, type: 'team_created', userId, metadata: { teamName: data.teamName } });
}

export async function sendTeamMemberJoined(to, data, userId) {
  const { subject, html } = templates.teamMemberJoined(data);
  return sendEmail({ to, subject, html, type: 'team_member_joined', userId, metadata: { teamName: data.teamName } });
}

export async function sendAttendanceConfirmed(to, data, userId) {
  const { subject, html } = templates.attendanceConfirmed(data);
  return sendEmail({ to, subject, html, type: 'attendance_confirmed', userId, metadata: { eventName: data.eventName } });
}

export async function sendCertificateIssued(to, data, userId) {
  const { subject, html } = templates.certificateIssued(data);
  return sendEmail({ to, subject, html, type: 'certificate_issued', userId, metadata: { certNumber: data.certNumber } });
}

export async function sendReplacementApproved(to, data, userId) {
  const { subject, html } = templates.replacementApproved(data);
  return sendEmail({ to, subject, html, type: 'replacement_approved', userId, metadata: { eventName: data.eventName } });
}

export async function sendWelcome(to, data, userId) {
  const { subject, html } = templates.welcome(data);
  return sendEmail({ to, subject, html, type: 'welcome', userId, metadata: { htpId: data.htpId } });
}
