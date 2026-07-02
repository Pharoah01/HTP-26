import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const event = await prisma.event.findFirst({ where: { name: { contains: 'Hackathon', mode: 'insensitive' } } });

const regs = await prisma.registration.findMany({
  where: { eventId: event.id, status: { notIn: ['CANCELLED', 'REJECTED'] } },
  include: { user: { select: { profile: { select: { department: true } } } } },
});

const deptMap = {};
for (const r of regs) {
  const dept = r.user?.profile?.department || 'Not specified';
  deptMap[dept] = (deptMap[dept] || 0) + 1;
}

console.log('ZeroX Hackathon — Departments (' + regs.length + ' participants):');
const sorted = Object.entries(deptMap).sort((a, b) => b[1] - a[1]);
for (const [dept, count] of sorted) {
  console.log(' ', dept, ':', count);
}
await prisma.$disconnect();
