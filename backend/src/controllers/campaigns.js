import { prisma } from '../config/db.js';
import { ok, created, notFound, badRequest } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { sendEmail } from '../services/email.js';
import { logger } from '../utils/logger.js';
import { campaignTemplate } from '../services/email.js';


export async function list(req, res) {
  const { status, page = 1, limit = 20 } = req.query;
  const where = {};
  if (status) where.status = status;

  const [campaigns, total] = await Promise.all([
    prisma.emailCampaign.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: Number(limit),
    }),
    prisma.emailCampaign.count({ where }),
  ]);

  return ok(res, { campaigns }, null, { page: Number(page), limit: Number(limit), total });
}


export async function create(req, res) {
  const { name, subject, body, filters, scheduledAt } = req.body;

  const campaign = await prisma.emailCampaign.create({
    data: {
      name: name || `Campaign ${new Date().toLocaleDateString()}`,
      subject,
      body,
      filters: filters || {},
      status: scheduledAt ? 'scheduled' : 'draft',
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      createdById: req.user.id,
    },
  });

  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'email_campaign', resourceId: campaign.id, metadata: { name: campaign.name, filters }, req });
  return created(res, { campaign });
}


export async function update(req, res) {
  const campaign = await prisma.emailCampaign.findUnique({ where: { id: req.params.id } });
  if (!campaign) return notFound(res, 'Campaign not found');
  if (campaign.status === 'sent' || campaign.status === 'sending') {
    return badRequest(res, 'Cannot edit a sent or sending campaign');
  }

  const updated = await prisma.emailCampaign.update({
    where: { id: req.params.id },
    data: {
      name: req.body.name ?? campaign.name,
      subject: req.body.subject ?? campaign.subject,
      body: req.body.body ?? campaign.body,
      filters: req.body.filters ?? campaign.filters,
      scheduledAt: req.body.scheduledAt ? new Date(req.body.scheduledAt) : campaign.scheduledAt,
      status: req.body.scheduledAt ? 'scheduled' : campaign.status,
    },
  });

  return ok(res, { campaign: updated });
}


export async function previewRecipients(req, res) {
  const { filters } = req.body;
  const recipients = await resolveRecipients(filters);
  return ok(res, {
    count: recipients.length,
    sample: recipients.slice(0, 100).map(r => ({ name: r.name, email: r.email, htpId: r.htpId })),
  });
}


export async function send(req, res) {
  const campaign = await prisma.emailCampaign.findUnique({ where: { id: req.params.id } });
  if (!campaign) return notFound(res, 'Campaign not found');
  if (campaign.status === 'sent' || campaign.status === 'sending') {
    return badRequest(res, 'Campaign already sent');
  }

  // Resolve recipients
  const recipients = await resolveRecipients(campaign.filters);
  if (recipients.length === 0) return badRequest(res, 'No recipients match the filters');

  // Mark as sending
  await prisma.emailCampaign.update({
    where: { id: campaign.id },
    data: { status: 'sending', recipientCount: recipients.length },
  });

  // Send in batches (non-blocking) — include sender email for verification copy
  const senderEmail = req.user.email;
  sendBatch(campaign, recipients, senderEmail).catch((err) => {
    logger.error('Campaign send failed', { campaignId: campaign.id, error: err.message });
  });

  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'email_campaign_send', resourceId: campaign.id, metadata: { recipientCount: recipients.length }, req });

  return ok(res, { status: 'sending', recipientCount: recipients.length });
}


export async function remove(req, res) {
  const campaign = await prisma.emailCampaign.findUnique({ where: { id: req.params.id } });
  if (!campaign) return notFound(res, 'Campaign not found');
  if (campaign.status === 'sending') return badRequest(res, 'Cannot delete while sending');

  await prisma.emailCampaign.delete({ where: { id: req.params.id } });
  await audit({ actorId: req.user.id, action: 'DELETE', resource: 'email_campaign', resourceId: req.params.id, req });
  return ok(res, {}, 'Campaign deleted');
}


export async function listTemplates(req, res) {
  const templates = await prisma.emailTemplate.findMany({ orderBy: { createdAt: 'desc' } });
  return ok(res, { templates });
}

export async function createTemplate(req, res) {
  const { name, subject, body, category } = req.body;
  const template = await prisma.emailTemplate.create({
    data: { name, subject, body, category: category || 'general', createdById: req.user.id },
  });
  return created(res, { template });
}

