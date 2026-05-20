import { prisma } from '../config/db.js';
import { ok, created, conflict, fail } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { sendWelcome } from '../services/email.js';

const VALID_YEARS = ['YEAR_I', 'YEAR_II', 'YEAR_III', 'YEAR_IV'];
const PHONE_RE = /^[6-9]\d{9}$/; // Indian 10-digit mobile number

export async function complete(req, res) {
  const existing = await prisma.profile.findUnique({ where: { userId: req.user.id } });
  if (existing) return conflict(res, 'CONFLICT', 'Profile already completed');

  if (req.body.yearOfStudy && !VALID_YEARS.includes(req.body.yearOfStudy)) {
    return fail(res, 422, 'VALIDATION_ERROR', 'Invalid year of study');
  }

  if (req.body.phone && !PHONE_RE.test(req.body.phone.replace(/\s/g, ''))) {
    return fail(res, 422, 'VALIDATION_ERROR', 'Phone number must be a valid 10-digit Indian mobile number');
  }

  // Check phone uniqueness
  if (req.body.phone) {
    const phoneClean = req.body.phone.replace(/\s/g, '');
    const existingPhone = await prisma.profile.findUnique({ where: { phone: phoneClean } });
    if (existingPhone) return conflict(res, 'CONFLICT', 'This phone number is already registered with another account');
    req.body.phone = phoneClean;
  }

  const profile = await prisma.$transaction(async (tx) => {
    const p = await tx.profile.create({ data: { userId: req.user.id, ...req.body } });
    await tx.user.update({ where: { id: req.user.id }, data: { profileComplete: true } });
    return p;
  });

  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'profile', resourceId: profile.id, req });


  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { email: true, htpId: true },
    });
    sendWelcome(user.email, {
      name: req.body.fullName,
      htpId: user.htpId,
      frontendUrl: process.env.FRONTEND_URL,
    }, req.user.id);
  } catch { /* ignore */ }

  return created(res, { profile }, 'Profile completed');
}

export async function get(req, res) {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, htpId: true, email: true, role: true, createdAt: true, profile: true },
  });
  return ok(res, { user });
}

export async function update(req, res) {
  if (req.body.yearOfStudy && !VALID_YEARS.includes(req.body.yearOfStudy)) {
    return fail(res, 422, 'VALIDATION_ERROR', 'Invalid year of study');
  }

  if (req.body.phone && !PHONE_RE.test(req.body.phone.replace(/\s/g, ''))) {
    return fail(res, 422, 'VALIDATION_ERROR', 'Phone number must be a valid 10-digit Indian mobile number');
  }

  // Check phone uniqueness (exclude current user's own phone)
  if (req.body.phone) {
    const phoneClean = req.body.phone.replace(/\s/g, '');
    const existingPhone = await prisma.profile.findUnique({ where: { phone: phoneClean } });
    if (existingPhone && existingPhone.userId !== req.user.id) {
      return conflict(res, 'CONFLICT', 'This phone number is already registered with another account');
    }
    req.body.phone = phoneClean;
  }

  const profile = await prisma.profile.update({ where: { userId: req.user.id }, data: req.body });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'profile', resourceId: profile.id, req });
  return ok(res, { profile }, 'Profile updated');
}
