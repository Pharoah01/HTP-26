import nodemailer from 'nodemailer';
import { google } from 'googleapis';
import { logger } from '../utils/logger.js';
import { prisma } from '../config/db.js';

let _smtpTransport = null;

async function buildTransport() {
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

  // ── Mode 3: Dev — no transport 
  return null;
}

function getSenderAddress() {
  return process.env.GMAIL_USER
    ? `"Hack The Planet 2026" <${process.env.GMAIL_USER}>`
    : `"Hack The Planet 2026" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`;
}

// ── Base template 
function baseTemplate(content) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Hack The Planet 2026</title>
</head>
<body style="margin:0;padding:0;background:#0a0714;color:#f4f0ff;font-family:'Courier New',Courier,monospace;font-size:14px;line-height:1.6;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0714;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;">

          <!-- Header -->
          <tr>
            <td style="text-align:center;padding-bottom:32px;">
              <h1 style="margin:0;font-size:24px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#9b7dff;font-family:'Courier New',monospace;">HACK THE PLANET</h1>
              <p style="margin:8px 0 0;font-size:10px;color:#7c6aad;letter-spacing:0.12em;text-transform:uppercase;font-family:'Courier New',Courier,monospace;">OWASP Student Chapter &middot; Sathyabama Institute</p>
              <div style="margin-top:20px;height:1px;background:linear-gradient(to right,transparent,#5f3ac7,transparent);"></div>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td>
              ${content}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding-top:40px;text-align:center;">
              <div style="height:1px;background:linear-gradient(to right,transparent,#2e2350,transparent);margin-bottom:24px;"></div>
              <p style="margin:0;font-size:10px;color:#5f3ac7;letter-spacing:0.08em;font-family:'Courier New',Courier,monospace;">OWASP Student Chapter · SIST · Chennai</p>
              <p style="margin:6px 0 0;font-size:9px;color:#3d2a6e;font-family:'Courier New',Courier,monospace;">This is an automated message. Do not reply.</p>
              <p style="margin:12px 0 0;font-size:9px;color:#2e2350;font-family:'Courier New',Courier,monospace;">&copy; 2026 Hack The Planet. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// Reusable card block
function card(title, body) {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border:1px solid #2e2350;border-radius:4px;background:rgba(18,12,40,0.95);">
    ${title ? `<tr><td style="padding:16px 20px 12px;border-bottom:1px solid #2e2350;">
      <h2 style="margin:0;font-size:12px;font-weight:700;color:#9b7dff;text-transform:uppercase;letter-spacing:0.12em;font-family:'Courier New',Courier,monospace;">${title}</h2>
    </td></tr>` : ''}
    <tr><td style="padding:16px 20px 20px;">
      ${body}
    </td></tr>
  </table>`;
}

// Reusable detail row
function row(label, value, valueColor = '#f4f0ff') {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;">
    <tr>
      <td style="width:120px;font-size:11px;color:#8b7ab8;vertical-align:top;padding:4px 0;font-family:'Courier New',Courier,monospace;text-transform:uppercase;letter-spacing:0.05em;">${label}</td>
      <td style="font-size:13px;color:${valueColor};font-weight:600;vertical-align:top;padding:4px 0;font-family:'Courier New',Courier,monospace;">${value}</td>
    </tr>
  </table>`;
}

