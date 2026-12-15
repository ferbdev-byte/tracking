import { createHash, randomUUID } from "crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { adapterFor, bankHttp, NormalizedTxn, sameBank } from "./providers";
import { decryptSecret, accountHash } from "./secrets";
import { classifyNewLines } from "../accounting/bankRules";
import { afterSpend } from "../accounting/notify";
import type { Actor } from "../accounting/workflow";

/**
 * Realtime ingestion: webhook -> authenticate -> store raw -> answer fast -> process asynchronously.
 * A bank fact becomes an AccountingBankTransaction (UNCLASSIFIED, unreconciled). It never creates a ledger entry,
 * a money movement or a reconciliation by itself. Sandbox facts are flagged and excluded from every real total.
 */
type Tx = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;
export const MAX_ATTEMPTS = 8;
const backoffMs = (attempts: number) => Math.min(2 ** attempts, 60) * 60000; // 2,4,8,… minutes, capped at 60

const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
const vnDate = (d: Date) => new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 10);

export type WebhookResult = { status: number; body: Record<string, unknown> };

/** Public webhook entry point. Everything unauthenticated is rejected before anything is stored. */
export async function receiveWebhook(db: PrismaClient, connectionId: string, rawBody: Buffer, headers: Record<string, string | string[] | undefined>, now = new Date()): Promise<WebhookResult> {
  if (!/^[0-9a-f-]{36}$/i.test(connectionId)) return { status: 404, body: { success: false } };
  const rows = await db.$queryRaw<any[]>`SELECT "id","organizationId","provider","status","authMode","webhookSecretEnc","ingestMode" FROM "BankConnection" WHERE "id"=${connectionId}`;
  const c = rows[0];
  if (!c || !c.webhookSecretEnc) return { status: 404, body: { success: false } };
  if (c.status !== "ACTIVE") return { status: 409, body: { success: false, error: "connection-not-active" } };
  // A polling connection takes data only from the provider's API: a webhook for it is never accepted.
  if (c.ingestMode !== "WEBHOOK") return { status: 409, body: { success: false, error: "connection-not-webhook-mode" } };
  const adapter = adapterFor(c.provider);
  let secret: string;
  try {
    secret = decryptSecret(c.webhookSecretEnc, `${c.id}:webhook`);
  } catch {
    return { status: 503, body: { success: false, error: "secret-unavailable" } };
  }
  const verdict = adapter.verify({ rawBody, headers, secret, authMode: c.authMode, now });
  if (!verdict.ok) {
    await db.$executeRaw`UPDATE "BankConnection" SET "rejectedCount"="rejectedCount"+1,"lastRejectedAt"=NOW() WHERE "id"=${c.id}`;
    return { status: 401, body: { success: false } };
  }
  const text = rawBody.toString("utf8");
  let dedupeKey: string;
  let status = "RECEIVED";
  let error: string | null = null;
  try {
    dedupeKey = adapter.parse(adapter.parseWebhookBody(text)).dedupeKey;
  } catch (e: any) {
    // Authenticated but not a usable bank fact: keep it for audit, never process it, and still answer 200 so the provider stops retrying.
    dedupeKey = `bad:${sha(rawBody)}`;
    status = "REJECTED";
    error = String(e?.message ?? e).slice(0, 300);
  }
  await db.$executeRaw`INSERT INTO "BankWebhookInbox" ("id","organizationId","connectionId","source","dedupeKey","rawBody","status","error") VALUES (${randomUUID()},${c.organizationId},${c.id},'WEBHOOK',${dedupeKey},${text},${status},${error}) ON CONFLICT ("connectionId","dedupeKey") DO NOTHING`;
  await db.$executeRaw`UPDATE "BankConnection" SET "lastEventAt"=NOW() WHERE "id"=${c.id}`;
  return { status: 200, body: { success: true } };
}

type InboxRow = { id: string; connectionId: string; organizationId: string; rawBody: string; source: string; attempts: number };

