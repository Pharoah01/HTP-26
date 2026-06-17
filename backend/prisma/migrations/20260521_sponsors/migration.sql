-- Create Sponsor table
CREATE TABLE "Sponsor" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "logoUrl" TEXT,
    "website" TEXT,
    "tagline" TEXT,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sponsor_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Sponsor_tier_idx" ON "Sponsor"("tier");
CREATE INDEX "Sponsor_isActive_idx" ON "Sponsor"("isActive");

-- Seed initial sponsors
INSERT INTO "Sponsor" ("id", "name", "tier", "logoUrl", "website", "tagline", "description", "sortOrder", "isActive", "createdAt", "updatedAt") VALUES
(gen_random_uuid(), 'CloudSEK', 'title', 'https://cdn.prod.website-files.com/634fc5026f66af518e897c77/634fc9354ba9486197b82cef_CloudSEK%20Logo.svg', 'https://cloudsek.com', 'Title Sponsor - HTP 2026', 'CloudSEK is a contextual AI company that predicts cyber threats.', 1, true, NOW(), NOW()),
(gen_random_uuid(), 'Coming Soon', 'platinum', NULL, NULL, 'Platinum Sponsor - HTP 2026', 'Our platinum sponsor will be revealed soon.', 2, true, NOW(), NOW()),
(gen_random_uuid(), 'TryHackMe', 'voucher', 'https://assets.tryhackme.com/img/logo/tryhackme_logo_full.svg', 'https://tryhackme.com', 'Voucher Sponsor - HTP 2026', 'TryHackMe provides vouchers and learning paths for participants.', 3, true, NOW(), NOW());
