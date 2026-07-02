import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const events = await prisma.event.findMany({
  select: { name: true, day: true, rsvpDeadline: true },
  orderBy: { day: 'asc' },
});

console.log('RSVP Deadlines:');
for (const e of events) {
  const d = e.rsvpDeadline ? new Date(e.rsvpDeadline).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' }) : 'NOT SET';
  console.log(' ', e.name, '(' + e.day + '):', d);
}
await prisma.$disconnect();
