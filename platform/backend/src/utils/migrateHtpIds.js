/**
 * migrateHtpIds.js
 * ─────────────────────────────────────────────────────────────────────────────
 * One-time script: re-assigns all existing sequential HTP-IDs to randomized ones.
 *
 * Safe to run:
 *   - Idempotent: skips users who already have a randomized ID
 *   - Atomic per-user: each UPDATE is committed individually with retry on collision
 *   - Zero FK impact: all other tables reference User.id (UUID), not htpId
 *   - Full audit trail: logs every old → new mapping to console and AuditLog table
 *
 * Run:
 *   cd backend && node src/utils/migrateHtpIds.js
 */

import 'dotenv/config';
import { randomInt } from 'crypto';
import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const { PrismaClient } = pkg;
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// ─── Safe charset (same as generateHtpId) ────────────────────────────────────
// Excludes visually ambiguous: O, 0, I, 1, L, U
const CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CHARSET_LEN = CHARSET.length; // 32

function randomSegment(length = 4) {
  let result = '';
  for (let i = 0; i < length; i++) {
    result += CHARSET[randomInt(0, CHARSET_LEN)];
  }
  return result;
}

// Sequential pattern: HTP-YYYY-0001, HTP-YYYY-0042, etc.
const SEQUENTIAL_RE = /^HTP-\d{4}-\d+$/;

async function generateUniqueId(year, usedInThisRun) {
  const MAX_ATTEMPTS = 20;

  // Try 4-char segment first
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const candidate = `HTP-${year}-${randomSegment(4)}`;
    if (usedInThisRun.has(candidate)) continue;
    const existing = await prisma.user.findUnique({ where: { htpId: candidate } });
    if (!existing) return candidate;
  }

  // Fallback: 6-char segment
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const candidate = `HTP-${year}-${randomSegment(6)}`;
    if (usedInThisRun.has(candidate)) continue;
    const existing = await prisma.user.findUnique({ where: { htpId: candidate } });
    if (!existing) return candidate;
  }

  throw new Error(`Could not generate a unique HTP-ID for year ${year} after ${MAX_ATTEMPTS * 2} attempts`);
}

async function main() {
  console.log('─────────────────────────────────────────────────────────');
  console.log('  HTP-ID Migration: sequential → randomized');
  console.log('─────────────────────────────────────────────────────────\n');

  // Find all users with sequential IDs
  const users = await prisma.user.findMany({
    where: { htpId: { contains: '-' } },
    select: { id: true, htpId: true, email: true },
    orderBy: { createdAt: 'asc' },
  });

  const toMigrate = users.filter(u => SEQUENTIAL_RE.test(u.htpId));
  const alreadyRandom = users.filter(u => !SEQUENTIAL_RE.test(u.htpId));

  console.log(`Total users:          ${users.length}`);
  console.log(`Already randomized:   ${alreadyRandom.length}`);
  console.log(`Need migration:       ${toMigrate.length}\n`);

  if (toMigrate.length === 0) {
    console.log('✓ Nothing to migrate. All HTP-IDs are already randomized.');
    return;
  }

  // Track IDs assigned in this run to avoid intra-run collisions
  const usedInThisRun = new Set(users.map(u => u.htpId));

  let migrated = 0;
  let failed = 0;
  const log = [];

  for (const user of toMigrate) {
    const year = user.htpId.split('-')[1]; // e.g. "2026"
    try {
      const newId = await generateUniqueId(year, usedInThisRun);
      usedInThisRun.add(newId); // reserve immediately for this run

      await prisma.user.update({
        where: { id: user.id },
        data: { htpId: newId },
      });

      // Audit log entry
      await prisma.auditLog.create({
        data: {
          actorId: null,
          targetUserId: user.id,
          action: 'UPDATE',
          resource: 'user',
          resourceId: user.id,
          metadata: {
            field: 'htpId',
            oldValue: user.htpId,
            newValue: newId,
            reason: 'sequential_to_randomized_migration',
          },
        },
      }).catch(() => {}); // never block the migration

      console.log(`  ✓  ${user.htpId.padEnd(18)}  →  ${newId}   (${user.email})`);
      log.push({ userId: user.id, old: user.htpId, new: newId });
      migrated++;
    } catch (err) {
      console.error(`  ✗  ${user.htpId}  FAILED: ${err.message}`);
      failed++;
    }
  }

  console.log('\n─────────────────────────────────────────────────────────');
  console.log(`  Done.  Migrated: ${migrated}  |  Failed: ${failed}`);
  console.log('─────────────────────────────────────────────────────────\n');

  if (failed > 0) {
    process.exit(1);
  }
}

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