/** Turn one stored event into a bank fact. Throws on transient problems (the caller retries); returns a final status otherwise. */
async function processOne(tx: Tx, row: InboxRow): Promise<{ status: "PROCESSED" | "DUPLICATE" | "CONFLICT" | "REJECTED"; transactionId?: string; error?: string }> {
  const cs = await tx.$queryRaw<any[]>`SELECT c.*,a."bankName" AS "catalogBank" FROM "BankConnection" c JOIN "AccountingAccount" a ON a."id"=c."accountId" AND a."organizationId"=c."organizationId" WHERE c."id"=${row.connectionId}`;
  const c = cs[0];
  if (!c) return { status: "REJECTED", error: "connection-missing" };
  if (c.status === "REVOKED") return { status: "REJECTED", error: "connection-revoked" };
  const adapter = adapterFor(c.provider);
  const t: NormalizedTxn = adapter.parse(adapter.parseWebhookBody(row.rawBody));
  // Account identity. With a proven identity (provider account id + keyed hash of the full number) the event must carry the same
  // account number; the last 4 digits are only used for connections that have no API proof (test connections without a token).
  if (c.accountNumberHash ? accountHash(t.accountNumber) !== c.accountNumberHash : !t.accountNumber.endsWith(c.providerAccountLast4))
    return { status: "REJECTED", error: "ACCOUNT_MISMATCH" };
  if (t.bankAccountId && c.providerAccountRef && t.bankAccountId.toLowerCase() !== String(c.providerAccountRef).toLowerCase()) return { status: "REJECTED", error: "ACCOUNT_MISMATCH" };
  if (!sameBank(t.bankName, c.catalogBank)) return { status: "REJECTED", error: "BANK_MISMATCH" };
  const live = c.environment === "LIVE";
  // A LIVE line may only come from the two documented shapes, each with its own id kind.
  if (row.source === "SYNC" && t.idKind !== "API_UUID") return { status: "REJECTED", error: "SYNC_NOT_API_SHAPE" };
  if (row.source === "WEBHOOK" && t.idKind !== "WEBHOOK_NUMERIC") return { status: "REJECTED", error: "WEBHOOK_NOT_WEBHOOK_SHAPE" };
  const date = vnDate(t.occurredAt);
  const reference = t.reference || `P-${c.id.slice(0, 8)}-${sha(t.dedupeKey).slice(0, 12)}`;
  const org = row.organizationId;
  const scope = live ? "REAL" : "TEST";
  // The provider's own transaction id is the strongest duplicate guard: the same API id is never stored twice for a connection
  // (a unique index enforces it as well, so concurrent workers cannot both insert it).
  if (t.idKind === "API_UUID") {
    const sameId = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AccountingBankTransaction" WHERE "connectionId"=${c.id} AND "apiTxnId"=${t.providerTxnId}`;
    if (sameId.length) return { status: "DUPLICATE", transactionId: sameId[0].id };
  }
  // Same bank fact already known IN THE SAME SCOPE (manual statement or an earlier delivery)? Test data never meets real data.
  const known = await tx.$queryRaw<any[]>`SELECT "id","amount","direction","date" FROM "AccountingBankTransaction" WHERE "organizationId"=${org} AND "accountId"=${c.accountId} AND "reference"=${reference} AND "scope"=${scope} FOR UPDATE`;
  if (known.length) {
    const k = known[0];
    const same = String(k.amount) === String(t.amount) && k.direction === t.direction && new Date(k.date).toISOString().slice(0, 10) === date;
    if (!same) return { status: "CONFLICT", transactionId: k.id, error: "same reference, different amount/direction/date" };
    // Enrich (never overwrite, never verify) the existing line with provider facts so both sources describe one line.
    await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "connectionId"=COALESCE("connectionId",${c.id}),"occurredAt"=COALESCE("occurredAt",${t.occurredAt}),"balanceAfter"=COALESCE("balanceAfter",${t.balanceAfter}),"webhookTxnId"=COALESCE("webhookTxnId",${t.idKind === "WEBHOOK_NUMERIC" ? t.providerTxnId : null}),"apiTxnId"=COALESCE("apiTxnId",${t.idKind === "API_UUID" ? t.providerTxnId : null}) WHERE "id"=${k.id}`;
    return { status: "DUPLICATE", transactionId: k.id };
  }
  const id = randomUUID();
  // A line counts as REAL only when proven by the provider's LIVE API. Test and Live are strictly separate (endpoint, token, secret,
  // scope). A LIVE line that looks simulated is excluded; a LIVE line that came FROM the history API is proven by construction;
  // every LIVE webhook line waits for verifyPending() to find the same fact in the history API.
  let verification: string;
  if (!live) verification = "SANDBOX";
  else if (t.suspectedTest) verification = "TEST_EXCLUDED";
  else if (row.source === "SYNC") verification = "VERIFIED";
  else verification = "UNVERIFIED";
  const sandbox = verification !== "VERIFIED";
  await tx.$executeRaw`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","balanceAfter","referenceSource","source","connectionId","webhookTxnId","apiTxnId","occurredAt","isSandbox","visibility","verification","scope") VALUES (${id},${org},${(live ? "ID:" : "TEST:") + c.accountId},${reference},${date}::date,${t.direction},${t.amount},${t.description},${c.grantedBy ?? c.createdBy},${c.accountId},${t.balanceAfter},'PROVIDER','PROVIDER',${c.id},${t.idKind === "WEBHOOK_NUMERIC" ? t.providerTxnId : null},${t.idKind === "API_UUID" ? t.providerTxnId : null},${t.occurredAt},${sandbox},${c.shareScope === "ALL" ? "SHARED" : "HELD"},${verification},${scope})`;
  await tx.$executeRaw`INSERT INTO "AccountingBankHistory" ("id","organizationId","transactionId","actorId","action","detail") VALUES (${randomUUID()},${org},${id},${c.grantedBy ?? c.createdBy},'PROVIDER_RECEIVED',${JSON.stringify({ provider: c.provider, environment: c.environment, source: row.source, connectionId: c.id, idKind: t.idKind })}::jsonb)`;
  // Biến động tự về (07/11/2026): a proven line the company can see is labelled by the account's rules right away, exactly as a
  // statement import does (label only: no record, no money, no match — a person still confirms). The actor is whoever granted
  // the connection, as for the line's own history row.
  if (verification === "VERIFIED" && c.shareScope === "ALL")
    await classifyNewLines(tx, { id: c.grantedBy ?? c.createdBy, organizationId: org, role: "SUPER_ADMIN" } as Actor, c.accountId, [id], "provider");
  return { status: "PROCESSED", transactionId: id };
}

/** Worker: claim a batch (SKIP LOCKED so several workers never double-process), process each in its own transaction. */
export async function processInbox(db: PrismaClient, opts: { limit?: number; now?: Date } = {}) {
  const limit = opts.limit ?? 50;
  const now = opts.now ?? new Date();
  // Rows carry the DATABASE's clock (nextAttemptAt defaults to NOW()), so without an explicit time we compare against the database's clock too:
  // a few seconds of skew between the app server and the database must never hide a row that was queued a moment ago.
  const ids = opts.now
    ? await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "BankWebhookInbox" WHERE "status"='RECEIVED' AND "nextAttemptAt"<=${now} ORDER BY "receivedAt" LIMIT ${limit}`
    : await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "BankWebhookInbox" WHERE "status"='RECEIVED' AND "nextAttemptAt"<=NOW() ORDER BY "receivedAt" LIMIT ${limit}`;
  const out = { processed: 0, duplicate: 0, conflict: 0, rejected: 0, retried: 0, failed: 0 };
  const fresh: string[] = [];
  for (const { id } of ids) {
    try {
      const result = await db.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<InboxRow[]>`SELECT "id","connectionId","organizationId","rawBody","source","attempts" FROM "BankWebhookInbox" WHERE "id"=${id} AND "status"='RECEIVED' FOR UPDATE SKIP LOCKED`;
        if (!rows.length) return null; // another worker has it
        const r = await processOne(tx, rows[0]);
        await tx.$executeRaw`UPDATE "BankWebhookInbox" SET "status"=${r.status},"processedAt"=NOW(),"transactionId"=${r.transactionId ?? null},"error"=${r.error ?? null},"attempts"="attempts"+1 WHERE "id"=${id}`;
        return r;
      });
      if (!result) continue;
      if (result.status === "PROCESSED" && result.transactionId) fresh.push(result.transactionId);
      if (result.status === "PROCESSED") out.processed++;
      else if (result.status === "DUPLICATE") out.duplicate++;
      else if (result.status === "CONFLICT") out.conflict++;
      else out.rejected++;
    } catch (e: any) {
      // transient failure: back off, and give up (visibly) after MAX_ATTEMPTS so a human is alerted
      const msg = String(e?.message ?? e).slice(0, 300);
      const rows = await db.$queryRaw<{ attempts: number; connectionId: string }[]>`UPDATE "BankWebhookInbox" SET "attempts"="attempts"+1,"error"=${msg},"nextAttemptAt"=${new Date(now.getTime() + backoffMs(1))} WHERE "id"=${id} AND "status"='RECEIVED' RETURNING "attempts","connectionId"`;
      if (rows[0] && rows[0].attempts >= MAX_ATTEMPTS) {
        await db.$executeRaw`UPDATE "BankWebhookInbox" SET "status"='FAILED' WHERE "id"=${id}`;
        await db.$executeRaw`UPDATE "BankConnection" SET "lastError"=${msg} WHERE "id"=${rows[0].connectionId}`;
        out.failed++;
      } else out.retried++;
    }
  }
  // Chụp hóa đơn (B116 GĐ1): money out that is already proven (polled lines) is pushed to the account's keeper, after commit
  await afterSpend(db, fresh);
  return out;
}

