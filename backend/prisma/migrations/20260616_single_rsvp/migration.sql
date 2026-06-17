-- Single RSVP Architecture: Remove multi-round fields, add unified RSVP fields

-- Add new unified RSVP fields to Event
ALTER TABLE "Event" ADD COLUMN "rsvpTriggeredAt" TIMESTAMP(3);
ALTER TABLE "Event" ADD COLUMN "rsvpDeadline" TIMESTAMP(3);

-- Migrate existing data: copy rsvpRound1At → rsvpTriggeredAt, rsvpDeadline1 → rsvpDeadline
UPDATE "Event" SET "rsvpTriggeredAt" = "rsvpRound1At" WHERE "rsvpRound1At" IS NOT NULL;
UPDATE "Event" SET "rsvpDeadline" = COALESCE("rsvpDeadline2", "rsvpDeadline1") WHERE "rsvpDeadline1" IS NOT NULL OR "rsvpDeadline2" IS NOT NULL;

-- Drop old round columns from Event
ALTER TABLE "Event" DROP COLUMN IF EXISTS "rsvpRound1At";
ALTER TABLE "Event" DROP COLUMN IF EXISTS "rsvpRound2At";
ALTER TABLE "Event" DROP COLUMN IF EXISTS "rsvpDeadline1";
ALTER TABLE "Event" DROP COLUMN IF EXISTS "rsvpDeadline2";

-- Add new unified RSVP fields to Registration
ALTER TABLE "Registration" ADD COLUMN "rsvpResponse" TEXT;
ALTER TABLE "Registration" ADD COLUMN "rsvpAt" TIMESTAMP(3);

-- Migrate existing data: prefer round 2 response if exists, else round 1
UPDATE "Registration" SET "rsvpResponse" = COALESCE("rsvp2Response", "rsvp1Response"), "rsvpAt" = COALESCE("rsvp2At", "rsvp1At");

-- Drop old round columns from Registration
ALTER TABLE "Registration" DROP COLUMN IF EXISTS "rsvp1Response";
ALTER TABLE "Registration" DROP COLUMN IF EXISTS "rsvp1At";
ALTER TABLE "Registration" DROP COLUMN IF EXISTS "rsvp2Response";
ALTER TABLE "Registration" DROP COLUMN IF EXISTS "rsvp2At";

-- Migrate FINAL_* statuses to simplified equivalents
UPDATE "Registration" SET status = 'RSVP_CONFIRMED' WHERE status = 'FINAL_CONFIRMED';
UPDATE "Registration" SET status = 'RSVP_PENDING' WHERE status = 'FINAL_PENDING';
UPDATE "Registration" SET status = 'RSVP_DECLINED' WHERE status = 'FINAL_DECLINED';
