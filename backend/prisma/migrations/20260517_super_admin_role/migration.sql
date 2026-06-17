-- Migration: Add SUPER_ADMIN role to Role enum
-- SUPER_ADMIN is the highest privilege role — platform owner / infrastructure operator
-- Only 1-2 accounts should ever hold this role

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN' BEFORE 'ADMIN';
