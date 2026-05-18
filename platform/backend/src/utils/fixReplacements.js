import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const replacements = await prisma.replacement.findMany({
    where: { status: { in: ['APPROVED', 'COMPLETED'] }, replacementUserId: { not: null } },
    select: { id: true, eventId: true, originalUserId: true, replacementUserId: true, tempHtpId: true },
  });

  console.log(`Found ${replacements.length} approved/completed replacements to fix`);

  for (const r of replacements) {
    const originalReg = await prisma.registration.findFirst({
      where: { userId: r.originalUserId, eventId: r.eventId },
      select: { id: true, teamId: true, status: true },
    });

    if (!originalReg?.teamId) { console.log(`  Skip ${r.id.slice(0,8)} — no team`); continue; }

    // Remove original from team if still there
    const deleted = await prisma.teamMember.deleteMany({
      where: { teamId: originalReg.teamId, userId: r.originalUserId },
    });
    if (deleted.count > 0) console.log(`  Removed original from team (${r.id.slice(0,8)})`);

    // Cancel original registration if not already
    if (originalReg.status !== 'CANCELLED') {
      await prisma.registration.update({
        where: { id: originalReg.id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      console.log(`  Cancelled original registration (${r.id.slice(0,8)})`);
    }

    // Mark original attendance as REPLACED
    const att = await prisma.attendance.findUnique({
      where: { userId_eventId: { userId: r.originalUserId, eventId: r.eventId } },
    });
    if (att && att.status !== 'REPLACED') {
      await prisma.attendance.update({ where: { id: att.id }, data: { status: 'REPLACED' } });
      console.log(`  Marked attendance REPLACED (${r.id.slice(0,8)})`);
    }
  }

  console.log('Done.');
}

main().catch(console.error).finally(() => prisma.$disconnect());
