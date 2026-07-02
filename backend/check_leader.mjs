import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const team = await prisma.team.findFirst({
  where: { name: { contains: 'Flag Chasers', mode: 'insensitive' } },
  include: { leader: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } }, members: { include: { user: { select: { htpId: true, email: true, profile: { select: { fullName: true } } } } } } },
});
console.log('Team:', team.name);
console.log('Leader:', team.leader.profile?.fullName, '|', team.leader.htpId, '|', team.leader.email);
console.log('Members:');
for (const m of team.members) console.log(' ', m.user.profile?.fullName, '|', m.user.htpId, '| Leader:', m.userId === team.leaderId ? 'YES' : 'no');

// Check if leader got the email
const log = await prisma.emailLog.findFirst({
  where: { to: team.leader.email, type: 'registration_confirmed', status: { in: ['sent', 'retried'] } },
  orderBy: { createdAt: 'desc' },
});
console.log('Leader received email:', log ? 'YES (' + log.status + ')' : 'NO');
await prisma.$disconnect();
