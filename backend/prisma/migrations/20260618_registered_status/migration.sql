-- Add REGISTERED value to RegistrationStatus enum
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'REGISTERED' BEFORE 'CONFIRMED';