/**
 * Catch-up: pull recent history with the owner-granted API token and feed it through the SAME inbox, so anything the
 * webhook missed is found and nothing is duplicated (dedupe key is provider-independent).
 */
export async function syncConnection(db: PrismaClient, connectionId: string, opts: { fetchImpl: typeof fetch; now?: Date; windowDays?: number; sleep?: (ms: number) => Promise<void> }) {
  const now = opts.now ?? new Date();
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const rows = await db.$queryRaw<any[]>`SELECT * FROM "BankConnection" WHERE "id"=${connectionId}`;
  const c = rows[0];
  if (!c || c.status !== "ACTIVE") throw new Error("Kết nối không hoạt động.");
  const adapter = adapterFor(c.provider);
  const fail = async (message: string) => {
    await db.$executeRaw`UPDATE "BankConnection" SET "lastSyncStatus"=${"FAILED: " + message.slice(0, 200)},"lastError"=${message.slice(0, 300)} WHERE "id"=${c.id}`;
    throw new Error(message);
  };
  if (!adapter.fetchHistory) return fail("Nhà cung cấp này chưa hỗ trợ đồng bộ bù.");
  if (!c.apiTokenEnc) return fail("Chưa có mã API để đồng bộ bù.");
  let token: string;
  try {
    token = decryptSecret(c.apiTokenEnc, `${c.id}:api`);
  } catch {
    return fail("Không giải mã được mã API.");
  }
  const from = new Date(now.getTime() - (opts.windowDays ?? 3) * 86400000);
  let pulled: PullResult;
  try {
    pulled = await pullHistory(db, c, token, { from, to: now, fetchImpl: opts.fetchImpl, sleep });
  } catch (e: any) {
    return fail(String(e?.message ?? e));
  }
  await db.$executeRaw`UPDATE "BankConnection" SET "lastSyncAt"=${now},"lastSyncStatus"='OK',"lastBackfilled"=${pulled.fresh},"lastError"=NULL WHERE "id"=${c.id}`;
  return { found: pulled.found, backfilled: pulled.fresh };
}

