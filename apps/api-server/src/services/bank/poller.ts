import { randomBytes } from "crypto";
import { hostname } from "os";
import { PrismaClient } from "@prisma/client";
import { bankHttp, ProviderHttpError } from "./providers";
import { decryptSecret } from "./secrets";
import { processInbox, pullHistory } from "./ingest";

/**
 * SePay API v2 polling. Tracking asks the provider's API (GET /v2/transactions, read-only) for new transactions of every ACTIVE
 * polling connection and feeds them through the SAME inbox as every other source, so:
 *   - nothing here creates a ledger entry, revenue, expense or settlement (a bank fact is only a bank fact);
 *   - duplicates are impossible: provider-independent dedupe key + the provider's own transaction id (unique per connection);
 *   - Test and Live stay apart: the connection's environment picks the host and the line scope, exactly as for the webhook path.
 * No webhook, HMAC secret or public URL is involved.
 *
 * Cursor: a TIME (the newest transaction time seen) minus an overlap, not a since_id. SePay documents no ordering guarantee for
 * since_id, so a time window that overlaps the previous one is the only way to be sure nothing slips between two passes; the
 * overlap is harmless because every item is deduplicated. A connection never reads data older than its own grant (minus the overlap).
 */
export const POLL_MIN_SECONDS = 30;
export const POLL_MAX_SECONDS = 60;
export const pollSeconds = () => {
  const n = Number(process.env.BANK_POLL_SECONDS);
  return Math.min(POLL_MAX_SECONDS, Math.max(POLL_MIN_SECONDS, Number.isFinite(n) && n > 0 ? Math.round(n) : 45));
};
export const OVERLAP_MS = 10 * 60000;
export const LEASE_MS = 3 * 60000;
const MAX_BACKOFF_MS = 10 * 60000;
const AUTH_RETRY_MS = 15 * 60000;

/** Seconds until the next attempt after a failure. Rate limits honour Retry-After; everything backs off exponentially and is capped. */
export function backoffAfter(err: unknown, failures: number, intervalMs: number): number {
  const exp = (base: number) => Math.min(MAX_BACKOFF_MS, base * 2 ** Math.min(failures, 8));
  if (err instanceof ProviderHttpError) {
    if (err.kind === "RATE_LIMIT") return Math.min(MAX_BACKOFF_MS, Math.max(err.retryAfterMs ?? 0, exp(60000)));
    if (err.kind === "AUTH") return AUTH_RETRY_MS; // a refused token will not heal by itself: do not hammer the provider
    if (err.kind === "NETWORK" || err.kind === "SERVER") return exp(Math.max(intervalMs, 30000));
    return exp(5 * 60000 / 4);
  }
  return exp(Math.max(intervalMs, 30000));
}

export type PollOutcome =
  | { status: "SKIPPED"; reason: "NOT_DUE" | "LEASED" | "NOT_POLLING" }
  | { status: "OK"; found: number; fresh: number; unreadable: number; pages: number }
  | { status: "FAILED"; message: string; retryInMs: number };

export const newWorkerId = () => `${hostname()}:${process.pid}:${randomBytes(3).toString("hex")}`;

/**
 * Poll ONE connection once. Safe to call from any number of workers at the same time: an atomic lease on the row means exactly one
 * of them runs it; the others get SKIPPED/LEASED. `force` (manual "sync now") ignores the schedule but never the lease.
 */
