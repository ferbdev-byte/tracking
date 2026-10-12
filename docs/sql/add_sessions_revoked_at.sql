-- Migration: Add sessionsRevokedAt to User table
-- Description: Supports session revocation / force logout for IT role.
-- Note: Run this SQL manually in Supabase / PostgreSQL database before deploying.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "sessionsRevokedAt" TIMESTAMP(3);
