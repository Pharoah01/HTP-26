import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const event = await prisma.event.findFirst({ where: { name: { contains: 'Hackathon', mode: 'insensitive' } } });

// All team leaders with RSVP_PENDING (confirmed by admin)
const teams = await prisma.team.findMany({ where: { eventId: event.id }, select: { leaderId: true } });
const leaderIds = teams.map(t => t.leaderId);

const confirmedLeaders = await prisma.registration.findMany({
  where: { eventId: event.id, userId: { in: leaderIds }, status: 'RSVP_PENDING' },
  include: { user: { select: { email: true, htpId: true } } },
});

const leaderEmails = [...new Set(confirmedLeaders.map(r => r.user.email))];

let received = 0;
let missing = [];
for (const email of leaderEmails) {
  const log = await prisma.emailLog.findFirst({
    where: { to: email, type: 'registration_confirmed', status: { in: ['sent', 'retried'] } },
    orderBy: { createdAt: 'desc' },
  });
  if (log) received++;
  else missing.push(email);
}

console.log('=== HACKATHON MAIL CHECK ===');
console.log('Event:', event.name);
console.log('Leaders with RSVP_PENDING:', leaderEmails.length);
console.log('Received email:', received);
console.log('Missing:', missing.length);
if (missing.length > 0) {
  console.log('Missing emails:');
  for (const m of missing) console.log(' ', m);
}

// Quota
const today = new Date();
today.setHours(0, 0, 0, 0);
const sent = await prisma.emailLog.count({ where: { status: 'sent', createdAt: { gte: today } } });
console.log('\n=== QUOTA ===');
console.log('Sent today:', sent);
console.log('Remaining:', 500 - sent);

await prisma.$disconnect();