export async function pollConnection(
  db: PrismaClient,
  connectionId: string,
  opts: { fetchImpl?: typeof fetch; now?: Date; sleep?: (ms: number) => Promise<void>; workerId?: string; force?: boolean } = {},
): Promise<PollOutcome> {
  const now = opts.now ?? new Date();
  const fetchImpl = opts.fetchImpl ?? bankHttp.fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const worker = opts.workerId ?? newWorkerId();
  const leaseUntil = new Date(now.getTime() + LEASE_MS);
  const claimed = await db.$queryRaw<any[]>`UPDATE "BankConnection" SET "syncLeaseUntil"=${leaseUntil},"syncLeaseBy"=${worker},"lastSyncAttemptAt"=${now}
    WHERE "id"=${connectionId} AND "status"='ACTIVE' AND "ingestMode"='POLLING' AND "apiTokenEnc" IS NOT NULL
      AND ("syncLeaseUntil" IS NULL OR "syncLeaseUntil"<${now})
      AND (${opts.force === true} OR "nextSyncAt" IS NULL OR "nextSyncAt"<=${now})
    RETURNING *`;
  if (!claimed.length) {
    const why = await db.$queryRaw<any[]>`SELECT "status","ingestMode","syncLeaseUntil" FROM "BankConnection" WHERE "id"=${connectionId}`;
    const r = why[0];
    if (!r || r.status !== "ACTIVE" || r.ingestMode !== "POLLING") return { status: "SKIPPED", reason: "NOT_POLLING" };
    return { status: "SKIPPED", reason: r.syncLeaseUntil && new Date(r.syncLeaseUntil) >= now ? "LEASED" : "NOT_DUE" };
  }
  const c = claimed[0];
  const intervalMs = pollSeconds() * 1000;
  try {
    let token: string;
    try {
      token = decryptSecret(c.apiTokenEnc, `${c.id}:api`);
    } catch {
      throw new ProviderHttpError("Không giải mã được mã API đã lưu. Nhập lại mã API.", "AUTH");
    }
    // Window: never earlier than the owner's grant (minus the overlap) and never earlier than a resume (syncFloorAt, no overlap: the paused period is
    // not back-filled). First pass starts at the grant; later passes start at the cursor minus the overlap.
    const grant = c.grantedAt ? new Date(c.grantedAt).getTime() : now.getTime();
    const resumeFloor = c.syncFloorAt ? new Date(c.syncFloorAt).getTime() : 0;
    const start = Math.max(grant, c.syncCursorAt ? new Date(c.syncCursorAt).getTime() : grant);
    const from = new Date(Math.max(grant - OVERLAP_MS, start - OVERLAP_MS, resumeFloor));
    const pulled = await pullHistory(db, c, token, { from, to: now, fetchImpl, sleep });
    // Make the new lines visible right away instead of waiting for the next inbox tick.
    await processInbox(db, { limit: 500 });
    const cursor = pulled.newestAt && pulled.newestAt.getTime() > start ? new Date(Math.min(pulled.newestAt.getTime(), now.getTime())) : new Date(start);
    const next = new Date(now.getTime() + intervalMs);
    const warn = pulled.unreadable ? `${pulled.unreadable} giao dịch có dạng không đọc được (đã lưu để kiểm tra)` : null;
    await db.$executeRaw`UPDATE "BankConnection" SET "lastSyncAt"=${now},"lastSyncStatus"=${warn ? "FAILED: " + warn : "OK"},"lastBackfilled"=${pulled.fresh},"lastSyncFound"=${pulled.found},
      "syncFailures"=0,"nextSyncAt"=${next},"syncCursorAt"=${cursor},"lastError"=${warn},"syncLeaseUntil"=NULL,"syncLeaseBy"=NULL
      WHERE "id"=${c.id} AND "syncLeaseBy"=${worker}`;
    return { status: "OK", found: pulled.found, fresh: pulled.fresh, unreadable: pulled.unreadable, pages: pulled.pages };
  } catch (e: any) {
    const failures = Number(c.syncFailures ?? 0) + 1;
    const retryInMs = backoffAfter(e, failures, intervalMs);
    const message = String(e?.message ?? e).slice(0, 280);
    await db.$executeRaw`UPDATE "BankConnection" SET "lastSyncStatus"=${"FAILED: " + message},"lastError"=${message},"syncFailures"=${failures},"nextSyncAt"=${new Date(now.getTime() + retryInMs)},
      "syncLeaseUntil"=NULL,"syncLeaseBy"=NULL WHERE "id"=${c.id} AND "syncLeaseBy"=${worker}`;
    return { status: "FAILED", message, retryInMs };
  }
}

/** Connections whose turn has come. The lease inside pollConnection is what makes this safe with several workers. */
export async function pollDue(db: PrismaClient, opts: { fetchImpl?: typeof fetch; now?: Date; sleep?: (ms: number) => Promise<void>; workerId?: string; max?: number } = {}) {
  const now = opts.now ?? new Date();
  const due = await db.$queryRaw<{ id: string }[]>`SELECT "id" FROM "BankConnection" WHERE "status"='ACTIVE' AND "ingestMode"='POLLING' AND "apiTokenEnc" IS NOT NULL
    AND ("nextSyncAt" IS NULL OR "nextSyncAt"<=${now}) AND ("syncLeaseUntil" IS NULL OR "syncLeaseUntil"<${now}) ORDER BY "nextSyncAt" NULLS FIRST LIMIT ${opts.max ?? 20}`;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const out = { due: due.length, ok: 0, failed: 0, skipped: 0 };
  for (const { id } of due) {
    const r = await pollConnection(db, id, { ...opts, now, sleep });
    if (r.status === "OK") out.ok++;
    else if (r.status === "FAILED") out.failed++;
    else out.skipped++;
    if (due.length > 1) await sleep(400); // the provider allows 3 requests per second per IP
  }
  return out;
}

/** In-process scheduler: a light tick every 10 s; each connection runs when its own nextSyncAt (30-60 s) is due. Returns a stop function. */
export function startBankPoller(db: PrismaClient, log: (msg: string, err?: unknown) => void = () => undefined) {
  const workerId = newWorkerId();
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void pollDue(db, { workerId })
      .catch((e) => log("polling tick failed", e))
      .finally(() => {
        running = false;
      });
  }, 10_000);
  timer.unref?.();
  return () => clearInterval(timer);
}
