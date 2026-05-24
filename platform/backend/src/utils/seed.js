import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  // Seed events
  const eventData = [
    {
      slug: 'expert-talk', name: 'Expert Talk', day: 'DAY1',
      description: 'Industry expert cybersecurity session.',
      date: new Date('2026-06-22'), startTime: new Date('2026-06-22T09:30:00+05:30'),
      endTime: new Date('2026-06-22T13:00:00+05:30'),
      venue: 'Soundarabai Auditorium', format: 'INDIVIDUAL', capacity: 160, isOpen: true,
      posterUrl: '/brochures/Expert-tak.jpeg',
      plusCode: 'V6CF+RVM', building: 'Main Block', floor: 'Ground Floor', room: 'Soundarabai Auditorium',
      venueInstructions: 'Enter through Main Gate. Auditorium is on the left after the reception.',
      mapsUrl: 'https://maps.google.com/?q=V6CF%2BRVM+Sathyabama+University+Chennai', reportingTime: '9:00 AM',
    },
    {
      slug: 'masterclass', name: 'Masterclass', day: 'DAY2',
      description: 'Advanced cybersecurity masterclass for students.',
      date: new Date('2026-06-23'), startTime: new Date('2026-06-23T09:30:00+05:30'),
      endTime: new Date('2026-06-23T17:00:00+05:30'),
      venue: 'Soundarabai Auditorium', format: 'INDIVIDUAL', capacity: 160, isOpen: true,
      posterUrl: '/brochures/masterclass.jpeg',
      plusCode: 'V6CF+RVM', building: 'Main Block', floor: 'Ground Floor', room: 'Soundarabai Auditorium',
      venueInstructions: 'Enter through Main Gate. Auditorium is on the left after the reception.',
      mapsUrl: 'https://maps.google.com/?q=V6CF%2BRVM+Sathyabama+University+Chennai', reportingTime: '9:00 AM',
    },
    {
      slug: 'css-battle', name: 'CSS Battle', day: 'DAY3',
      description: 'Recreate visual targets using only HTML/CSS.',
      date: new Date('2026-06-24'), startTime: new Date('2026-06-24T10:00:00+05:30'),
      endTime: new Date('2026-06-24T16:00:00+05:30'),
      venue: 'Career Nexus Hub', format: 'TEAM', capacity: 160, teamMinSize: 1, teamMaxSize: 2, isOpen: true,
      posterUrl: '/brochures/css-battle.jpeg',
      plusCode: 'V6C9+9W7', building: 'Career Nexus Hub', floor: '1st Floor', room: 'Lab',
      venueInstructions: 'Career Nexus Hub is near the North Gate entrance.',
      mapsUrl: 'https://maps.google.com/?q=V6C9%2B9W7+Sathyabama+University+Chennai', reportingTime: '9:30 AM',
    },
    {
      slug: 'ctf', name: 'Wargames CTF', day: 'DAY4',
      description: 'Hands-on cyber challenge across web, crypto, forensics, and OSINT.',
      date: new Date('2026-06-25'), startTime: new Date('2026-06-25T09:30:00+05:30'),
      endTime: new Date('2026-06-25T18:00:00+05:30'),
      venue: 'Career Nexus Hub', format: 'TEAM', capacity: 160, teamMinSize: 2, teamMaxSize: 4, isOpen: true,
      posterUrl: '/brochures/Wargames-CTF.jpeg',
      plusCode: 'V6C9+9W7', building: 'Career Nexus Hub', floor: '1st Floor', room: 'Lab',
      venueInstructions: 'Career Nexus Hub is near the North Gate entrance.',
      mapsUrl: 'https://maps.google.com/?q=V6C9%2B9W7+Sathyabama+University+Chennai', reportingTime: '9:00 AM',
    },
    {
      slug: 'hackathon', name: 'ZeroX Hackathon', day: 'DAY5',
      description: '24-hour build sprint to prototype solutions for real problems.',
      date: new Date('2026-06-26'), startTime: new Date('2026-06-26T08:00:00+05:30'),
      endTime: new Date('2026-06-27T08:00:00+05:30'),
      venue: 'Career Nexus Hub', format: 'TEAM', capacity: 160, teamMinSize: 2, teamMaxSize: 4, isOpen: true,
      posterUrl: '/brochures/Zero-X-Hackathon.jpeg',
      plusCode: 'V6C9+9W7', building: 'Career Nexus Hub', floor: '1st Floor', room: 'Lab',
      venueInstructions: 'Career Nexus Hub is near the North Gate entrance. 24-hour access provided.',
      mapsUrl: 'https://maps.google.com/?q=V6C9%2B9W7+Sathyabama+University+Chennai', reportingTime: '7:30 AM',
    },
  ];

  for (const ev of eventData) {
    await prisma.event.upsert({
      where: { slug: ev.slug },
      create: ev,
      update: ev,
    });
  }

  console.log('✓ Events seeded');
  console.log('✓ To create admin: update a user role to ADMIN via psql or prisma studio');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
