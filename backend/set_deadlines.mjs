import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
import Redis from 'ioredis';

const deadlines = {
  DAY1: '2026-07-03T23:59:59+05:30', // Expert Talk Jul 5 → deadline Jul 3
  DAY2: '2026-07-04T23:59:59+05:30', // Masterclass Jul 6 → deadline Jul 4
  DAY3: '2026-07-05T23:59:59+05:30', // CSS Battle Jul 7 → deadline Jul 5
  DAY4: '2026-07-06T23:59:59+05:30', // CTF Jul 8 → deadline Jul 6
  DAY5: '2026-07-07T23:59:59+05:30', // Hackathon Jul 9 → deadline Jul 7
};

for (const [day, deadline] of Object.entries(deadlines)) {
  const result = await prisma.event.updateMany({
    where: { day },
    data: { rsvpDeadline: new Date(deadline) },
  });
  console.log(day, '→ deadline:', deadline.slice(0, 10), '| updated:', result.count);
}

const redis = new Redis(process.env.REDIS_URL);
await redis.del('htp:events:list');
console.log('Cache cleared');
redis.disconnect();
await prisma.$disconnect();
