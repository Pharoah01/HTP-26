/**
 * promoteSuperAdmin.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Promotes an existing user to SUPER_ADMIN role.
 *
 * Usage:
 *   cd backend && node src/utils/promoteSuperAdmin.js <email_or_htpId>
 *
 * Example:
 *   node src/utils/promoteSuperAdmin.js elavarasanjaswanth001@gmail.com
 *   node src/utils/promoteSuperAdmin.js HTP-2026-QBVK
 */

import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const identifier = process.argv[2];
  if (!identifier) {
    console.error('Usage: node src/utils/promoteSuperAdmin.js <email_or_htpId>');
    process.exit(1);
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { email: identifier },
        { htpId: identifier.toUpperCase() },
      ],
    },
    select: { id: true, email: true, htpId: true, role: true },
  });

  if (!user) {
    console.error(`User not found: ${identifier}`);
    process.exit(1);
  }

  if (user.role === 'SUPER_ADMIN') {
    console.log(`${user.email} (${user.htpId}) is already SUPER_ADMIN`);
    process.exit(0);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { role: 'SUPER_ADMIN' },
  });

  console.log(`Promoted to SUPER_ADMIN:`);
  console.log(`  Email:  ${user.email}`);
  console.log(`  HTP-ID: ${user.htpId}`);
  console.log(`  Old role: ${user.role}`);
  console.log(`  New role: SUPER_ADMIN`);
}

main()
  .catch((err) => { console.error('Failed:', err.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
