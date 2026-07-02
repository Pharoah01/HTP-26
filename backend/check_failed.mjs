import 'dotenv/config';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const today = new Date();
today.setHours(0, 0, 0, 0);
const yesterday = new Date(today);
yesterday.setDate(yesterday.getDate() - 1);

const failedToday = await prisma.emailLog.count({ where: { status: 'failed', createdAt: { gte: today } } });
const failedYesterday = await prisma.emailLog.count({ where: { status: 'failed', createdAt: { gte: yesterday, lt: today } } });
const sentToday = await prisma.emailLog.count({ where: { status: 'sent', createdAt: { gte: today } } });

console.log('Failed today:', failedToday);
console.log('Failed yesterday:', failedYesterday);
console.log('Sent today:', sentToday);
console.log('Remaining quota:', 500 - sentToday);
console.log('Can retry safely:', Math.min(460, 500 - sentToday));
await prisma.$disconnect();
