import { prisma } from '../config/db.js';
import { ok, notFound } from '../utils/response.js';

export async function myCertificates(req, res) {
  const certs = await prisma.certificate.findMany({
    where: { userId: req.user.id, status: { in: ['GENERATED', 'ISSUED'] } },
  });
  return ok(res, { certificates: certs });
}

export async function verify(req, res) {
  const cert = await prisma.certificate.findUnique({
    where: { certNumber: req.params.certNumber },
    include: {
      user: { select: { htpId: true, profile: { select: { fullName: true } } } },
    },
  });
  if (!cert || cert.status === 'REVOKED') return notFound(res, 'Certificate not found or revoked');
  return ok(res, { valid: true, certificate: cert });
}
