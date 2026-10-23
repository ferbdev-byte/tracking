-- AlterTable: Add employeeCode column to User table (idempotent)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "employeeCode" TEXT;
