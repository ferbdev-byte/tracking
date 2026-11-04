-- Giao việc: additive columns only; existing tasks keep working (no assigner, no deadline, no photo needed).
ALTER TABLE "Task" ADD COLUMN "createdById" TEXT;
ALTER TABLE "Task" ADD COLUMN "dueAt" TIMESTAMP(3);
ALTER TABLE "Task" ADD COLUMN "requirePhoto" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Task" ADD COLUMN "completedAt" TIMESTAMP(3);
ALTER TABLE "Task" ADD COLUMN "completionNote" TEXT;
ALTER TABLE "Task" ADD COLUMN "completionPhotos" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE INDEX "Task_organizationId_createdById_createdAt_idx" ON "Task"("organizationId", "createdById", "createdAt");
