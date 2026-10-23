-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "allowTrackingWithoutShift" BOOLEAN NOT NULL DEFAULT false;
