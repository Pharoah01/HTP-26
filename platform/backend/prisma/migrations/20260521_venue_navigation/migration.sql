-- Add venue navigation fields to Event
ALTER TABLE "Event" ADD COLUMN "plusCode" TEXT;
ALTER TABLE "Event" ADD COLUMN "building" TEXT;
ALTER TABLE "Event" ADD COLUMN "floor" TEXT;
ALTER TABLE "Event" ADD COLUMN "room" TEXT;
ALTER TABLE "Event" ADD COLUMN "venueInstructions" TEXT;
ALTER TABLE "Event" ADD COLUMN "mapsUrl" TEXT;
ALTER TABLE "Event" ADD COLUMN "reportingTime" TEXT;