export async function updateTemplate(req, res) {
  const template = await prisma.emailTemplate.findUnique({ where: { id: req.params.id } });
  if (!template) return notFound(res, 'Template not found');
  if (template.isSystem) return badRequest(res, 'Cannot edit system templates');

  const updated = await prisma.emailTemplate.update({
    where: { id: req.params.id },
    data: { name: req.body.name, subject: req.body.subject, body: req.body.body, category: req.body.category },
  });
  return ok(res, { template: updated });
}

export async function deleteTemplate(req, res) {
  const template = await prisma.emailTemplate.findUnique({ where: { id: req.params.id } });
  if (!template) return notFound(res, 'Template not found');
  if (template.isSystem) return badRequest(res, 'Cannot delete system templates');

  await prisma.emailTemplate.delete({ where: { id: req.params.id } });
  return ok(res, {}, 'Template deleted');
}


async function resolveRecipients(filters) {
  const where = { isActive: true, profileComplete: true };
  const registrationWhere = {};

  // All users mode — every user with a complete profile
  if (filters.allUsers) {
    const allUsers = await prisma.user.findMany({
      where,
      select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } },
    });
    const seen = new Set();
    return allUsers.filter(u => {
      if (seen.has(u.email)) return false;
      seen.add(u.email);
      return true;
    }).map(u => ({
      id: u.id,
      email: u.email,
      htpId: u.htpId,
      name: u.profile?.fullName || '',
    }));
  }

  // Not registered for a specific event — users who have NOT registered
  if (filters.notRegisteredForEvent) {
    const registeredUserIds = await prisma.registration.findMany({
      where: { eventId: filters.notRegisteredForEvent, status: { notIn: ['CANCELLED', 'REJECTED'] } },
      select: { userId: true },
    });
    const excludeIds = new Set(registeredUserIds.map(r => r.userId));

    const allUsers = await prisma.user.findMany({
      where,
      select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } },
    });

    return allUsers
      .filter(u => !excludeIds.has(u.id))
      .map(u => ({
        id: u.id,
        email: u.email,
        htpId: u.htpId,
        name: u.profile?.fullName || '',
      }));
  }

  // Not registered for ANY event — users who haven't registered for any event at all
  if (filters.notRegisteredForAnyEvent) {
    const registeredUserIds = await prisma.registration.findMany({
      where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
      select: { userId: true },
      distinct: ['userId'],
    });
    const excludeIds = new Set(registeredUserIds.map(r => r.userId));

    const allUsers = await prisma.user.findMany({
      where,
      select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } },
    });

    return allUsers
      .filter(u => !excludeIds.has(u.id))
      .map(u => ({
        id: u.id,
        email: u.email,
        htpId: u.htpId,
        name: u.profile?.fullName || '',
      }));
  }

  // Role filter — send to specific roles (Mods, Admin, Super Admin)
  if (filters.role) {
    const roleUsers = await prisma.user.findMany({
      where: { ...where, role: filters.role },
      select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } },
    });
    return roleUsers.map(u => ({
      id: u.id,
      email: u.email,
      htpId: u.htpId,
      name: u.profile?.fullName || '',
    }));
  }

  // User type filter — send to students or professionals
  if (filters.userType) {
    const typeUsers = await prisma.user.findMany({
      where: { ...where, profile: { userType: filters.userType } },
      select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } },
    });
    return typeUsers.map(u => ({
      id: u.id,
      email: u.email,
      htpId: u.htpId,
      name: u.profile?.fullName || '',
    }));
  }

  // Event filter
  if (filters.eventId) registrationWhere.eventId = filters.eventId;

  // Status filter
  if (filters.status) {
    registrationWhere.status = Array.isArray(filters.status) ? { in: filters.status } : filters.status;
  }

  // Team filter
  if (filters.teamId) registrationWhere.teamId = filters.teamId;
  if (filters.teamLeadersOnly) {
    // Will filter after query
  }

  // Specific users
  if (filters.htpIds && filters.htpIds.length > 0) {
    where.htpId = { in: filters.htpIds };
  }
  if (filters.emails && filters.emails.length > 0) {
    where.email = { in: filters.emails };
  }

  let users;

  if (Object.keys(registrationWhere).length > 0) {
    // Filter by registration criteria
    const registrations = await prisma.registration.findMany({
      where: registrationWhere,
      include: { user: { select: { id: true, email: true, htpId: true, isActive: true, profile: { select: { fullName: true } } } } },
      distinct: ['userId'],
    });

    users = registrations
      .filter(r => r.user.isActive)
      .map(r => ({
        id: r.user.id,
        email: r.user.email,
        htpId: r.user.htpId,
        name: r.user.profile?.fullName || '',
        eventName: '', // Will be enriched if needed
        teamName: '',
      }));

    // Team leaders only filter
    if (filters.teamLeadersOnly) {
      const leaderIds = await prisma.team.findMany({
        where: filters.eventId ? { eventId: filters.eventId } : {},
        select: { leaderId: true },
      });
      const leaderSet = new Set(leaderIds.map(t => t.leaderId));
      users = users.filter(u => leaderSet.has(u.id));
    }
  } else {
    // All participants
    const allUsers = await prisma.user.findMany({
      where: { ...where, role: 'PARTICIPANT' },
      select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } },
    });
    users = allUsers.map(u => ({
      id: u.id,
      email: u.email,
      htpId: u.htpId,
      name: u.profile?.fullName || '',
    }));
  }

  // Deduplicate by email
  const seen = new Set();
  return users.filter(u => {
    if (seen.has(u.email)) return false;
    seen.add(u.email);
    return true;
  });
}


