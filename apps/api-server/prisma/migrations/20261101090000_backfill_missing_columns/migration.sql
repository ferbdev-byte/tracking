-- Columns already declared in schema.prisma but never created by a migration.
-- Idempotent: databases created through `db push` already have them.
ALTER TABLE "Checkin" ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'REGULAR';
ALTER TABLE "Checkin" ADD COLUMN IF NOT EXISTS "faceMatchScore" DOUBLE PRECISION;
ALTER TABLE "Checkin" ADD COLUMN IF NOT EXISTS "faceMatchStatus" TEXT;
ALTER TABLE "Attendance" ADD COLUMN IF NOT EXISTS "lastHeartbeatAt" TIMESTAMP(3);
