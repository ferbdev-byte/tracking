import { randomBytes, randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { AccountingError, text, uuid, version } from "../accounting/rules";
import type { Actor } from "../accounting/workflow";
import { encryptSecret, SecretsUnavailable, secretsConfigured, accountHash } from "./secrets";
import { adapters, adapterFor, bankHttp, isUuid } from "./providers";
import { decryptSecret } from "./secrets";
import { pollSeconds } from "./poller";

type DB = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">;

export const PROVIDERS = Object.keys(adapters);
const STALE_SYNC_MS = 3 * 3600000;
const POLL_STALE_MS = 5 * 60000;
const REJECT_WINDOW_MS = 24 * 3600000;

/** Real (LIVE) connections are off unless an operator deliberately enables them in the server configuration. */
export const liveEnabled = () => process.env.BANK_LIVE_ENABLED === "true";

async function audit(tx: DB, actor: Actor, action: string, id: string, detail: unknown) {
  await tx.$executeRaw`INSERT INTO "AuditLog" ("id","organizationId","actorUserId","action","resourceType","resourceId","metadata") VALUES (${randomUUID()},${actor.organizationId},${actor.id},${action},'BankConnection',${id},${JSON.stringify({ role: actor.role, result: "SUCCESS", ...(detail as object) })})`;
}

const COLS = `c."id",c."accountId",a."name" AS "accountName",c."provider",c."environment",c."status",c."authMode",c."ingestMode",c."nextSyncAt",c."lastSyncAttemptAt",c."syncFailures",c."lastSyncFound",c."providerAccountLast4",c."shareScope",c."ownerGrantEvidence",c."grantedAt",c."apiVerifiedAt",c."providerAccountRef",c."lastEventAt",c."lastSyncAt",c."lastSyncStatus",c."lastBackfilled",c."rejectedCount",c."lastRejectedAt",c."lastError",c."version",(c."apiTokenEnc" IS NOT NULL) AS "hasApiToken",(c."webhookSecretEnc" IS NOT NULL) AS "hasSecret"`;

export type Alert = { code: string; level: "WARN" | "ERROR"; message: string };

/** Connection health from facts only. "live" is true only for a LIVE, granted, active connection without errors. */
export function computeHealth(c: any, stats: { failed: number; conflicts: number; pending: number; testExcluded?: number; unverifiable?: number }, now = new Date()) {
  const alerts: Alert[] = [];
  if (c.status === "PENDING_OWNER_GRANT") alerts.push({ code: "NOT_GRANTED", level: "WARN", message: "Chưa kết nối: chủ tài khoản chưa cấp quyền hoặc chưa được ghi nhận." });
  if (c.status === "PAUSED") alerts.push({ code: "PAUSED", level: "WARN", message: "Kết nối đang tạm dừng: giao dịch mới sẽ không được nhận." });
  if (c.status === "REVOKED") alerts.push({ code: "REVOKED", level: "WARN", message: "Kết nối đã thu hồi." });
  const polling = c.ingestMode === "POLLING";
  if (c.status === "ACTIVE") {
    if (stats.failed) alerts.push({ code: "INBOX_FAILED", level: "ERROR", message: `${stats.failed} sự kiện nhận được nhưng xử lý thất bại nhiều lần. Có thể đang thiếu giao dịch.` });
    if (stats.conflicts) alerts.push({ code: "INBOX_CONFLICT", level: "WARN", message: `${stats.conflicts} giao dịch trùng mã nhưng khác nội dung so với dữ liệu đã có. Cần kiểm tra.` });
    if (polling) {
      // Polling: freshness is measured from the last SUCCESSFUL pass; a failing pass is shown with its reason and when it retries.
      const staleMs = Math.max(POLL_STALE_MS, 4 * pollSeconds() * 1000);
      const failing = c.lastSyncStatus && String(c.lastSyncStatus).startsWith("FAILED");
      if (!c.lastSyncAt) alerts.push({ code: "POLL_PENDING", level: "WARN", message: "Chưa có lần cập nhật nào. Lần đầu sẽ chạy trong vài chục giây." });
      else if (now.getTime() - new Date(c.lastSyncAt).getTime() > staleMs) alerts.push({ code: "POLL_STALE", level: "ERROR", message: `Lần cập nhật thành công gần nhất đã quá ${Math.round(staleMs / 60000)} phút. Giao dịch mới có thể chưa hiện.` });
      if (failing) alerts.push({ code: "POLL_FAILED", level: "ERROR", message: `Lần đồng bộ gần nhất lỗi (${Number(c.syncFailures) || 1} lần liên tiếp): ${String(c.lastSyncStatus).slice(8)}${c.nextSyncAt ? ". Tự thử lại lúc " + new Date(c.nextSyncAt).toISOString() : ""}` });
    } else {
      if (c.rejectedCount > 0 && c.lastRejectedAt && now.getTime() - new Date(c.lastRejectedAt).getTime() < REJECT_WINDOW_MS)
        alerts.push({ code: "REJECTED_RECENT", level: "WARN", message: `Có ${c.rejectedCount} yêu cầu bị từ chối vì sai chữ ký hoặc quá hạn. Kiểm tra khóa bí mật hoặc có kẻ giả mạo.` });
    }
    if (polling) {
      // nothing else: there is no webhook to lose, so no "webhook missed" or "no backfill" warnings apply
    } else if (c.hasApiToken) {
      if (!c.lastSyncAt) alerts.push({ code: "SYNC_NEVER", level: "WARN", message: "Chưa từng đồng bộ bù. Webhook bị lỡ sẽ không được phát hiện." });
      else if (now.getTime() - new Date(c.lastSyncAt).getTime() > STALE_SYNC_MS) alerts.push({ code: "SYNC_STALE", level: "ERROR", message: "Lần đồng bộ bù gần nhất đã quá 3 giờ. Dữ liệu có thể thiếu." });
      if (c.lastSyncStatus && String(c.lastSyncStatus).startsWith("FAILED")) alerts.push({ code: "SYNC_FAILED", level: "ERROR", message: `Đồng bộ bù lỗi: ${String(c.lastSyncStatus).slice(8)}` });
      if (c.lastBackfilled > 0) alerts.push({ code: "GAP_BACKFILLED", level: "WARN", message: `Lần đồng bộ bù gần nhất tìm thấy ${c.lastBackfilled} giao dịch mà webhook đã bỏ lỡ.` });
    } else alerts.push({ code: "NO_BACKFILL", level: "WARN", message: "Chưa có mã API để đồng bộ bù: nếu webhook mất, giao dịch sẽ không tự bù." });
  }
  const verified = c.environment === "LIVE" && Boolean(c.apiVerifiedAt);
  if (c.status === "ACTIVE" && c.environment === "LIVE" && !verified)
    alerts.push({ code: "UNVERIFIED", level: "ERROR", message: "Chưa xác minh tài khoản qua API nhà cung cấp: giao dịch nhận được chưa được tính." });
  if (c.status === "ACTIVE" && stats.testExcluded)
    alerts.push({ code: "TEST_EXCLUDED", level: "WARN", message: `${stats.testExcluded} sự kiện bị loại vì có dấu hiệu là giao dịch gửi thử/mô phỏng của nhà cung cấp (không tính vào dòng tiền thật).` });
  if (c.status === "ACTIVE" && stats.unverifiable)
    alerts.push({ code: "UNVERIFIABLE", level: "ERROR", message: `${stats.unverifiable} giao dịch nhận quá 24 giờ mà API nhà cung cấp không xác nhận có tồn tại. Có thể là giao dịch mô phỏng hoặc API bị lỗi; chưa được tính.` });
  const errors = alerts.some((a) => a.level === "ERROR");
  const live = c.environment === "LIVE" && c.status === "ACTIVE" && Boolean(c.grantedAt) && verified && !errors;
  return {
    state: c.status !== "ACTIVE" ? c.status : errors ? "DEGRADED" : "HEALTHY",
    // What the dashboard shows as "last updated" and "sync status". lastSyncAt is only ever set by a SUCCESSFUL pass.
    sync: {
      mode: c.ingestMode ?? "WEBHOOK",
      intervalSeconds: polling ? pollSeconds() : null,
      lastSuccessAt: c.lastSyncAt ?? null,
      lastAttemptAt: c.lastSyncAttemptAt ?? null,
      nextAttemptAt: polling ? c.nextSyncAt ?? null : null,
      status: !c.lastSyncStatus ? "NEVER" : String(c.lastSyncStatus).startsWith("FAILED") ? "FAILED" : "OK",
      failuresInARow: Number(c.syncFailures) || 0,
      lastFound: Number(c.lastSyncFound) || 0,
    },
    // The UI may only say "đồng bộ trực tiếp" when this is true: a granted, active, error-free LIVE connection.
    live,
    sandbox: c.environment === "SANDBOX",
    verified,
    alerts,
  };
}

export async function listConnections(db: DB, org: string, now = new Date()) {
  const rows = await db.$queryRaw<any[]>(
    Prisma.sql`SELECT ${Prisma.raw(COLS)},
      (SELECT COUNT(*)::int FROM "BankWebhookInbox" i WHERE i."connectionId"=c."id" AND i."status"='FAILED') AS "failed",
      (SELECT COUNT(*)::int FROM "BankWebhookInbox" i WHERE i."connectionId"=c."id" AND i."status"='CONFLICT') AS "conflicts",
      (SELECT COUNT(*)::int FROM "BankWebhookInbox" i WHERE i."connectionId"=c."id" AND i."status"='RECEIVED') AS "pending",
      (SELECT COUNT(*)::int FROM "AccountingBankTransaction" b WHERE b."connectionId"=c."id" AND b."verification"='TEST_EXCLUDED') AS "testExcluded",
      (SELECT COUNT(*)::int FROM "AccountingBankTransaction" b WHERE b."connectionId"=c."id" AND b."verification"='UNVERIFIED' AND b."createdAt"<NOW()-INTERVAL '24 hours') AS "unverifiable",
      (SELECT COUNT(*)::int FROM "AccountingBankTransaction" b WHERE b."connectionId"=c."id" AND b."verification"='UNVERIFIED') AS "unverifiedLines"
      FROM "BankConnection" c JOIN "AccountingAccount" a ON a."id"=c."accountId" AND a."organizationId"=c."organizationId"
      WHERE c."organizationId"=${org} ORDER BY c."createdAt" DESC LIMIT 100`,
  );
  return rows.map((r) => ({ ...r, health: computeHealth(r, { failed: r.failed, conflicts: r.conflicts, pending: r.pending, testExcluded: r.testExcluded, unverifiable: r.unverifiable }, now) }));
}

export async function createConnection(tx: DB, actor: Actor, input: any) {
  const provider = String(input?.provider ?? "");
  if (!PROVIDERS.includes(provider)) throw new AccountingError("Nhà cung cấp chưa được hỗ trợ.", 400);
  const environment = provider === "SANDBOX" ? "SANDBOX" : input?.environment === "SANDBOX" ? "SANDBOX" : input?.environment === "LIVE" ? "LIVE" : null;
  if (!environment) throw new AccountingError("Chọn môi trường: kết nối thật (LIVE) hoặc thử nghiệm (SANDBOX).", 400);
  const last4 = text(input?.providerAccountLast4, 4);
  const ref = input?.providerAccountRef ? String(input.providerAccountRef).trim() : null;
  if (ref && !isUuid(ref)) throw new AccountingError("Mã tài khoản của SePay phải là UUID (lấy từ API tài khoản ngân hàng).", 400);
  if (!/^\d{4}$/.test(last4)) throw new AccountingError("Chỉ nhập đúng 4 chữ số cuối của tài khoản.", 400);
  const authMode = input?.authMode === "APIKEY" ? "APIKEY" : "HMAC";
  // Polling is the default: it needs no webhook, no signing secret and no public URL. The in-memory simulator has no API to poll, so it stays webhook-only.
  const ingestMode = provider === "SANDBOX" || input?.ingestMode === "WEBHOOK" ? "WEBHOOK" : "POLLING";
  const shareScope = input?.shareScope === "ALL" ? "ALL" : "HELD";
  const accounts = await tx.$queryRaw<any[]>`SELECT "id","type","isActive","accountLast4" FROM "AccountingAccount" WHERE "id"=${uuid(input?.accountId)} AND "organizationId"=${actor.organizationId}`;
  if (!accounts.length) throw new AccountingError("Không tìm thấy tài khoản trong danh mục.", 404);
  const a = accounts[0];
  if (!a.isActive || a.type !== "BANK") throw new AccountingError("Chỉ tài khoản ngân hàng đang dùng mới kết nối được.", 400);
  if (a.accountLast4 && a.accountLast4 !== last4) throw new AccountingError("4 số cuối không khớp với tài khoản đã khai báo trong danh mục.", 400);
  const id = randomUUID();
  try {
    await tx.$executeRaw`INSERT INTO "BankConnection" ("id","organizationId","accountId","provider","environment","authMode","ingestMode","providerAccountLast4","providerAccountRef","shareScope","createdBy") VALUES (${id},${actor.organizationId},${a.id},${provider},${environment},${authMode},${ingestMode},${last4},${ref},${shareScope},${actor.id})`;
  } catch (e: any) {
    if (e?.code === "P2010" && e?.meta?.code === "23505") throw new AccountingError("Tài khoản này đã có một kết nối đang dùng. Thu hồi kết nối cũ trước.", 409);
    throw e;
  }
  await audit(tx, actor, "BANK_CONNECTION_CREATE", id, { provider, environment, accountId: a.id, shareScope, authMode, ingestMode });
  return { id, status: "PENDING_OWNER_GRANT", ingestMode, ...(ingestMode === "WEBHOOK" ? { webhookPath: `/api/v1/bank-webhooks/${id}` } : {}) };
}

async function load(tx: DB, actor: Actor, id: string, expected: unknown) {
  const rows = await tx.$queryRaw<any[]>`SELECT * FROM "BankConnection" WHERE "id"=${uuid(id)} AND "organizationId"=${actor.organizationId} FOR UPDATE`;
  if (!rows.length) throw new AccountingError("Không tìm thấy kết nối.", 404);
  if (expected === undefined || expected === null) throw new AccountingError("Thiếu số phiên bản của kết nối. Tải lại rồi thao tác lại.", 400, { code: "VERSION_REQUIRED" });
  if (rows[0].version !== version(expected)) throw new AccountingError("Kết nối vừa được người khác cập nhật. Thao tác của bạn chưa được ghi. Tải lại để xem bản mới nhất.", 409, { code: "STALE_VERSION", currentVersion: rows[0].version });
  return rows[0];
}

/**
 * Activation records that the account OWNER granted access at the provider. Tracking never performs or fakes that
 * grant (it never sees bank passwords or OTPs). LIVE activation additionally needs the server-level switch.
 */
export async function activate(tx: DB, actor: Actor, id: string, input: any) {
  const c = await load(tx, actor, id, input?.version);
  if (c.status !== "PENDING_OWNER_GRANT") throw new AccountingError("Chỉ kết nối đang chờ chủ tài khoản cấp quyền mới kích hoạt được.", 409);
  if (input?.ownerConfirmed !== true) throw new AccountingError("Cần xác nhận rằng chủ tài khoản đã tự cấp quyền kết nối.", 400);
  const evidence = text(input?.ownerGrantEvidence, 500);
  if (evidence.length < 10) throw new AccountingError("Ghi rõ bằng chứng chủ tài khoản đã cấp quyền (ai, ngày nào, qua kênh nào).", 400);
  if (c.environment === "LIVE" && !liveEnabled())
    throw new AccountingError("Kết nối thật chưa được bật trong cấu hình hệ thống (BANK_LIVE_ENABLED). Chỉ kết nối thử nghiệm được kích hoạt.", 403, { code: "LIVE_DISABLED" });
  if (!secretsConfigured()) throw new AccountingError(new SecretsUnavailable().message, 503, { code: "SECRETS_UNAVAILABLE" });
  const polling = c.ingestMode === "POLLING";
  // Polling has no webhook: no signing secret is created or accepted. Webhook connections keep their (generated or supplied) secret.
  const generated = polling || input?.webhookSecret ? null : randomBytes(32).toString("hex");
  const secret = polling ? "" : input?.webhookSecret ? text(input.webhookSecret, 200) : generated!;
  if (!polling && secret.length < 16) throw new AccountingError("Khóa bí mật webhook quá ngắn (tối thiểu 16 ký tự).", 400);
  const token = input?.apiToken ? text(input.apiToken, 300) : null;
  // A real connection is only ever trusted through the provider's own API: no token, no Live (the last 4 digits prove nothing).
  // A polling connection IS the API token: without it there is nothing to poll with.
  if ((c.environment === "LIVE" || polling) && !token) throw new AccountingError(polling ? "Đồng bộ định kỳ bắt buộc có mã API của nhà cung cấp." : "Kết nối thật bắt buộc có mã API của nhà cung cấp để xác minh tài khoản và từng giao dịch.", 400, { code: "API_TOKEN_REQUIRED" });
  // Test and Live must never share a signing secret, or a Test-mode webhook could authenticate against a Live connection.
  const others = polling ? [] : await tx.$queryRaw<any[]>`SELECT "id","webhookSecretEnc" FROM "BankConnection" WHERE "organizationId"=${actor.organizationId} AND "id"<>${c.id} AND "status"<>'REVOKED' AND "webhookSecretEnc" IS NOT NULL`;
  for (const o of others) {
    try {
      if (decryptSecret(o.webhookSecretEnc, `${o.id}:webhook`) === secret) throw new AccountingError("Khóa bí mật này đang dùng cho một kết nối khác. Dùng khóa riêng cho từng kết nối, nhất là giữa Test và Live.", 409, { code: "SECRET_REUSED" });
    } catch (e) {
      if (e instanceof AccountingError) throw e;
    }
  }
  // Initial access check without a human: the API token must reach a real account with the declared last 4 digits.
  let apiVerified = false;
  let providerRef: string | null = c.providerAccountRef;
  let numberHash: string | null = null;
  const catalog = (await tx.$queryRaw<any[]>`SELECT "bankName" FROM "AccountingAccount" WHERE "id"=${c.accountId}`)[0];
  if (token) {
    const adapter = adapterFor(c.provider);
    if (!adapter.verifyAccount) throw new AccountingError("Nhà cung cấp này chưa hỗ trợ xác minh tự động bằng mã API.", 400);
    const proof = await adapter.verifyAccount({ token, environment: c.environment, last4: c.providerAccountLast4, providerAccountRef: c.providerAccountRef, expectedBank: catalog?.bankName ?? null, fetchImpl: bankHttp.fetch }).catch((e: Error) => ({ ok: false as const, reason: `Không gọi được nhà cung cấp: ${e.message}` }));
    if (!proof.ok) throw new AccountingError(`Chưa xác minh được quyền kết nối: ${proof.reason}`, 422, { code: "ACCOUNT_NOT_VERIFIED" });
    apiVerified = true;
    providerRef = proof.providerAccountRef;
    numberHash = accountHash(proof.accountNumber); // the full number is hashed here and never stored
  }
  await tx.$executeRaw`UPDATE "BankConnection" SET "status"='ACTIVE',"ownerGrantEvidence"=${evidence},"grantedBy"=${actor.id},"grantedAt"=NOW(),"webhookSecretEnc"=${polling ? null : encryptSecret(secret, `${c.id}:webhook`)},"apiTokenEnc"=${token ? encryptSecret(token, `${c.id}:api`) : null},"providerAccountRef"=${providerRef},"accountNumberHash"=${numberHash},"apiVerifiedAt"=${apiVerified ? new Date() : null},"apiVerifiedNote"=${apiVerified ? "API nhà cung cấp xác nhận tài khoản (mã UUID, số tài khoản băm, ngân hàng)" : null},"nextSyncAt"=${polling ? new Date() : null},"syncCursorAt"=NULL,"syncFloorAt"=NULL,"syncFailures"=0,"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${c.id}`;
  await audit(tx, actor, "BANK_CONNECTION_ACTIVATE", c.id, { environment: c.environment, provider: c.provider, ingestMode: c.ingestMode, evidence, hasApiToken: Boolean(token), apiVerified, secretGenerated: Boolean(generated) });
  return { id: c.id, status: "ACTIVE", ingestMode: c.ingestMode, ...(polling ? {} : { webhookPath: `/api/v1/bank-webhooks/${c.id}` }), secretShownOnce: generated };
}

export async function setStatus(tx: DB, actor: Actor, id: string, input: any) {
  const c = await load(tx, actor, id, input?.version);
  const next = String(input?.status ?? "");
  const allowed: Record<string, string[]> = { ACTIVE: ["PAUSED", "REVOKED"], PAUSED: ["ACTIVE", "REVOKED"], PENDING_OWNER_GRANT: ["REVOKED"], REVOKED: [] };
  if (!(allowed[c.status] ?? []).includes(next)) throw new AccountingError("Không đổi được sang trạng thái này.", 409);
  if (next === "ACTIVE" && !c.grantedAt) throw new AccountingError("Kết nối chưa từng được chủ tài khoản cấp quyền.", 409);
  const reason = text(input?.reason ?? "", 300, next === "REVOKED");
  // Revoking removes our copy of the secrets; the owner should also revoke at the provider/bank.
  // Resuming never back-fills the paused period automatically (pausing means "do not receive new transactions"): the poll cursor restarts at now
  // and the schedule is due at once. An administrator can still run an explicit catch-up. Any lease is released so a stale one cannot block a resume.
  const resumed = next === "ACTIVE";
  await tx.$executeRaw`UPDATE "BankConnection" SET "status"=${next},"webhookSecretEnc"=CASE WHEN ${next}='REVOKED' THEN NULL ELSE "webhookSecretEnc" END,"apiTokenEnc"=CASE WHEN ${next}='REVOKED' THEN NULL ELSE "apiTokenEnc" END,
    "syncCursorAt"=CASE WHEN ${resumed} THEN NOW() ELSE "syncCursorAt" END,"syncFloorAt"=CASE WHEN ${resumed} THEN NOW() ELSE "syncFloorAt" END,"nextSyncAt"=CASE WHEN ${resumed} THEN NOW() ELSE "nextSyncAt" END,"syncFailures"=CASE WHEN ${resumed} THEN 0 ELSE "syncFailures" END,
    "syncLeaseUntil"=NULL,"syncLeaseBy"=NULL,"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${c.id}`;
  await audit(tx, actor, next === "REVOKED" ? "BANK_CONNECTION_REVOKE" : next === "PAUSED" ? "BANK_CONNECTION_PAUSE" : "BANK_CONNECTION_RESUME", c.id, { from: c.status, to: next, reason });
  return { id: c.id, status: next };
}

/** Change who may see this account's lines. Widening needs the owner's consent evidence; existing lines are released only on request. */
export async function setShareScope(tx: DB, actor: Actor, id: string, input: any) {
  const c = await load(tx, actor, id, input?.version);
  const scope = input?.shareScope;
  if (!["ALL", "HELD"].includes(scope)) throw new AccountingError("Phạm vi chia sẻ không hợp lệ.", 400);
  let released = 0;
  if (scope === "ALL" && c.shareScope !== "ALL") {
    const evidence = text(input?.ownerConsentEvidence, 500);
    if (evidence.length < 10) throw new AccountingError("Ghi rõ bằng chứng chủ tài khoản đồng ý chia sẻ toàn bộ giao dịch.", 400);
    if (input?.releaseExisting === true)
      released = await tx.$executeRaw`UPDATE "AccountingBankTransaction" SET "visibility"='SHARED' WHERE "connectionId"=${c.id} AND "organizationId"=${actor.organizationId} AND "visibility"='HELD'`;
    await audit(tx, actor, "BANK_CONNECTION_SHARE_SCOPE", c.id, { from: c.shareScope, to: scope, evidence, released });
  } else if (scope !== c.shareScope) await audit(tx, actor, "BANK_CONNECTION_SHARE_SCOPE", c.id, { from: c.shareScope, to: scope });
  await tx.$executeRaw`UPDATE "BankConnection" SET "shareScope"=${scope},"version"="version"+1,"updatedAt"=NOW() WHERE "id"=${c.id}`;
  return { id: c.id, shareScope: scope, released };
}
