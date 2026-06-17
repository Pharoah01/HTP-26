-- CreateEnum
CREATE TYPE "YearOfStudy" AS ENUM ('YEAR_I', 'YEAR_II', 'YEAR_III', 'YEAR_IV');

-- AlterTable: convert existing Int yearOfStudy to enum
-- Step 1: add new enum column alongside the old integer column
ALTER TABLE "Profile"
  ADD COLUMN "yearOfStudy_enum" "YearOfStudy";

-- Step 2: migrate integer values → enum values
UPDATE "Profile" SET "yearOfStudy_enum" = CASE
  WHEN "yearOfStudy" = 1 THEN 'YEAR_I'::"YearOfStudy"
  WHEN "yearOfStudy" = 2 THEN 'YEAR_II'::"YearOfStudy"
  WHEN "yearOfStudy" = 3 THEN 'YEAR_III'::"YearOfStudy"
  WHEN "yearOfStudy" = 4 THEN 'YEAR_IV'::"YearOfStudy"
  ELSE NULL
END;

-- Step 3: drop the old integer column
ALTER TABLE "Profile" DROP COLUMN "yearOfStudy";

-- Step 4: rename enum column to final name
ALTER TABLE "Profile" RENAME COLUMN "yearOfStudy_enum" TO "yearOfStudy";