// Reusable CTA button
function btn(text, url) {
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px;">
    <tr>
      <td style="background:#6f35ff;border-radius:3px;">
        <a href="${url}" target="_blank" style="display:inline-block;padding:12px 32px;font-size:11px;font-weight:700;color:#ffffff;text-decoration:none;text-transform:uppercase;letter-spacing:0.12em;font-family:'Courier New',Courier,monospace;">${text}</a>
      </td>
    </tr>
  </table>`;
}

// Reusable note block
function note(text) {
  return `<p style="margin:16px 0 0;font-size:11px;color:#8b7ab8;border-left:3px solid #5f3ac7;padding-left:12px;line-height:1.7;font-family:'Courier New',Courier,monospace;">${text}</p>`;
}

// Highlighted ID display
function htpIdBlock(id) {
  return `
  <div style="text-align:center;padding:16px;margin:12px 0;border:1px solid #6f35ff;border-radius:3px;background:rgba(111,53,255,0.06);">
    <span style="font-size:20px;font-weight:700;color:#6f35ff;letter-spacing:0.15em;font-family:'Courier New',monospace;">${id}</span>
  </div>`;
}

// Status badge
function badge(text, color = '#22c55e') {
  return `<span style="display:inline-block;padding:4px 12px;font-size:10px;font-weight:700;color:${color};border:1px solid ${color};border-radius:2px;text-transform:uppercase;letter-spacing:0.08em;font-family:'Courier New',Courier,monospace;">${text}</span>`;
}

// --- Email templates ---

export const templates = {

  // 1. Registration confirmation + RSVP (merged)
  registrationConfirmed({ name, htpId, eventName, eventDate, eventVenue, eventDay, format, teamName, rsvpDeadline, frontendUrl }) {
    const deadlineStr = rsvpDeadline ? new Date(rsvpDeadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

    // WhatsApp group links per event
    const whatsappLinks = {
      'Expert Talk': 'https://chat.whatsapp.com/Bq2UNLj2cBN2rHJv7J2INM',
      'Masterclass': 'https://chat.whatsapp.com/DRtvji6lBBj3s607TrLFPY',
      'CSS Battle': 'https://chat.whatsapp.com/EMvIWjOO5zA7vcBUTxDvdW',
      'Wargames CTF': 'https://chat.whatsapp.com/EB2QyCfUgVX6VfEutCczgE',
      'ZeroX Hackathon': 'https://chat.whatsapp.com/CbycjzLVSDr8TOVIMq67cb',
    };
    const waLink = whatsappLinks[eventName] || '';

    const subject = `Registration Confirmed — Action Required | ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      ${card('Registration Confirmed', `
        <p style="margin:0 0 16px;color:#22c55e;font-size:14px;font-weight:600;">Your registration for ${eventName} has been confirmed.</p>
      `)}
      ${card('Registration Details', `
        ${row('Participant', name)}
        ${row('HTP-ID', htpId, '#6f35ff')}
        ${row('Event', eventName)}
        ${row('Date', eventDate)}
        ${row('Day', eventDay)}
        ${row('Venue', eventVenue)}
        ${row('Participation', format)}
        ${teamName ? row('Team', teamName, '#9b7dff') : ''}
      `)}
      ${card('Action Required — Confirm Attendance', `
        <p style="margin:0 0 12px;font-size:13px;color:#c6b8e8;">Please confirm that you are planning to attend this event. Your spot is not final until you confirm.</p>
        ${format === 'TEAM' ? '<p style="margin:0 0 12px;font-size:12px;color:#eab308;font-weight:600;">As team leader, your confirmation applies to the entire team. All team members\' attendance will be confirmed when you respond.</p>' : ''}
        ${deadlineStr ? `<p style="margin:0 0 12px;font-size:12px;color:#eab308;">Deadline: <strong>${deadlineStr}</strong></p>` : ''}
        <p style="margin:0 0 16px;font-size:12px;color:#c6b8e8;">Log in to your dashboard and click "Confirm Attendance" to secure your spot.</p>
        ${btn('Confirm Attendance', `${frontendUrl}/dashboard`)}
      `)}
      ${waLink ? card('Join WhatsApp Group', `
        <p style="margin:0 0 12px;font-size:12px;color:#c6b8e8;">Join the official WhatsApp group for ${eventName}. All important updates, schedules, and instructions will be shared there.</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:12px;">
          <tr>
            <td style="background:#25D366;border-radius:3px;">
              <a href="${waLink}" target="_blank" style="display:inline-block;padding:12px 32px;font-size:11px;font-weight:700;color:#ffffff;text-decoration:none;text-transform:uppercase;letter-spacing:0.12em;font-family:'Courier New',Courier,monospace;">Join WhatsApp Group</a>
            </td>
          </tr>
        </table>
      `) : ''}
      ${card('Important Information', `
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">• Carry a valid College/Institution ID card on event day.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">• Confirming attendance is mandatory for participation.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">• If you cannot attend, please decline so others can take your spot.</p>
        <p style="margin:0 0 0;font-size:12px;color:#c6b8e8;">• Follow official platform notifications for venue and schedule updates.</p>
      `)}
      ${note('Need help? Contact us at +91 98676 43911')}
      <p style="margin:24px 0 0;font-size:11px;color:#8b7ab8;">Hack The Planet 2026<br/>OWASP Student Chapter, Sathyabama.</p>
    `);
    return { subject, html };
  },

  // 2. Registration cancelled
  registrationCancelled({ name, htpId, eventName, eventDay }) {
    const subject = `Registration Cancelled - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      ${card('Registration Cancelled', `
        <p style="margin:0 0 16px;color:#ef4444;font-size:14px;font-weight:600;">Your registration for ${eventName} has been cancelled.</p>
        ${row('Participant', name)}
        ${row('HTP-ID', htpId, '#6f35ff')}
        ${row('Event', eventName)}
        ${row('Day', eventDay)}
        <div style="margin-top:16px;">${badge('CANCELLED', '#ef4444')}</div>
      `)}
      ${note('If you did not request this cancellation, please contact the organizing team at +91 98676 43911')}
    `);
    return { subject, html };
  },

  // 3. Waitlist promoted (slot became available — RSVP required)
  waitlistPromoted({ name, eventName, frontendUrl }) {
    const subject = `Slot Available - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      ${card('Slot Available', `
        <p style="margin:0 0 12px;font-size:14px;color:#22c55e;font-weight:600;">Good news!</p>
        <p style="margin:0 0 12px;font-size:13px;color:#c6b8e8;">A slot has become available for the event you registered for:</p>
        <p style="margin:0 0 16px;font-size:15px;font-weight:600;color:#f4f0ff;">${eventName}</p>
        <p style="margin:0 0 12px;font-size:13px;color:#c6b8e8;">We would like you to confirm your RSVP so we can secure your seat.</p>
        <p style="margin:0 0 16px;font-size:13px;color:#c6b8e8;">If you are no longer able to attend, please decline so other participants get a chance.</p>
        ${btn('Confirm or Decline', `${frontendUrl}/dashboard`)}
      `)}
      ${card('Important', `
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">• Please respond as soon as possible.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">• Your spot will be released if you do not respond before the deadline.</p>
        <p style="margin:0 0 0;font-size:12px;color:#c6b8e8;">• Check your dashboard for the RSVP deadline.</p>
      `)}
      <p style="margin:24px 0 0;font-size:11px;color:#8b7ab8;">Hack The Planet 2026<br/>OWASP Student Chapter, Sathyabama.</p>
    `);
    return { subject, html };
  },

  // 4. Team invite
  teamInvite({ receiverName, senderName, teamName, eventName, inviteCode, frontendUrl, expiresAt }) {
    const subject = `Team Invite: Join "${teamName}" for ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      ${card('Team Invitation', `
        <p style="margin:0 0 16px;font-size:13px;color:#c6b8e8;"><strong style="color:#9b7dff;">${senderName}</strong> has invited you to join their team.</p>
        ${row('Team', teamName, '#9b7dff')}
        ${row('Event', eventName)}
        ${row('Invited By', senderName)}
        ${row('Expires', expiresAt)}
      `)}
      ${card('Invite Code', `
        ${htpIdBlock(inviteCode)}
        <p style="margin:0;font-size:12px;color:#c6b8e8;text-align:center;">Use this code on the Teams page, or click below to respond.</p>
        ${btn('Respond to Invite', `${frontendUrl}/teams`)}
      `)}
      ${note(`This invite expires on ${expiresAt}. If you did not expect this, you can safely ignore this email.`)}
    `);
    return { subject, html };
  },

  // 5. Team created
  teamCreated({ leaderName, teamName, eventName, inviteCode, frontendUrl }) {
    const subject = `Team Created: "${teamName}" | HTP 2026`;
    const html = baseTemplate(`
      ${card('Team Created', `
        <p style="margin:0 0 16px;color:#22c55e;font-size:14px;font-weight:600;">Your team has been created successfully.</p>
        ${row('Team Name', teamName, '#9b7dff')}
        ${row('Event', eventName)}
        ${row('Leader', leaderName)}
      `)}
      ${card('Invite Code — Share with Teammates', `
        ${htpIdBlock(inviteCode)}
        <p style="margin:0;font-size:12px;color:#c6b8e8;text-align:center;">Share this code with your teammates so they can join.</p>
        ${btn('Manage Team', `${frontendUrl}/teams`)}
      `)}
      ${note('Remember to register your team for the event after all members have joined.')}
    `);
    return { subject, html };
  },

  // 6. Team member joined
  teamMemberJoined({ leaderName, memberName, teamName, eventName, currentSize, maxSize }) {
    const subject = `New Member Joined "${teamName}" | HTP 2026`;
    const html = baseTemplate(`
      ${card('Team Update', `
        <p style="margin:0 0 16px;color:#22c55e;font-size:14px;font-weight:600;">${memberName} has joined your team.</p>
        ${row('Team', teamName, '#9b7dff')}
        ${row('Event', eventName)}
        ${row('Members', `${currentSize} / ${maxSize}`)}
      `)}
    `);
    return { subject, html };
  },

  // 7. Attendance confirmed (check-in)
  attendanceConfirmed({ name, htpId, eventName, eventDay, checkedInAt }) {
    const subject = `Checked In - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      ${card('Attendance Confirmed', `
        <p style="margin:0 0 16px;color:#22c55e;font-size:14px;font-weight:600;">Your attendance has been marked for ${eventName}.</p>
        ${row('Participant', name)}
        ${row('HTP-ID', htpId, '#6f35ff')}
        ${row('Event', eventName)}
        ${row('Day', eventDay)}
        ${row('Checked In', checkedInAt)}
        <div style="margin-top:16px;">${badge('PRESENT')}</div>
      `)}
      ${note('Thank you for participating in Hack The Planet 2026.')}
    `);
    return { subject, html };
  },

  // 8. Certificate issued
  certificateIssued({ name, htpId, eventName, certNumber, issuedAt }) {
    const subject = `Certificate Issued - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      ${card('Certificate of Participation', `
        <p style="margin:0 0 16px;color:#9b7dff;font-size:14px;font-weight:600;">Congratulations on completing ${eventName}!</p>
        ${row('Participant', name)}
        ${row('HTP-ID', htpId, '#6f35ff')}
        ${row('Event', eventName)}
        ${row('Certificate No.', certNumber, '#9b7dff')}
        ${row('Issued On', issuedAt)}
      `)}
      ${note('Your certificate will be delivered within 5 days of event completion. Keep your certificate number safe for verification.')}
    `);
    return { subject, html };
  },

  // 9. Replacement approved
  replacementApproved({ name, htpId, eventName, eventDay, tempHtpId }) {
    const subject = `Replacement Approved - ${eventName} | HTP 2026`;
    const html = baseTemplate(`
      ${card('Replacement Approved', `
        <p style="margin:0 0 16px;color:#22c55e;font-size:14px;font-weight:600;">You have been approved as a replacement participant.</p>
        ${row('Event', eventName)}
        ${row('Day', eventDay)}
        ${tempHtpId ? row('Temp HTP-ID', tempHtpId, '#6f35ff') : ''}
        <div style="margin-top:16px;">${badge('APPROVED')}</div>
      `)}
      ${card('Next Steps', `
        <p style="margin:0;font-size:12px;color:#c6b8e8;line-height:1.7;">Login with Google using your email address. Your temporary ID will be upgraded to a permanent one automatically on first login.</p>
        <p style="margin:12px 0 0;font-size:12px;color:#c6b8e8;line-height:1.7;">Report to the registration desk on event day with a valid ID.</p>
      `)}
    `);
    return { subject, html };
  },

  // 10. Welcome / profile complete
  welcome({ name, htpId, frontendUrl }) {
    const subject = `Welcome to Hack The Planet 2026`;
    const html = baseTemplate(`
      ${card('Welcome', `
        <p style="margin:0 0 12px;font-size:14px;color:#c6b8e8;">Hi <strong style="color:#f4f0ff;">${name}</strong>,</p>
        <p style="margin:0 0 12px;font-size:13px;color:#c6b8e8;">Welcome to Hack The Planet 2026.</p>
        <p style="margin:0 0 16px;font-size:13px;color:#c6b8e8;">Your profile has been successfully completed and your participant account is now active.</p>
        <p style="margin:0 0 8px;font-size:11px;color:#8b7ab8;text-transform:uppercase;letter-spacing:0.08em;">Participant ID</p>
        ${htpIdBlock(htpId)}
        <p style="margin:0 0 0;font-size:11px;color:#8b7ab8;">Please keep this ID safe. It will be used throughout the event for registrations, attendance verification, and support.</p>
      `)}
      ${card('Key Dates', `
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">• Registration closes: <strong style="color:#f4f0ff;">30 June 2026</strong></p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">• RSVP confirmation email: <strong style="color:#f4f0ff;">30 June 2026</strong> (keep checking inbox)</p>
        <p style="margin:0 0 0;font-size:12px;color:#c6b8e8;">• RSVP deadline: <strong style="color:#f4f0ff;">2 July 2026</strong></p>
      `)}
      ${card('Important Constraints', `
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">1. Names cannot be changed once profile is submitted.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">2. Team names cannot be modified after creation.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">3. All team members must be added before the Team Lead registers.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">4. Once registered, team members cannot be changed.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">5. One team per participant per event.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">6. You can register for multiple events, but only one team per event.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">7. Working professionals can only register for Expert Talk.</p>
        <p style="margin:0 0 0;font-size:12px;color:#c6b8e8;">8. Hackathon teams must upload consent forms before the event — failure may result in disqualification.</p>
      `)}
      ${card('How to Register', `
        <p style="margin:0 0 10px;font-size:12px;color:#f4f0ff;"><strong>Expert Talk</strong> — Individual</p>
        <p style="margin:0 0 12px;font-size:12px;color:#c6b8e8;">Open to students and working professionals. Register directly from the event page.</p>
        <p style="margin:0 0 10px;font-size:12px;color:#f4f0ff;"><strong>Cybersecurity Masterclass</strong> — Individual</p>
        <p style="margin:0 0 12px;font-size:12px;color:#c6b8e8;">Open to students only. Register directly from the event page.</p>
        <p style="margin:0 0 10px;font-size:12px;color:#f4f0ff;"><strong>CSS Battle</strong> — Team (1–2 members)</p>
        <p style="margin:0 0 12px;font-size:12px;color:#c6b8e8;">Team Lead creates team → shares code → member joins → Team Lead registers.</p>
        <p style="margin:0 0 10px;font-size:12px;color:#f4f0ff;"><strong>Wargames CTF</strong> — Team (2–4 members)</p>
        <p style="margin:0 0 12px;font-size:12px;color:#c6b8e8;">Team Lead creates team → shares code → members join → Team Lead registers.</p>
        <p style="margin:0 0 10px;font-size:12px;color:#f4f0ff;"><strong>ZeroX Hackathon</strong> — Team (2–4 members)</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">Team Lead creates team → shares code → members join → Team Lead registers.</p>
        <p style="margin:0 0 0;font-size:12px;color:#c6b8e8;">Team Lead must download consent form from Hackathon page, collect signatures from all members, merge into one PDF, and upload via dashboard.</p>
      `)}
      ${card('After Registration', `
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">1. Confirmation email sent on 30 June.</p>
        <p style="margin:0 0 6px;font-size:12px;color:#c6b8e8;">2. Confirm attendance via the link before 2 July.</p>
        <p style="margin:0 0 16px;font-size:12px;color:#c6b8e8;">3. Dashboard will show your registered events and updates.</p>
        ${btn('Explore Events', `${frontendUrl}/events`)}
      `)}
      ${note("Complete your registration before 30 June. For queries, contact us at +91 98676 43911.")}
      <p style="margin:24px 0 0;font-size:11px;color:#8b7ab8;">Hack The Planet 2026<br/>OWASP Student Chapter, Sathyabama.</p>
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

export async function sendRsvpRequest(to, data, userId) {
  const deadlineStr = data.deadline ? new Date(data.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  
  const subject = `RSVP Required - ${data.eventName} | HTP 2026`;
  
  const html = baseTemplate(`
    <h2 style="color:#9b7dff;font-size:14px;margin:0 0 12px;">Confirm Your Attendance</h2>
    <p style="margin:0 0 8px;">Hi ${data.name},</p>
    <p style="margin:0 0 16px;">Please confirm your attendance for <strong>${data.eventName}</strong>.</p>
    ${deadlineStr ? `<p style="margin:0 0 8px;color:#c6b8e8;">Please respond by: <strong>${deadlineStr}</strong></p>` : ''}
    <p style="margin:0 0 16px;color:#c6b8e8;">Log in to your dashboard to confirm or decline.</p>
    <a href="${process.env.FRONTEND_URL}/dashboard" style="display:inline-block;background:#6f35ff;color:#fff;padding:12px 24px;text-decoration:none;font-weight:bold;margin:8px 0;">Confirm Attendance</a>
    <p style="margin:16px 0 0;color:#c6b8e8;font-size:11px;">If your plans have changed, please decline so we can accommodate other participants.</p>
  `);
  return sendEmail({ to, subject, html, type: 'rsvp_request', userId, metadata: { eventName: data.eventName } });
}

// ── Campaign template wrapper 
// Wraps campaign body content in the standard HTP email template
export function campaignTemplate(bodyHtml) {
  const content = `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border:1px solid #2e2350;border-radius:4px;background:rgba(18,12,40,0.95);">
    <tr><td style="padding:20px;">
      <div style="font-size:13px;color:#c6b8e8;line-height:1.8;font-family:'Courier New',Courier,monospace;">
        ${bodyHtml}
      </div>
    </td></tr>
  </table>`;
  return baseTemplate(content);
}
