-- Bank provider integration (near-real-time statement feed). Additive only (nothing applied to any real database yet).
-- Nothing here connects to a bank: a connection stays PENDING until the account OWNER has granted access at the
-- provider, a SUPER_ADMIN has recorded that grant AND the provider's own API has proven the account. Provider events
-- never create ledger entries or money movements.

-- 1) One connection = one physical account (M0) linked through one provider, in exactly one environment
CREATE TABLE "BankConnection" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "accountId" TEXT NOT NULL REFERENCES "AccountingAccount"("id"),
  "provider" TEXT NOT NULL CHECK ("provider" IN ('SEPAY','SANDBOX')),
  "environment" TEXT NOT NULL CHECK ("environment" IN ('LIVE','SANDBOX')),
  "status" TEXT NOT NULL DEFAULT 'PENDING_OWNER_GRANT' CHECK ("status" IN ('PENDING_OWNER_GRANT','ACTIVE','PAUSED','REVOKED')),
  "authMode" TEXT NOT NULL DEFAULT 'HMAC' CHECK ("authMode" IN ('HMAC','APIKEY')),
  "providerAccountLast4" TEXT CHECK ("providerAccountLast4" IS NULL OR "providerAccountLast4" ~ '^[0-9]{4}$'),
  -- Reliable identity of the account at the provider: the provider's own account id (SePay v2: UUID) and a keyed hash of the
  -- full account number (the number itself is never stored). The last 4 digits alone never identify an account.
  "providerAccountRef" TEXT,
  "accountNumberHash" TEXT,
  "shareScope" TEXT NOT NULL DEFAULT 'HELD' CHECK ("shareScope" IN ('ALL','HELD')),
  "ownerGrantEvidence" TEXT,
  "grantedBy" TEXT REFERENCES "User"("id"),
  "grantedAt" TIMESTAMPTZ,
  "webhookSecretEnc" TEXT,
  "apiTokenEnc" TEXT,
  "apiVerifiedAt" TIMESTAMPTZ,
  "apiVerifiedNote" TEXT,
  "lastEventAt" TIMESTAMPTZ,
  "lastSyncAt" TIMESTAMPTZ,
  "lastSyncStatus" TEXT,
  "lastBackfilled" INTEGER NOT NULL DEFAULT 0,
  "rejectedCount" INTEGER NOT NULL DEFAULT 0,
  "lastRejectedAt" TIMESTAMPTZ,
  "lastError" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- A LIVE connection can never be active without: the owner's grant on record AND the provider's API having proven the account.
  CONSTRAINT "BankConnection_live_proof_chk" CHECK ("environment" <> 'LIVE' OR "status" IN ('PENDING_OWNER_GRANT','REVOKED')
    OR ("ownerGrantEvidence" IS NOT NULL AND "grantedBy" IS NOT NULL AND "grantedAt" IS NOT NULL
        AND "apiVerifiedAt" IS NOT NULL AND "providerAccountRef" IS NOT NULL AND "accountNumberHash" IS NOT NULL AND "apiTokenEnc" IS NOT NULL)),
  CONSTRAINT "BankConnection_sandbox_provider_chk" CHECK (("provider" = 'SANDBOX') = ("environment" = 'SANDBOX') OR "provider" = 'SEPAY')
);
CREATE UNIQUE INDEX "BankConnection_account_live" ON "BankConnection"("organizationId","accountId") WHERE "status" <> 'REVOKED';
CREATE INDEX "BankConnection_org" ON "BankConnection"("organizationId","status");
ALTER TABLE "BankConnection" ENABLE ROW LEVEL SECURITY;

-- The environment of a connection can never be changed afterwards (a Test connection cannot become Live or vice versa).
CREATE FUNCTION "bank_connection_env_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."environment" IS DISTINCT FROM OLD."environment" OR NEW."provider" IS DISTINCT FROM OLD."provider" THEN
    RAISE EXCEPTION 'BankConnection environment/provider is immutable';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "BankConnection_env_guard" BEFORE UPDATE ON "BankConnection" FOR EACH ROW EXECUTE FUNCTION "bank_connection_env_guard"();

-- 2) Raw events exactly as received (authenticated ones only), processed asynchronously
CREATE TABLE "BankWebhookInbox" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "connectionId" TEXT NOT NULL REFERENCES "BankConnection"("id"),
  "source" TEXT NOT NULL CHECK ("source" IN ('WEBHOOK','SYNC')),
  "dedupeKey" TEXT NOT NULL,
  "rawBody" TEXT NOT NULL,
  "receivedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "status" TEXT NOT NULL DEFAULT 'RECEIVED' CHECK ("status" IN ('RECEIVED','PROCESSED','DUPLICATE','CONFLICT','REJECTED','FAILED')),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "processedAt" TIMESTAMPTZ,
  "error" TEXT,
  "transactionId" TEXT,
  UNIQUE ("connectionId","dedupeKey")
);
CREATE INDEX "BankWebhookInbox_pending" ON "BankWebhookInbox"("status","nextAttemptAt");
ALTER TABLE "BankWebhookInbox" ENABLE ROW LEVEL SECURITY;