export type PullResult = { found: number; fresh: number; newestAt: Date | null; pages: number; unreadable: number };

/**
 * One pass over the provider's history for [from, to] with pagination. Shared by the catch-up sync and the poller. Every item is
 * checked against the connection's proven account identity (provider UUID and keyed number hash) and queued in the inbox with the
 * provider-independent dedupe key, so the same fact is never queued twice no matter how many passes overlap.
 */
export async function pullHistory(db: PrismaClient, c: any, token: string, o: { from: Date; to: Date; fetchImpl: typeof fetch; sleep: (ms: number) => Promise<void> }): Promise<PullResult> {
  const adapter = adapterFor(c.provider);
  if (!adapter.fetchHistory) throw new Error("Nhà cung cấp này chưa hỗ trợ đồng bộ bù.");
  let found = 0, fresh = 0, pages = 0, unreadable = 0;
  let newestAt: Date | null = null;
  for (let page = 1; page <= 50; page++) {
    const batch = await adapter.fetchHistory({ token, environment: c.environment, providerAccountRef: c.providerAccountRef, from: o.from, to: o.to, page, fetchImpl: o.fetchImpl });
    pages++;
    for (const item of batch.items) {
      let t: NormalizedTxn;
      try {
        t = adapter.parse(item);
      } catch (e: any) {
        // Never lose a possible bank fact silently: keep the raw item for audit (status REJECTED, never processed) and count it so the pass is reported.
        unreadable++;
        const raw = JSON.stringify(item);
        await db.$executeRaw`INSERT INTO "BankWebhookInbox" ("id","organizationId","connectionId","source","dedupeKey","rawBody","status","error") VALUES (${randomUUID()},${c.organizationId},${c.id},'SYNC',${"bad:" + sha(raw)},${raw},'REJECTED',${String(e?.message ?? e).slice(0, 300)}) ON CONFLICT ("connectionId","dedupeKey") DO NOTHING`;
        continue;
      }
      // never ingest another account's data: provider account UUID and keyed number hash must both match
      if (t.bankAccountId && c.providerAccountRef && t.bankAccountId.toLowerCase() !== String(c.providerAccountRef).toLowerCase()) continue;
      if (c.accountNumberHash ? accountHash(t.accountNumber) !== c.accountNumberHash : !t.accountNumber.endsWith(c.providerAccountLast4)) continue;
      found++;
      if (!newestAt || t.occurredAt > newestAt) newestAt = t.occurredAt;
      const count = await db.$executeRaw`INSERT INTO "BankWebhookInbox" ("id","organizationId","connectionId","source","dedupeKey","rawBody") VALUES (${randomUUID()},${c.organizationId},${c.id},'SYNC',${t.dedupeKey},${JSON.stringify(item)}) ON CONFLICT ("connectionId","dedupeKey") DO NOTHING`;
      fresh += count;
    }
    if (!batch.hasMore) break;
    await o.sleep(400); // the provider allows 3 requests per second
  }
  return { found, fresh, newestAt, pages, unreadable };
}

