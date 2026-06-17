-- Migration: Hackathon Consent Workflow
-- Adds consent tracking for 24-hour hackathon teams

-- ─── HackathonConsent table ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "HackathonConsent" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AWAITING_CONSENT',
    "fileUrl" TEXT,
    "fileName" TEXT,
    "fileSize" INTEGER,
    "uploadedById" TEXT,
    "uploadedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "rejectionReason" TEXT,
    "resubmissionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HackathonConsent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "HackathonConsent_teamId_eventId_key" ON "HackathonConsent"("teamId", "eventId");
CREATE INDEX IF NOT EXISTS "HackathonConsent_status_idx" ON "HackathonConsent"("status");
CREATE INDEX IF NOT EXISTS "HackathonConsent_eventId_idx" ON "HackathonConsent"("eventId");

-- ─── Consent template storage ────────────────────────────────────────────────
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "consentTemplateUrl" TEXT;
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "consentRequired" BOOLEAN NOT NULL DEFAULT false;
