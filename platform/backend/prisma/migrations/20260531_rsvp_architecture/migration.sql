-- Migration: RSVP-Driven Attendance Architecture
-- Replaces fixed-capacity registration blocking with unlimited registrations + RSVP phases
-- 
-- Changes:
-- 1. Add new registration statuses to the enum
-- 2. Add RSVP configuration fields to Event model
-- 3. Add RSVP tracking fields to Registration model
-- 4. Add RsvpLog model for audit trail
-- 5. Migrate existing PENDING → CONFIRMED (since no real registrations yet)

-- ─── Step 1: Extend RegistrationStatus enum ──────────────────────────────────
-- PostgreSQL enums can only be extended with ADD VALUE (not removed)
-- We add the new statuses; old ones (PENDING, CONFIRMED, WAITLISTED, CANCELLED, REJECTED) remain valid

ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'RSVP_PENDING';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'RSVP_CONFIRMED';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'RSVP_DECLINED';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'FINAL_PENDING';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'FINAL_CONFIRMED';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'FINAL_DECLINED';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'CHECKED_IN';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'ATTENDED';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'NO_SHOW';

-- ─── Step 2: Add RSVP config fields to Event ─────────────────────────────────
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "rsvpRound1At" TIMESTAMP(3);
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "rsvpRound2At" TIMESTAMP(3);
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "rsvpDeadline1" TIMESTAMP(3);
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "rsvpDeadline2" TIMESTAMP(3);
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "registrationPaused" BOOLEAN NOT NULL DEFAULT false;

-- ─── Step 3: Add RSVP tracking fields to Registration ────────────────────────
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "rsvp1Response" TEXT;
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "rsvp1At" TIMESTAMP(3);
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "rsvp2Response" TEXT;
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "rsvp2At" TIMESTAMP(3);
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "promotedFromWaitlistAt" TIMESTAMP(3);
ALTER TABLE "Registration" ADD COLUMN IF NOT EXISTS "waitlistPosition" INTEGER;

-- ─── Step 4: Create RsvpLog table for audit trail ────────────────────────────
CREATE TABLE IF NOT EXISTS "RsvpLog" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "response" TEXT NOT NULL,
    "previousStatus" TEXT,
    "newStatus" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RsvpLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "RsvpLog_registrationId_idx" ON "RsvpLog"("registrationId");
CREATE INDEX IF NOT EXISTS "RsvpLog_userId_idx" ON "RsvpLog"("userId");
CREATE INDEX IF NOT EXISTS "RsvpLog_eventId_idx" ON "RsvpLog"("eventId");
CREATE INDEX IF NOT EXISTS "RsvpLog_createdAt_idx" ON "RsvpLog"("createdAt");

-- ─── Step 5: Index for waitlist ordering ─────────────────────────────────────
CREATE INDEX IF NOT EXISTS "Registration_waitlistPosition_idx" ON "Registration"("eventId", "waitlistPosition")
  WHERE "waitlistPosition" IS NOT NULL;