/**
 * FULL comparison of one stored webhook line against one history-API fact. Every part must agree: the provider's account (UUID and
 * number hash), direction, amount, the bank's reference (or, for lines without one, the description), the time (±2 min) and the
 * balance when both sides report one. The two transaction ids are NOT compared: they are different identifiers.
 */
function sameFact(line: any, f: NormalizedTxn, c: any): { ok: boolean; why?: string } {
  if (c.providerAccountRef && f.bankAccountId && f.bankAccountId.toLowerCase() !== String(c.providerAccountRef).toLowerCase()) return { ok: false, why: "account" };
  if (c.accountNumberHash && accountHash(f.accountNumber) !== c.accountNumberHash) return { ok: false, why: "account" };
  if (line.direction !== f.direction || String(line.amount) !== String(f.amount)) return { ok: false, why: "amount/direction" };
  if (Math.abs(new Date(line.occurredAt).getTime() - f.occurredAt.getTime()) > 120000) return { ok: false, why: "time" };
  const hasReference = !String(line.reference).startsWith("P-");
  if (hasReference ? line.reference !== f.reference : f.reference !== "" || String(line.description) !== f.description) return { ok: false, why: "reference/description" };
  if (line.balanceAfter !== null && f.balanceAfter !== null && String(line.balanceAfter) !== String(f.balanceAfter)) return { ok: false, why: "balance" };
  return { ok: true };
}

/**
 * Proves LIVE webhook lines exist at the provider: asks the provider's API (read-only GET) for the surrounding time window and
 * compares each pending line field by field. A simulated (Test mode) event does not exist in the LIVE account, so it stays
 * UNVERIFIED and is never counted. Nothing here involves a person approving a transaction.
 */
