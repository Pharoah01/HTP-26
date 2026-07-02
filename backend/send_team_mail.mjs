import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const team = await prisma.team.findFirst({ where: { name: { contains: 'Flag Chasers', mode: 'insensitive' } }, include: { members: { include: { user: { select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } } } } } } });
const event = await prisma.event.findFirst({ where: { name: { contains: 'CTF', mode: 'insensitive' } } });

console.log('Team:', team.name, '| Members:', team.members.length);

const { sendRegistrationConfirmed } = await import('./src/services/email.js');

for (const m of team.members) {
  console.log('Sending to:', m.user.email);
  await sendRegistrationConfirmed(m.user.email, {
    name: m.user.profile?.fullName || m.user.email,
    htpId: m.user.htpId,
    eventName: event.name,
    eventDay: event.day,
    eventDate: new Date(event.date).toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }),
    eventVenue: event.venue,
    format: event.format,
    teamName: team.name,
    rsvpDeadline: event.rsvpDeadline,
    frontendUrl: process.env.FRONTEND_URL,
  }, m.user.id);
  await new Promise(r => setTimeout(r, 2000));
}
console.log('Done - sent to all', team.members.length, 'members');
await prisma.$disconnect();
