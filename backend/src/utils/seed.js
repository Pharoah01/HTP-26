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
      description: 'Industry experts share real-world cybersecurity insights, career paths, and emerging threat landscapes. Open to all students and professionals. A big opportunity for NETWORKING.',
      date: new Date('2026-07-04'), startTime: new Date('2026-07-04T09:30:00+05:30'),
      endTime: new Date('2026-07-04T16:00:00+05:30'),
      venue: 'Soundrabai Auditorium', format: 'INDIVIDUAL', capacity: 150, isOpen: true,
      posterUrl: '/brochures/Expert-tak.jpeg',
      plusCode: 'V6CF+RVM', building: 'SCAS Block', floor: 'Third Floor', room: 'Soundrabai Auditorium',
      venueInstructions: 'Sathyabama University is located on Rajiv Gandhi Salai (Old Mahabalipuram Road) in Semmancheri, Chennai. Enter through Main Gate. SCAS Block is on the left.',
      mapsUrl: 'https://maps.app.goo.gl/URN96k3zEM2uxwEs9?g_st=aw', reportingTime: '8:30 AM',
    },
    {
      slug: 'masterclass', name: 'Masterclass', day: 'DAY2',
      description: 'Hands-on advanced cybersecurity workshop covering penetration testing, vulnerability assessment, and defensive security techniques. Open to students only.',
      date: new Date('2026-07-06'), startTime: new Date('2026-07-06T09:00:00+05:30'),
      endTime: new Date('2026-07-06T16:30:00+05:30'),
      venue: 'Soundrabai Auditorium', format: 'INDIVIDUAL', capacity: 150, isOpen: true,
      posterUrl: '/brochures/masterclass.jpeg',
      plusCode: 'V6CF+RVM', building: 'SCAS Block', floor: 'Third Floor', room: 'Soundrabai Auditorium',
      venueInstructions: 'Sathyabama University is located on Rajiv Gandhi Salai (Old Mahabalipuram Road) in Semmancheri, Chennai. Enter through Main Gate. SCAS Block is on the left.',
      mapsUrl: 'https://maps.app.goo.gl/URN96k3zEM2uxwEs9?g_st=aw', reportingTime: '8:30 AM',
    },
    {
      slug: 'css-battle', name: 'CSS Battle', day: 'DAY3',
      description: 'Recreate visual targets using only HTML and CSS. Compete for pixel-perfect accuracy in timed challenges. Teams of 1-2 students.',
      date: new Date('2026-07-07'), startTime: new Date('2026-07-07T09:00:00+05:30'),
      endTime: new Date('2026-07-07T16:30:00+05:30'),
      venue: 'Career Nexus Hub', format: 'TEAM', capacity: 80, teamMinSize: 1, teamMaxSize: 2, isOpen: true,
      posterUrl: '/brochures/css-battle.jpeg',
      plusCode: 'V6C9+9W7', building: 'Career Nexus Hub', floor: '1st Floor', room: 'Lab',
      venueInstructions: 'Sathyabama University is located on Rajiv Gandhi Salai (Old Mahabalipuram Road) in Semmancheri, Chennai.',
      mapsUrl: 'https://maps.app.goo.gl/URN96k3zEM2uxwEs9?g_st=aw', reportingTime: '8:30 AM',
    },
    {
      slug: 'ctf', name: 'Wargames CTF', day: 'DAY4',
      description: 'Capture The Flag competition featuring web exploitation, cryptography, forensics, OSINT, reverse engineering and more challenges. Teams of 2-4 students.',
      date: new Date('2026-07-08'), startTime: new Date('2026-07-08T09:00:00+05:30'),
      endTime: new Date('2026-07-08T16:30:00+05:30'),
      venue: 'Career Nexus Hub', format: 'TEAM', capacity: 160, teamMinSize: 2, teamMaxSize: 4, isOpen: true,
      posterUrl: '/brochures/Wargames-CTF.jpeg',
      plusCode: 'V6C9+9W7', building: 'Career Nexus Hub', floor: '1st Floor', room: 'Lab',
      venueInstructions: 'Sathyabama University is located on Rajiv Gandhi Salai (Old Mahabalipuram Road) in Semmancheri, Chennai.',
      mapsUrl: 'https://maps.app.goo.gl/URN96k3zEM2uxwEs9?g_st=aw', reportingTime: '8:30 AM',
    },
    {
      slug: 'hackathon', name: 'ZeroX Hackathon', day: 'DAY5',
      description: '24-hour build sprint where teams prototype innovative solutions to real-world problem statements. Teams of 2-4 students.',
      date: new Date('2026-07-09'), startTime: new Date('2026-07-09T09:00:00+05:30'),
      endTime: new Date('2026-06-10T11:30:00+05:30'),
      venue: 'Career Nexus Hub', format: 'TEAM', capacity: 160, teamMinSize: 2, teamMaxSize: 4, isOpen: false,
      posterUrl: '/brochures/Zero-X-Hackathon.jpeg',
      plusCode: 'V6C9+9W7', building: 'Career Nexus Hub', floor: '1st Floor', room: 'Lab',
      venueInstructions: 'Sathyabama University is located on Rajiv Gandhi Salai (Old Mahabalipuram Road) in Semmancheri, Chennai.',
      mapsUrl: 'https://maps.app.goo.gl/URN96k3zEM2uxwEs9?g_st=aw', reportingTime: '8:30 AM',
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
