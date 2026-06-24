import { prisma } from '../config/db.js';
import { ok, created, conflict, fail } from '../utils/response.js';
import { audit } from '../services/audit.js';
import { sendWelcome } from '../services/email.js';

const VALID_YEARS = ['YEAR_I', 'YEAR_II', 'YEAR_III', 'YEAR_IV'];
const PHONE_RE = /^[6-9]\d{9}$/; // Indian 10-digit mobile number

export async function complete(req, res) {
  const existing = await prisma.profile.findUnique({ where: { userId: req.user.id } });
  if (existing) return conflict(res, 'CONFLICT', 'Profile already completed');

  // Validate required fields
  const { fullName, phone, city, userType, yearOfStudy, department, collegeName, designation, organization } = req.body;
  if (!fullName?.trim()) return fail(res, 422, 'VALIDATION_ERROR', 'Full name is required');
  if (!phone?.trim()) return fail(res, 422, 'VALIDATION_ERROR', 'Phone number is required');
  if (!city?.trim()) return fail(res, 422, 'VALIDATION_ERROR', 'City is required');
  if (!userType || !['STUDENT', 'PROFESSIONAL'].includes(userType)) return fail(res, 422, 'VALIDATION_ERROR', 'User type is required');

  if (userType === 'STUDENT') {
    if (!yearOfStudy || !VALID_YEARS.includes(yearOfStudy)) return fail(res, 422, 'VALIDATION_ERROR', 'Valid year of study is required');
    if (!department?.trim()) return fail(res, 422, 'VALIDATION_ERROR', 'Department is required');
    if (!collegeName?.trim()) return fail(res, 422, 'VALIDATION_ERROR', 'College name is required');
  } else {
    if (!designation?.trim()) return fail(res, 422, 'VALIDATION_ERROR', 'Designation is required');
    if (!organization?.trim()) return fail(res, 422, 'VALIDATION_ERROR', 'Organization is required');
  }

  if (req.body.yearOfStudy && !VALID_YEARS.includes(req.body.yearOfStudy)) {
    return fail(res, 422, 'VALIDATION_ERROR', 'Invalid year of study');
  }

  if (!PHONE_RE.test(phone.replace(/\s/g, ''))) {
    return fail(res, 422, 'VALIDATION_ERROR', 'Invalid phone number (10-digit Indian mobile required)');
  }

  // Check phone uniqueness
  const phoneClean = phone.replace(/\s/g, '');
  const existingPhone = await prisma.profile.findFirst({ where: { phone: phoneClean } });
  if (existingPhone) return conflict(res, 'CONFLICT', 'Phone number already in use');

  const profileData = {
    userId: req.user.id,
    fullName: fullName.trim(),
    phone: phoneClean,
    city: city.trim(),
    userType,
    ...(userType === 'STUDENT'
      ? { yearOfStudy, department: department.trim(), collegeName: collegeName.trim() }
      : { designation: designation.trim(), organization: organization.trim() }),
  };

  const profile = await prisma.$transaction(async (tx) => {
    const p = await tx.profile.create({ data: profileData });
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
    return fail(res, 422, 'VALIDATION_ERROR', 'Invalid phone number');
  }

  // Check phone uniqueness (exclude current user's own phone)
  if (req.body.phone) {
    const phoneClean = req.body.phone.replace(/\s/g, '');
    const existingPhone = await prisma.profile.findFirst({ where: { phone: phoneClean } });
    if (existingPhone && existingPhone.userId !== req.user.id) {
      return conflict(res, 'CONFLICT', 'Phone number already in use');
    }
    req.body.phone = phoneClean;
  }

  // Whitelist allowed fields — prevent mass assignment
  const allowed = ['phone', 'city', 'yearOfStudy', 'department', 'collegeName', 'designation', 'organization'];
  const updateData = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) updateData[key] = req.body[key];
  }

  const existing = await prisma.profile.findUnique({ where: { userId: req.user.id } });
  if (!existing) return fail(res, 404, 'NOT_FOUND', 'Profile not found. Please complete your profile first.');

  const profile = await prisma.profile.update({ where: { userId: req.user.id }, data: updateData });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'profile', resourceId: profile.id, req });
  return ok(res, { profile }, 'Profile updated');
}
