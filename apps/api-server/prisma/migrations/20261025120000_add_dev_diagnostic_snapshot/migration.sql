-- Create only; do not apply as part of Prompt E implementation.
CREATE TABLE "DevDiagnosticSnapshot" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "deviceId" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "payload" JSONB NOT NULL,
  CONSTRAINT "DevDiagnosticSnapshot_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DevDiagnosticSnapshot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "DevDiagnosticSnapshot_organizationId_deviceId_receivedAt_id_idx" ON "DevDiagnosticSnapshot"("organizationId", "deviceId", "receivedAt", "id");
CREATE INDEX "DevDiagnosticSnapshot_receivedAt_idx" ON "DevDiagnosticSnapshot"("receivedAt");
