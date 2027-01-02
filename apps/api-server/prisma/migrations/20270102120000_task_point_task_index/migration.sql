-- B275 (02/01/2027): the schema declares @@index([taskId]) on TaskPoint but no migration ever created it, so a database built from
-- migrations reads the points of every listed task with a full scan (getTasks / getAssignedTasks: include { points: true }).
-- Additive and safe to run twice; a database that already has the index (built by db push) is left as it is.
CREATE INDEX IF NOT EXISTS "TaskPoint_taskId_idx" ON "TaskPoint" ("taskId");