async function sendBatch(campaign, recipients, senderEmail) {
  const BATCH_SIZE = 10;       // Send 10 at a time
  const BATCH_DELAY_MS = 5000; // 5 seconds between batches (~10 emails per 5s gap = ~40/min, within Gmail OAuth limit of ~60/min)
  let sentCount = 0;
  let failedCount = 0;

  // Send a verification copy to SUPER_ADMIN first
  if (senderEmail) {
    try {
      const subject = `[CAMPAIGN COPY] ${replaceVariables(campaign.subject, recipients[0] || {})}`;
      const rawBody = replaceVariables(campaign.body, recipients[0] || {});
      const html = campaignTemplate(`<p style="color:#6f35ff;font-size:12px;border-bottom:1px solid #333;padding-bottom:8px;margin-bottom:16px;">📋 This is your verification copy. Campaign: "${campaign.name || campaign.subject}" — Sending to ${recipients.length} recipients.</p>${rawBody}`);
      await sendEmail({
        to: senderEmail,
        subject,
        html,
        type: 'campaign_copy',
        metadata: { campaignId: campaign.id, campaignName: campaign.name, recipientCount: recipients.length },
      });
    } catch (err) {
      logger.warn('Failed to send campaign verification copy', { error: err.message });
    }
  }

  for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
    const batch = recipients.slice(i, i + BATCH_SIZE);

    await Promise.allSettled(
      batch.map(async (recipient, idx) => {
        try {
          // Stagger within batch — 500ms between each email (10 emails × 500ms = 5s per batch + 5s gap = ~40 emails/min)
          if (idx > 0) await new Promise(resolve => setTimeout(resolve, 500));

          // Replace variables in subject and body
          const subject = replaceVariables(campaign.subject, recipient);
          const rawBody = replaceVariables(campaign.body, recipient);
          const html = campaignTemplate(rawBody);

          await sendEmail({
            to: recipient.email,
            subject,
            html,
            type: 'campaign',
            userId: recipient.id,
            metadata: { campaignId: campaign.id, campaignName: campaign.name },
          });
          sentCount++;
        } catch {
          failedCount++;
        }
      })
    );

    // Update progress
    await prisma.emailCampaign.update({
      where: { id: campaign.id },
      data: { sentCount, failedCount },
    });

    // Delay between batches
    if (i + BATCH_SIZE < recipients.length) {
      await new Promise(resolve => setTimeout(resolve, BATCH_DELAY_MS));
    }
  }

  // Mark as sent
  await prisma.emailCampaign.update({
    where: { id: campaign.id },
    data: { status: 'sent', sentAt: new Date(), sentCount, failedCount },
  });

  logger.info('Campaign sent', { campaignId: campaign.id, sentCount, failedCount });
}


function replaceVariables(text, recipient) {
  return text
    .replace(/\{\{name\}\}/g, recipient.name || 'Participant')
    .replace(/\{\{email\}\}/g, recipient.email || '')
    .replace(/\{\{htp_id\}\}/g, recipient.htpId || '')
    .replace(/\{\{event_name\}\}/g, recipient.eventName || '')
    .replace(/\{\{team_name\}\}/g, recipient.teamName || '')
    .replace(/\{\{venue\}\}/g, recipient.venue || '')
    .replace(/\{\{reporting_time\}\}/g, recipient.reportingTime || '');
}
