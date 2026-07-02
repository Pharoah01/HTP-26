import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
import { sendRegistrationConfirmed } from './src/services/email.js';

// Get all team events
const teamEvents = await prisma.event.findMany({ where: { format: 'TEAM' } });
console.log('Team events:', teamEvents.map(e => e.name).join(', '));

let totalSent = 0;

for (const event of teamEvents) {
  // Get all teams with RSVP_PENDING leaders
  const teams = await prisma.team.findMany({
    where: { eventId: event.id },
    include: {
      leader: { select: { id: true, email: true, htpId: true, profile: { select: { fullName: true } } } },
      members: { include: { user: { select: { htpId: true, profile: { select: { fullName: true } } } } } },
    },
  });

  for (const team of teams) {
    // Only send to leaders who are RSVP_PENDING (confirmed but not yet RSVP'd)
    const reg = await prisma.registration.findFirst({
      where: { userId: team.leaderId, eventId: event.id, status: { in: ['RSVP_PENDING', 'RSVP_CONFIRMED'] } },
    });
    if (!reg) continue;

    const teamMembers = team.members.map(m => ({
      name: m.user.profile?.fullName || 'Unknown',
      htpId: m.user.htpId,
    }));

    console.log('Sending to:', team.leader.email, '| Team:', team.name, '| Members:', teamMembers.length);

    await sendRegistrationConfirmed(team.leader.email, {
      name: team.leader.profile?.fullName || team.leader.email,
      htpId: team.leader.htpId,
      eventName: `RE: ${event.name}`,
      eventDay: event.day,
      eventDate: new Date(event.date).toLocaleDateString('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }),
      eventVenue: event.venue,
      format: event.format,
      teamName: team.name,
      teamMembers,
      rsvpDeadline: event.rsvpDeadline,
      frontendUrl: process.env.FRONTEND_URL,
    }, team.leaderId);

    totalSent++;
    await new Promise(r => setTimeout(r, 2000)); // 2s between each
  }

  console.log(`--- ${event.name}: done ---`);
  await new Promise(r => setTimeout(r, 10000)); // 10s between events
}

console.log('Total sent:', totalSent);
await prisma.$disconnect();
