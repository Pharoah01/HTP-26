import { randomInt } from 'crypto';
import { prisma } from '../config/db.js';

// ─── Character Set ────────────────────────────────────────────────────────────
// Excludes visually ambiguous characters: O, 0, I, 1, L, U
// Safe operational charset — easy to read aloud, type, and verify on badges/wristbands
const CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CHARSET_LEN = CHARSET.length; // 32

// ─── Segment Generation ───────────────────────────────────────────────────────
// Generates a cryptographically random N-character segment from CHARSET
// Uses crypto.randomInt() — never Math.random()
function randomSegment(length = 4) {
  let result = '';
  for (let i = 0; i < length; i++) {
    result += CHARSET[randomInt(0, CHARSET_LEN)];
  }
  return result;
}

// ─── Format Validation ───────────────────────────────────────────────────────
// Validates HTP-2026-XXXX format (4-char segment, safe charset only)
// Also accepts 6-char segment for future expansion: HTP-2026-XXXXXXX
const HTP_ID_RE = /^HTP-\d{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4,6}$/;
const HTP_TEMP_RE = /^HTP-TEMP-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4,6}$/;

export function isValidHtpId(id) {
  return typeof id === 'string' && HTP_ID_RE.test(id.toUpperCase());
}

export function isValidTempHtpId(id) {
  return typeof id === 'string' && HTP_TEMP_RE.test(id.toUpperCase());
}

// Normalize to uppercase — all HTP-IDs are stored and compared uppercase
export function normalizeHtpId(id) {
  return typeof id === 'string' ? id.toUpperCase().trim() : id;
}

// ─── HTP-ID Generation ────────────────────────────────────────────────────────
// Format: HTP-2026-X7K2
// - Cryptographically random 4-character segment
// - Year prefix (current year)
// - DB uniqueness check with retry on collision
// - Safe for concurrent registrations (unique index enforced at DB level)
//
// Collision probability with 32-char charset and 4-char segment:
//   32^4 = 1,048,576 possible IDs — negligible collision risk for event scale
//   Retry loop handles the astronomically rare collision case safely
export async function generateHtpId(tx) {
  const year = new Date().getFullYear();
  const db = tx || prisma;

  const MAX_ATTEMPTS = 10;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = `HTP-${year}-${randomSegment(4)}`;

    // Check uniqueness — the DB also enforces a UNIQUE INDEX as the final guard
    const existing = await db.user.findUnique({ where: { htpId: candidate } });
    if (!existing) return candidate;

    // Collision — retry with a new random segment (extremely rare)
  }

  // Fallback: expand to 6-char segment if 4-char space is somehow exhausted
  // This supports future scaling without any schema changes
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = `HTP-${year}-${randomSegment(6)}`;
    const existing = await db.user.findUnique({ where: { htpId: candidate } });
    if (!existing) return candidate;
  }

  throw new Error('HTP-ID generation failed: unable to find unique ID after maximum retries');
}

// ─── Temporary HTP-ID Generation ─────────────────────────────────────────────
// Format: HTP-TEMP-X8K2
// Used for: walk-in replacements, emergency operational registrations
// - Cryptographically random 4-character segment
// - DB uniqueness validated against Replacement.tempHtpId
// - Supports QR generation, audit logging, and replacement linkage
export async function generateTempHtpId(tx) {
  const db = tx || prisma;

  const MAX_ATTEMPTS = 10;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = `HTP-TEMP-${randomSegment(4)}`;

    // Check uniqueness against existing temp IDs in Replacement table
    const existing = await db.replacement.findFirst({ where: { tempHtpId: candidate } });
    if (!existing) return candidate;
  }

  // Fallback to 6-char segment
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const candidate = `HTP-TEMP-${randomSegment(6)}`;
    const existing = await db.replacement.findFirst({ where: { tempHtpId: candidate } });
    if (!existing) return candidate;
  }

  throw new Error('Temp HTP-ID generation failed: unable to find unique ID after maximum retries');
}