-- 3) Statement lines learn where they came from (a line is a bank fact, never a ledger entry)
ALTER TABLE "AccountingBankTransaction"
  ADD COLUMN "source" TEXT NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "connectionId" TEXT REFERENCES "BankConnection"("id"),
  -- TWO different identifiers, never assumed equal: SePay's webhook id is a number, its API v2 id is a UUID, and the
  -- documentation offers no field that maps one to the other. We store each where it came from and link them only by facts.
  ADD COLUMN "webhookTxnId" TEXT,
  ADD COLUMN "apiTxnId" TEXT,
  ADD COLUMN "occurredAt" TIMESTAMPTZ,
  ADD COLUMN "isSandbox" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'SHARED',
  -- MANUAL = typed/imported by a person; SANDBOX = test environment; UNVERIFIED = LIVE line not yet proven at the provider;
  -- VERIFIED = proven by the provider's LIVE API; TEST_EXCLUDED = looks like a simulated payload.
  ADD COLUMN "verification" TEXT NOT NULL DEFAULT 'MANUAL',
  -- Database scope: Test data lives in its own scope and can never meet real data (keys, totals or enrichment).
  ADD COLUMN "scope" TEXT NOT NULL DEFAULT 'REAL';
ALTER TABLE "AccountingBankTransaction"
  ADD CONSTRAINT "AccountingBankTransaction_source_chk" CHECK ("source" IN ('MANUAL','PROVIDER')),
  ADD CONSTRAINT "AccountingBankTransaction_visibility_chk" CHECK ("visibility" IN ('SHARED','HELD')),
  ADD CONSTRAINT "AccountingBankTransaction_verification_chk" CHECK ("verification" IN ('MANUAL','SANDBOX','UNVERIFIED','VERIFIED','TEST_EXCLUDED')),
  ADD CONSTRAINT "AccountingBankTransaction_scope_chk" CHECK ("scope" IN ('REAL','TEST')),
  -- "Counted as real" and "proven real" are the same thing, and test scope is never real.
  ADD CONSTRAINT "AccountingBankTransaction_real_chk" CHECK (
    (("verification" IN ('VERIFIED','MANUAL')) = (NOT "isSandbox")) AND ("scope" = 'REAL' OR ("verification" = 'SANDBOX' AND "isSandbox")));
ALTER TABLE "AccountingBankTransaction" DROP CONSTRAINT "AccountingBankTransaction_refsrc_chk";
ALTER TABLE "AccountingBankTransaction" ADD CONSTRAINT "AccountingBankTransaction_refsrc_chk" CHECK ("referenceSource" IN ('STATEMENT','GENERATED','PROVIDER'));
CREATE INDEX "AccountingBankTransaction_org_conn" ON "AccountingBankTransaction"("organizationId","connectionId","occurredAt");

-- The same line can never exist twice for one account WITHIN a scope (Test and Real never collide)
DROP INDEX "AccountingBankTransaction_org_account_ref";
CREATE UNIQUE INDEX "AccountingBankTransaction_org_account_ref" ON "AccountingBankTransaction"("organizationId","accountId","reference","scope") WHERE "accountId" IS NOT NULL;
CREATE UNIQUE INDEX "AccountingBankTransaction_webhook_txn" ON "AccountingBankTransaction"("connectionId","webhookTxnId") WHERE "connectionId" IS NOT NULL AND "webhookTxnId" IS NOT NULL;
CREATE UNIQUE INDEX "AccountingBankTransaction_api_txn" ON "AccountingBankTransaction"("connectionId","apiTxnId") WHERE "connectionId" IS NOT NULL AND "apiTxnId" IS NOT NULL;

-- Absolute guard: a line of a SANDBOX connection can never be real, and a LIVE connection never holds test-scope lines.
CREATE FUNCTION "bank_line_scope_guard"() RETURNS trigger AS $$
DECLARE env TEXT;
BEGIN
  IF NEW."connectionId" IS NOT NULL THEN
    SELECT "environment" INTO env FROM "BankConnection" WHERE "id" = NEW."connectionId";
    IF env = 'SANDBOX' AND (NEW."scope" <> 'TEST' OR NEW."verification" <> 'SANDBOX' OR NOT NEW."isSandbox") THEN
      RAISE EXCEPTION 'A sandbox connection can only hold test-scope sandbox lines';
    END IF;
    IF env = 'LIVE' AND (NEW."scope" <> 'REAL' OR NEW."verification" = 'SANDBOX') THEN
      RAISE EXCEPTION 'A live connection can never hold test data';
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "AccountingBankTransaction_scope_guard" BEFORE INSERT OR UPDATE ON "AccountingBankTransaction" FOR EACH ROW EXECUTE FUNCTION "bank_line_scope_guard"();

-- 4) Funding between two bank facts (e.g. co-founder account OUT -> accountant account IN), always human-confirmed
CREATE TABLE "AccountingFundingTransfer" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id"),
  "outTxId" TEXT UNIQUE REFERENCES "AccountingBankTransaction"("id"),
  "inTxId" TEXT UNIQUE REFERENCES "AccountingBankTransaction"("id"),
  "amount" BIGINT NOT NULL CHECK ("amount" > 0),
  "status" TEXT NOT NULL CHECK ("status" IN ('PENDING_VERIFICATION','CONFIRMED','REJECTED')),
  "evidence" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "note" TEXT NOT NULL DEFAULT '',
  "createdBy" TEXT NOT NULL REFERENCES "User"("id"),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "confirmedBy" TEXT REFERENCES "User"("id"),
  "confirmedAt" TIMESTAMPTZ,
  CONSTRAINT "AccountingFundingTransfer_leg_chk" CHECK ("outTxId" IS NOT NULL OR "inTxId" IS NOT NULL),
  CONSTRAINT "AccountingFundingTransfer_confirmed_chk" CHECK ("status" <> 'CONFIRMED' OR ("outTxId" IS NOT NULL AND "inTxId" IS NOT NULL AND "confirmedBy" IS NOT NULL))
);
CREATE INDEX "AccountingFundingTransfer_org" ON "AccountingFundingTransfer"("organizationId","status");
ALTER TABLE "AccountingFundingTransfer" ENABLE ROW LEVEL SECURITY;
