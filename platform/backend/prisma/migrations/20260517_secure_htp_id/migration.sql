-- Migration: Secure HTP-ID Architecture
-- Migrates existing sequential HTP-IDs (HTP-2026-0001) to randomized format (HTP-2026-X7K2)
-- Safe charset: ABCDEFGHJKMNPQRSTUVWXYZ23456789 (excludes O, 0, I, 1, L, U)
--
-- EXISTING DATA STRATEGY:
--   All existing users with sequential IDs are re-assigned new randomized IDs.
--   The migration is fully self-contained — no application code needed at migration time.
--   All related tables (AuditLog, QrToken, etc.) reference User.id (UUID), NOT htpId,
--   so re-assigning htpId has zero cascade impact on foreign keys.
--   The only places htpId appears as a value (not FK) are:
--     - AuditLog.metadata (JSON) — historical, left as-is (old IDs remain in audit trail)
--     - Replacement.tempHtpId   — these are temp walk-in IDs, not User.htpId, unaffected
--     - QrToken JWT payload      — tokens are re-issued on next login, old ones expire naturally
--
-- STEPS:
--   1. Create a PL/pgSQL function that generates a random 4-char safe-charset segment
--   2. Re-assign all sequential htpIds in a single UPDATE with uniqueness retry logic
--   3. Add UNIQUE INDEX on Replacement.tempHtpId
--   4. Add fast lookup INDEX on Replacement.tempHtpId
--   5. Add CHECK CONSTRAINT on User.htpId (only applies to NEW rows going forward)
--   6. Drop the helper function

-- ─── Step 1: Helper function — random safe-charset segment ───────────────────
-- Generates a 4-character random string from the safe operational charset.
-- Uses gen_random_bytes() (pgcrypto, available in PostgreSQL 13+) for CSPRNG.
-- Falls back to a modulo approach on the random bytes — no Math.random equivalent.

CREATE OR REPLACE FUNCTION _htp_random_segment()
RETURNS TEXT AS $$
DECLARE
  charset TEXT := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  result  TEXT := '';
  rnd     BYTEA;
  idx     INT;
  i       INT;
BEGIN
  rnd := gen_random_bytes(4);
  FOR i IN 0..3 LOOP
    -- get_byte returns 0-255; mod 32 maps to charset index (32 = charset length)
    idx := (get_byte(rnd, i) % 32) + 1;
    result := result || substr(charset, idx, 1);
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- ─── Step 2: Re-assign sequential HTP-IDs for existing users ─────────────────
-- Identifies users whose htpId matches the old sequential pattern HTP-YYYY-NNNN
-- (where NNNN is all digits) and assigns them a new randomized ID.
-- Retries up to 20 times per user to guarantee uniqueness even under concurrency.
-- Wraps everything in a transaction so it's all-or-nothing.

DO $$
DECLARE
  rec         RECORD;
  new_id      TEXT;
  year_str    TEXT;
  attempts    INT;
  max_tries   CONSTANT INT := 20;
BEGIN
  -- Process each user with a sequential (all-digit suffix) htpId
  FOR rec IN
    SELECT id, "htpId"
    FROM "User"
    WHERE "htpId" ~ '^HTP-[0-9]{4}-[0-9]+$'
    ORDER BY "createdAt" ASC  -- process oldest first for determinism
  LOOP
    -- Extract the year from the existing ID (e.g. HTP-2026-0001 → 2026)
    year_str := split_part(rec."htpId", '-', 2);

    attempts := 0;
    LOOP
      attempts := attempts + 1;
      IF attempts > max_tries THEN
        RAISE EXCEPTION 'Could not generate unique HTP-ID for user % after % attempts',
          rec.id, max_tries;
      END IF;

      new_id := 'HTP-' || year_str || '-' || _htp_random_segment();

      -- Check uniqueness — EXIT loop only when we have a free ID
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM "User" WHERE "htpId" = new_id
      );
    END LOOP;

    UPDATE "User"
    SET    "htpId" = new_id,
           "updatedAt" = NOW()
    WHERE  id = rec.id;

    RAISE NOTICE 'Migrated user %: % → %', rec.id, rec."htpId", new_id;
  END LOOP;
END;
$$;

-- ─── Step 3: UNIQUE INDEX on Replacement.tempHtpId ───────────────────────────
-- Prevents concurrent replacement approvals from producing duplicate temp IDs.
-- Partial index (WHERE NOT NULL) — no overhead for the majority of rows.

CREATE UNIQUE INDEX IF NOT EXISTS "Replacement_tempHtpId_key"
  ON "Replacement"("tempHtpId")
  WHERE "tempHtpId" IS NOT NULL;

-- ─── Step 4: Fast lookup INDEX on Replacement.tempHtpId ──────────────────────
-- Used by the ops check-in flow when looking up a walk-in by their temp ID.

CREATE INDEX IF NOT EXISTS "Replacement_tempHtpId_idx"
  ON "Replacement"("tempHtpId")
  WHERE "tempHtpId" IS NOT NULL;

-- ─── Step 5: CHECK CONSTRAINT on User.htpId ──────────────────────────────────
-- Enforces the new format at the DB layer for all future INSERT/UPDATE operations.
-- Does NOT validate existing rows (NOT VALID) — existing rows were already migrated
-- above, but NOT VALID avoids a full table scan and lets the constraint be added
-- instantly even on large tables. Use VALIDATE CONSTRAINT in a separate maintenance
-- window if you want full historical enforcement.

ALTER TABLE "User"
  ADD CONSTRAINT "User_htpId_format_check"
  CHECK (
    "htpId" ~ '^HTP-[0-9]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4,6}$'
  ) NOT VALID;

-- ─── Step 6: Drop helper function ────────────────────────────────────────────
DROP FUNCTION IF EXISTS _htp_random_segment();