export async function verifyPending(db: PrismaClient, connectionId: string, opts: { fetchImpl?: typeof fetch; now?: Date } = {}) {
  const fetchImpl = opts.fetchImpl ?? bankHttp.fetch;
  const rows = await db.$queryRaw<any[]>`SELECT * FROM "BankConnection" WHERE "id"=${connectionId}`;
  const c = rows[0];
  if (!c || c.status !== "ACTIVE" || c.environment !== "LIVE" || !c.apiTokenEnc || !c.apiVerifiedAt) return { checked: 0, verified: 0, mismatched: 0 };
  const lines = await db.$queryRaw<any[]>`SELECT "id","reference","direction","amount","balanceAfter","description","occurredAt" FROM "AccountingBankTransaction" WHERE "connectionId"=${c.id} AND "verification"='UNVERIFIED' AND "scope"='REAL' AND "occurredAt" IS NOT NULL ORDER BY "occurredAt" LIMIT 200`;
  if (!lines.length) return { checked: 0, verified: 0, mismatched: 0 };
  const adapter = adapterFor(c.provider);
  if (!adapter.fetchHistory) return { checked: lines.length, verified: 0, mismatched: 0 };
  const token = decryptSecret(c.apiTokenEnc, `${c.id}:api`);
  const from = new Date(new Date(lines[0].occurredAt).getTime() - 3600000);
  const to = new Date(Math.min((opts.now ?? new Date()).getTime() + 3600000, new Date(lines[lines.length - 1].occurredAt).getTime() + 3600000));
  const facts: NormalizedTxn[] = [];
  for (let page = 1; page <= 20; page++) {
    const batch = await adapter.fetchHistory({ token, environment: c.environment, providerAccountRef: c.providerAccountRef, from, to, page, fetchImpl });
    for (const item of batch.items) {
      try {
        const f = adapter.parse(item);
        if (f.idKind === "API_UUID") facts.push(f);
      } catch { /* an item we cannot read proves nothing */ }
    }
    if (!batch.hasMore) break;
    await new Promise((r) => setTimeout(r, 400)); // 3 requests/second at most
  }
  let verified = 0, mismatched = 0;
  const proven: string[] = [];
  for (const line of lines) {
    const hit = facts.map((f) => ({ f, r: sameFact(line, f, c) })).find((x) => x.r.ok);
    if (hit && !hit.f.suspectedTest) {
      const before = verified;
      verified += await db.$transaction(async (tx) => {
        // the provider's UUID is recorded as PROOF; it is not (and never was) the webhook's numeric id
        const done = await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "verification"='VERIFIED',"isSandbox"=FALSE,"apiTxnId"=${hit.f.providerTxnId} WHERE "id"=${line.id} AND "verification"='UNVERIFIED'`;
        // now proven, a line the company can see is labelled by the account's rules, as a polled line is in processOne (label only)
        if (done && c.shareScope === "ALL")
          await classifyNewLines(tx, { id: c.grantedBy ?? c.createdBy, organizationId: c.organizationId, role: "SUPER_ADMIN" } as Actor, c.accountId, [line.id], "provider");
        return done;
      });
      if (verified > before) proven.push(line.id);
    } else mismatched++;
  }
  // a webhook line becomes real only here: its "Vừa chi" push goes now (after commit), never for an unproven line
  await afterSpend(db, proven);
  return { checked: lines.length, verified, mismatched };
}

export async function verifyAllPending(db: PrismaClient, opts: { fetchImpl?: typeof fetch; now?: Date } = {}) {
  const conns = await db.$queryRaw<{ id: string }[]>`SELECT DISTINCT c."id" FROM "BankConnection" c JOIN "AccountingBankTransaction" b ON b."connectionId"=c."id" WHERE c."status"='ACTIVE' AND c."environment"='LIVE' AND c."apiTokenEnc" IS NOT NULL AND b."verification"='UNVERIFIED'`;
  const out = { connections: conns.length, verified: 0 };
  for (const { id } of conns) out.verified += (await verifyPending(db, id, opts).catch(() => ({ verified: 0 }))).verified;
  return out;
}
