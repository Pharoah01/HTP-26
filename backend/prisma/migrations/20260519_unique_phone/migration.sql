-- Add unique constraint on Profile.phone
-- Step 1: Normalize all phones to 10-digit format (strip +91 prefix)
UPDATE "Profile"
SET phone = SUBSTRING(phone FROM 4)
WHERE phone IS NOT NULL AND phone LIKE '+91%' AND LENGTH(phone) = 13;

-- Step 2: Deduplicate after normalization — keep oldest, NULL out the rest
WITH ranked AS (
  SELECT id,
    ROW_NUMBER() OVER (PARTITION BY phone ORDER BY "createdAt" ASC) AS rn
  FROM "Profile"
  WHERE phone IS NOT NULL AND phone != ''
)
UPDATE "Profile"
SET phone = NULL
FROM ranked
WHERE "Profile".id = ranked.id AND ranked.rn > 1;

-- Step 3: Create the unique index
CREATE UNIQUE INDEX "Profile_phone_key" ON "Profile"("phone");
