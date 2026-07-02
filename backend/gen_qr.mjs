import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomBytes } from 'crypto';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const confirmed = await prisma.registration.findMany({
  where: { status: 'RSVP_CONFIRMED' },
  select: { id: true, userId: true, eventId: true },
});

let created = 0;
for (const r of confirmed) {
  const existing = await prisma.qrToken.findFirst({
    where: { userId: r.userId, eventId: r.eventId, status: 'ACTIVE' },
  });
  if (!existing) {
    await prisma.qrToken.upsert({
      where: { registrationId: r.id },
      create: {
        userId: r.userId,
        eventId: r.eventId,
        registrationId: r.id,
        token: randomBytes(32).toString('hex'),
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
      update: {
        token: randomBytes(32).toString('hex'),
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    created++;
  }
}
console.log('Pre-generated QR tokens:', created);
console.log('Total RSVP_CONFIRMED:', confirmed.length, '| All now have QR tokens');
await prisma.$disconnect();
