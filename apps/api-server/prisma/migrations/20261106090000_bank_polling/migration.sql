-- SePay API v2 polling (no webhook needed). Additive only; nothing is applied to any real database yet.
-- A connection now has an ingest mode: POLLING (Tracking asks the provider's API for new transactions every 30-60 s with the
-- owner-granted API token) or WEBHOOK (the existing push path, kept as a fallback and switched off by default in the server).
-- Polling never needs a webhook, an HMAC secret or a public URL.

ALTER TABLE "BankConnection"
  ADD COLUMN "ingestMode" TEXT NOT NULL DEFAULT 'WEBHOOK' CHECK ("ingestMode" IN ('POLLING','WEBHOOK')),
  -- scheduling and failure state of the poller (the provider-side cursor is a time, not an id: SePay documents no ordering guarantee for since_id)
  ADD COLUMN "nextSyncAt" TIMESTAMPTZ,
  ADD COLUMN "lastSyncAttemptAt" TIMESTAMPTZ,
  ADD COLUMN "syncFailures" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastSyncFound" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "syncCursorAt" TIMESTAMPTZ,
  -- nothing older than this is ever read: set when a paused connection resumes, so the paused period is not back-filled behind the owner's back
  ADD COLUMN "syncFloorAt" TIMESTAMPTZ,
  -- a short lease so that several workers never poll the same connection at the same time
  ADD COLUMN "syncLeaseUntil" TIMESTAMPTZ,
  ADD COLUMN "syncLeaseBy" TEXT;

-- A polling connection cannot be active without the API token it polls with (the token was proven against the provider at activation).
ALTER TABLE "BankConnection" ADD CONSTRAINT "BankConnection_polling_token_chk"
  CHECK ("ingestMode" <> 'POLLING' OR "status" <> 'ACTIVE' OR ("apiTokenEnc" IS NOT NULL AND "apiVerifiedAt" IS NOT NULL));

-- The provider's own transaction id (SePay API v2: UUID) can appear only once per connection, whatever the number of workers or retries.
CREATE UNIQUE INDEX "AccountingBankTransaction_conn_apitxn_uq" ON "AccountingBankTransaction" ("connectionId","apiTxnId") WHERE "apiTxnId" IS NOT NULL;

CREATE INDEX "BankConnection_poll_due_idx" ON "BankConnection" ("nextSyncAt") WHERE "status"='ACTIVE' AND "ingestMode"='POLLING';
