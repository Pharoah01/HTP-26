import { prisma } from '../config/db.js';
import { ok, created, notFound } from '../utils/response.js';
import { audit } from '../services/audit.js';

// Public — list active sponsors
export async function listPublic(req, res) {
  const sponsors = await prisma.sponsor.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });
  return ok(res, { sponsors });
}

// Admin — list all sponsors (including inactive)
export async function listAll(req, res) {
  const sponsors = await prisma.sponsor.findMany({
    orderBy: { sortOrder: 'asc' },
  });
  return ok(res, { sponsors });
}

// Admin — create sponsor
export async function create(req, res) {
  const sponsor = await prisma.sponsor.create({
    data: {
      name: req.body.name,
      tier: req.body.tier,
      logoUrl: req.body.logoUrl || null,
      website: req.body.website || null,
      tagline: req.body.tagline || null,
      description: req.body.description || null,
      sortOrder: req.body.sortOrder ?? 0,
      isActive: req.body.isActive ?? true,
    },
  });
  await audit({ actorId: req.user.id, action: 'CREATE', resource: 'sponsor', resourceId: sponsor.id, metadata: { name: sponsor.name, tier: sponsor.tier }, req });
  return created(res, { sponsor });
}

// Admin — update sponsor
export async function update(req, res) {
  const existing = await prisma.sponsor.findUnique({ where: { id: req.params.id } });
  if (!existing) return notFound(res, 'Sponsor not found');

  const sponsor = await prisma.sponsor.update({
    where: { id: req.params.id },
    data: {
      name: req.body.name ?? existing.name,
      tier: req.body.tier ?? existing.tier,
      logoUrl: req.body.logoUrl !== undefined ? req.body.logoUrl : existing.logoUrl,
      website: req.body.website !== undefined ? req.body.website : existing.website,
      tagline: req.body.tagline !== undefined ? req.body.tagline : existing.tagline,
      description: req.body.description !== undefined ? req.body.description : existing.description,
      sortOrder: req.body.sortOrder ?? existing.sortOrder,
      isActive: req.body.isActive ?? existing.isActive,
    },
  });
  await audit({ actorId: req.user.id, action: 'UPDATE', resource: 'sponsor', resourceId: sponsor.id, metadata: { name: sponsor.name }, req });
  return ok(res, { sponsor });
}

// Admin — delete sponsor
export async function remove(req, res) {
  const existing = await prisma.sponsor.findUnique({ where: { id: req.params.id } });
  if (!existing) return notFound(res, 'Sponsor not found');

  await prisma.sponsor.delete({ where: { id: req.params.id } });
  await audit({ actorId: req.user.id, action: 'DELETE', resource: 'sponsor', resourceId: req.params.id, metadata: { name: existing.name }, req });
  return ok(res, {}, 'Sponsor deleted');
}
