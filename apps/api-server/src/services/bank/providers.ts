import { createHash, createHmac, timingSafeEqual } from "crypto";

/**
 * Provider adapters. Each one turns a provider's event into ONE normalised bank fact and knows how to authenticate
 * the provider's webhook. Field names below follow SePay's OFFICIAL documentation (docs/financial-audit/23). That is not
 * proof that any real account has been granted or that a real response matches: scripts/sepay-sandbox-check.ts is the
 * check against the real Test-mode API.
 */
export type Direction = "IN" | "OUT";
/**
 * SePay uses TWO unrelated transaction ids: the webhook sends an integer, API v2 uses a UUID, and the documentation says
 * there is no field mapping one to the other ("đối chiếu dựa trên các trường nghiệp vụ"). They are therefore never compared.
 */
export type IdKind = "WEBHOOK_NUMERIC" | "API_UUID";
export type NormalizedTxn = {
  idKind: IdKind;
  providerTxnId: string;
  /** Provider-independent identity of the BANK FACT, used to dedupe webhook vs. history API vs. manual statement. */
  dedupeKey: string;
  accountNumber: string;
  /** API v2 only: the provider's own account id (UUID) this transaction belongs to. */
  bankAccountId: string | null;
  bankName: string | null;
  direction: Direction;
  amount: bigint;
  occurredAt: Date;
  reference: string;
  description: string;
  /** null = the bank did not report a balance (never a guessed 0). */
  balanceAfter: bigint | null;
  /** Set when the payload carries the provider's documented marker of a SIMULATED transaction. */
  suspectedTest: string | null;
};
export type VerifyInput = { rawBody: Buffer; headers: Record<string, string | string[] | undefined>; secret: string; authMode: "HMAC" | "APIKEY"; now: Date };
export type Verdict = { ok: true } | { ok: false; reason: string };
export type HistoryPage = { items: unknown[]; hasMore: boolean };
export type AccountProof = { ok: true; providerAccountRef: string; accountNumber: string; bankName: string | null } | { ok: false; reason: string };

export interface BankProviderAdapter {
  readonly id: "SEPAY" | "SANDBOX";
  /** true only when the provider's authentication scheme was read from its official documentation. */
  readonly documented: boolean;
  verify(input: VerifyInput): Verdict;
  /** Parse one raw event (webhook body or one history item). Throws a plain message when it is not a valid bank fact. */
  parse(raw: unknown): NormalizedTxn;
  /** Webhook bodies carry one transaction. */
  parseWebhookBody(rawBody: string): unknown;
  /**
   * Proves the token reaches a REAL account at the provider and returns its reliable identity (provider account id + full number,
   * the latter only so the caller can hash it). The last 4 digits alone are never accepted as identity.
   */
  verifyAccount?(args: { token: string; environment: "LIVE" | "SANDBOX"; last4: string; providerAccountRef?: string | null; expectedBank?: string | null; fetchImpl: typeof fetch }): Promise<AccountProof>;
  /** Catch-up pull. `fetchImpl` is injected so tests never touch a network. */
  fetchHistory?(args: { token: string; environment: "LIVE" | "SANDBOX"; providerAccountRef?: string | null; from: Date; to: Date; page: number; fetchImpl: typeof fetch }): Promise<HistoryPage>;
}

const header = (h: VerifyInput["headers"], name: string) => {
  const v = h[name.toLowerCase()];
  return Array.isArray(v) ? v[0] : v;
};
const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
export const REPLAY_WINDOW_SECONDS = 300;
/** Test seam: production uses the real fetch; tests replace it so no network is ever touched. */
export const bankHttp: { fetch: typeof fetch } = { fetch: (...a: Parameters<typeof fetch>) => globalThis.fetch(...a) };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
/** SePay v2 returns `active` as the STRING "1"/"0" (seen on the real sandbox 2026-11-03). Anything not known to mean "active" counts as inactive. */
export const isActive = (v: unknown) => v === true || v === 1 || v === "1" || v === "true";
/** Compares bank names loosely ("ACB", "Ngan hang TMCP A Chau" is NOT matched: only the short code is trusted). */
export const sameBank = (a: string | null | undefined, b: string | null | undefined) =>
  !a || !b || String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/**
 * Every provider call is a plain GET with a bearer token. SePay's API tokens cannot be restricted ("SePay chưa hỗ trợ phân quyền
 * cho API": a token has FULL access), so the only guarantee Tracking can give is that it never issues anything but GET.
 */
async function get(fetchImpl: typeof fetch, url: string, token: string) {
  return fetchImpl(url, { method: "GET", headers: { Authorization: `Bearer ${token}` } });
}
/** A provider call that failed, classified so the poller knows whether to back off (429, 5xx, network) or stop hammering (401/403). */
export class ProviderHttpError extends Error {
  constructor(
    message: string,
    readonly kind: "RATE_LIMIT" | "AUTH" | "SERVER" | "NETWORK" | "CLIENT",
    readonly status: number | null = null,
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
  }
}
const retryAfter = (res: Response): number | null => {
  const v = Number(res.headers?.get?.("retry-after"));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 3600) * 1000 : null;
};
const classify = (res: Response, what: string): ProviderHttpError | null => {
  if (res.ok) return null;
  if (res.status === 429) return new ProviderHttpError(`SePay giới hạn tần suất gọi API (429) khi ${what}.`, "RATE_LIMIT", 429, retryAfter(res));
  if (res.status === 401 || res.status === 403) return new ProviderHttpError(`SePay từ chối mã API (${res.status}) khi ${what}. Mã có thể đã bị thu hồi hoặc thuộc môi trường khác.`, "AUTH", res.status);
  if (res.status >= 500) return new ProviderHttpError(`SePay lỗi máy chủ (${res.status}) khi ${what}.`, "SERVER", res.status);
  return new ProviderHttpError(`SePay trả lỗi ${res.status} khi ${what}.`, "CLIENT", res.status);
};
const base = (env: "LIVE" | "SANDBOX") => (env === "SANDBOX" ? "https://userapi-sandbox.sepay.vn" : "https://userapi.sepay.vn");

/**
 * SePay's documentation says simulated transactions get a `referenceCode` starting with "SB" and simulated virtual accounts
 * use the "SBSEPAY" prefix. There is NO documented flag or header, so this is only a hint; the authoritative check is whether
 * the provider's LIVE API knows the transaction.
 */
export function simulationHint(raw: any): string | null {
  const ref = String(raw?.referenceCode ?? raw?.reference_number ?? "");
  if (/^SB/i.test(ref)) return "referenceCode bắt đầu bằng SB (dấu hiệu giao dịch mô phỏng)";
  if (/SBSEPAY/i.test(`${raw?.subAccount ?? ""} ${raw?.va ?? ""} ${raw?.content ?? raw?.transaction_content ?? ""}`)) return "có tiền tố SBSEPAY (tài khoản ảo mô phỏng)";
  return null;
}

/** Identity of a bank fact independent of how it reached us. The bank's own reference is the strongest part. */
export function dedupeKeyOf(t: { accountNumber: string; direction: Direction; amount: bigint; occurredAt: Date; reference: string; description: string }) {
  if (t.reference) return `ref:${t.reference}|${t.direction}|${t.amount}`;
  const h = createHash("sha256").update([t.accountNumber, t.occurredAt.toISOString(), t.direction, String(t.amount), t.description].join("|")).digest("hex");
  return `h:${h.slice(0, 32)}`;
}

const positive = (v: unknown, label: string): bigint => {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
  if (!/^\d{1,12}$/.test(s) || BigInt(s) <= BigInt(0)) throw new Error(`${label} không hợp lệ.`);
  return BigInt(s);
};
/** "YYYY-MM-DD HH:mm:ss" in Vietnam time (UTC+7), as SePay documents it. */
function vnTime(value: unknown): Date {
  const m = typeof value === "string" ? value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/) : null;
  if (!m) throw new Error("Thời gian giao dịch không hợp lệ.");
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+07:00`);
  if (Number.isNaN(d.getTime())) throw new Error("Thời gian giao dịch không hợp lệ.");
  return d;
}
const balance = (accumulated: unknown): bigint | null =>
  accumulated === undefined || accumulated === null || !Number.isFinite(Number(accumulated)) || Number(accumulated) === 0 ? null : BigInt(Math.trunc(Number(accumulated)));

/**
 * SePay (official docs read 2026-11): webhook auth = HMAC-SHA256 over `${timestamp}.${rawBody}` with the secret,
 * header `X-SePay-Signature: sha256=<hex>` + `X-SePay-Timestamp` (unix seconds, ±5 min), or `Authorization: Apikey <key>`.
 * Webhook payload: id (integer), gateway, transactionDate, accountNumber, content, description, transferType (in|out),
 * transferAmount (always positive), accumulated (0 when the bank does not report it), referenceCode.
 * API v2 transaction: id (UUID), transaction_date, account_number, va, transfer_type, amount_in, amount_out, accumulated,
 * transaction_content, reference_number, code, bank_brand_name, bank_account_id (UUID), va_id, webhook_success.
 * API v2 bank account: id (UUID), account_holder_name, account_number, accumulated, last_transaction, label, active,
 * bank_short_name, bank_full_name, bank_code. Envelope: { status, data, meta.pagination }.
 */
export const sepay: BankProviderAdapter = {
  id: "SEPAY",
  documented: true,
  verify({ rawBody, headers, secret, authMode, now }) {
    if (!secret) return { ok: false, reason: "no-secret" };
    if (authMode === "APIKEY") {
      const auth = header(headers, "authorization") ?? "";
      return auth.startsWith("Apikey ") && safeEqual(auth.slice(7), secret) ? { ok: true } : { ok: false, reason: "bad-api-key" };
    }
    const signature = header(headers, "x-sepay-signature");
    const ts = header(headers, "x-sepay-timestamp");
    if (!signature || !ts || !/^\d{9,12}$/.test(ts)) return { ok: false, reason: "missing-signature" };
    if (Math.abs(Math.floor(now.getTime() / 1000) - Number(ts)) > REPLAY_WINDOW_SECONDS) return { ok: false, reason: "stale-timestamp" };
    const expected = "sha256=" + createHmac("sha256", secret).update(`${ts}.`).update(rawBody).digest("hex");
    return safeEqual(signature, expected) ? { ok: true } : { ok: false, reason: "bad-signature" };
  },
  parseWebhookBody(rawBody) {
    try {
      return JSON.parse(rawBody);
    } catch {
      throw new Error("Nội dung webhook không phải JSON.");
    }
  },
  parse(raw: any) {
    if (!raw || typeof raw !== "object") throw new Error("Sự kiện không hợp lệ.");
    const isApi = raw.transfer_type !== undefined || raw.amount_in !== undefined || raw.amount_out !== undefined;
    let direction: Direction, amount: bigint, idKind: IdKind, providerTxnId: string, bankAccountId: string | null = null;
    if (isApi) {
      // API v2: the id MUST be a UUID, and the direction must agree with exactly one non-zero amount.
      if (!isUuid(raw.id)) throw new Error("API v2: id giao dịch phải là UUID.");
      if (!["in", "out"].includes(raw.transfer_type)) throw new Error("API v2: transfer_type phải là in hoặc out.");
      const inn = Number(raw.amount_in ?? 0), out = Number(raw.amount_out ?? 0);
      if ((raw.transfer_type === "in") !== (inn > 0) || (raw.transfer_type === "out") !== (out > 0) || (inn > 0 && out > 0)) throw new Error("API v2: transfer_type không khớp với amount_in/amount_out.");
      direction = raw.transfer_type === "in" ? "IN" : "OUT";
      amount = positive(direction === "IN" ? raw.amount_in : raw.amount_out, "Số tiền");
      idKind = "API_UUID";
      providerTxnId = raw.id;
      if (raw.bank_account_id !== undefined && raw.bank_account_id !== null) {
        if (!isUuid(raw.bank_account_id)) throw new Error("API v2: bank_account_id phải là UUID.");
        bankAccountId = raw.bank_account_id;
      }
    } else {
      // Webhook: the id is an INTEGER. Anything else is not a SePay webhook transaction.
      if (!Number.isInteger(Number(raw.id)) || !/^\d+$/.test(String(raw.id))) throw new Error("Webhook: id giao dịch phải là số nguyên.");
      if (!["in", "out"].includes(raw.transferType)) throw new Error("Chưa rõ là tiền vào hay tiền ra.");
      direction = raw.transferType === "in" ? "IN" : "OUT";
      amount = positive(raw.transferAmount, "Số tiền");
      idKind = "WEBHOOK_NUMERIC";
      providerTxnId = String(raw.id);
    }
    const reference = String(raw.referenceCode ?? raw.reference_number ?? "").trim().slice(0, 120);
    const description = String(raw.content ?? raw.transaction_content ?? raw.description ?? "").trim().slice(0, 1000);
    const accountNumber = String(raw.accountNumber ?? raw.account_number ?? "").trim();
    if (!accountNumber) throw new Error("Thiếu số tài khoản trong sự kiện.");
    const occurredAt = vnTime(raw.transactionDate ?? raw.transaction_date);
    const bankName = String(raw.gateway ?? raw.bank_brand_name ?? "").trim() || null;
    const core = { accountNumber, direction, amount, occurredAt, reference, description };
    return { idKind, providerTxnId, dedupeKey: dedupeKeyOf(core), ...core, bankAccountId, bankName, balanceAfter: balance(raw.accumulated), suspectedTest: simulationHint(raw) };
  },
  async verifyAccount({ token, environment, last4, providerAccountRef, expectedBank, fetchImpl }) {
    const res = await get(fetchImpl, `${base(environment)}/v2/bank-accounts?per_page=100`, token);
    if (res.status === 401) return { ok: false, reason: "Mã API không hợp lệ hoặc không thuộc môi trường này (Test và Live dùng token khác nhau)." };
    if (!res.ok) return { ok: false, reason: `Nhà cung cấp trả lỗi ${res.status}.` };
    const body: any = await res.json().catch(() => null);
    if (!body || !Array.isArray(body.data)) return { ok: false, reason: "Phản hồi không đúng dạng SePay v2 (thiếu data[]). Chạy scripts/sepay-sandbox-check.ts để đối chiếu." };
    const candidates = body.data.filter((a: any) => isUuid(a?.id) && String(a?.account_number ?? "").endsWith(last4) && isActive(a?.active));
    if (!candidates.length) return { ok: false, reason: "Mã API này không thấy tài khoản đang hoạt động có 4 số cuối đã khai báo." };
    const picked = providerAccountRef ? candidates.filter((a: any) => a.id.toLowerCase() === providerAccountRef.toLowerCase()) : candidates;
    if (!picked.length) return { ok: false, reason: "Mã tài khoản (UUID) đã khai báo không khớp với tài khoản nào có 4 số cuối này." };
    if (picked.length > 1) return { ok: false, reason: "Có nhiều tài khoản cùng 4 số cuối. Khai báo mã tài khoản (UUID) của SePay để chỉ định đúng một tài khoản." };
    const a = picked[0];
    const bankName = String(a.bank_short_name ?? "").trim() || null;
    if (!sameBank(bankName, expectedBank)) return { ok: false, reason: `Tài khoản thuộc ngân hàng ${bankName}, không phải ${expectedBank} như đã khai báo.` };
    return { ok: true, providerAccountRef: a.id, accountNumber: String(a.account_number), bankName };
  },
  async fetchHistory({ token, environment, providerAccountRef, from, to, page, fetchImpl }) {
    const fmt = (d: Date) => new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 19).replace("T", " ");
    const qs = new URLSearchParams({ transaction_date_from: fmt(from), transaction_date_to: fmt(to), per_page: "100", page: String(page) });
    if (providerAccountRef) qs.set("bank_account_id", providerAccountRef);
    let res: Response;
    try {
      res = await get(fetchImpl, `${base(environment)}/v2/transactions?${qs}`, token);
    } catch (e: any) {
      throw new ProviderHttpError(`Không kết nối được tới SePay: ${String(e?.message ?? e).slice(0, 120)}`, "NETWORK");
    }
    const failure = classify(res, "đồng bộ giao dịch");
    if (failure) throw failure;
    const body: any = await res.json().catch(() => null);
    if (!Array.isArray(body?.data)) throw new ProviderHttpError("Phản hồi lịch sử không đúng dạng SePay v2 (thiếu data[]).", "CLIENT", res.status);
    return { items: body.data, hasMore: Boolean(body?.meta?.pagination?.has_more) };
  },
};

/** Offline sandbox provider: same authentication as SePay, but every fact it produces is flagged SANDBOX and never counted as real. */
export const sandbox: BankProviderAdapter = { ...sepay, id: "SANDBOX", documented: false };

export const adapters: Record<string, BankProviderAdapter> = { SEPAY: sepay, SANDBOX: sandbox };
export const adapterFor = (provider: string): BankProviderAdapter => {
  const a = adapters[provider];
  if (!a) throw new Error("Nhà cung cấp chưa được hỗ trợ.");
  return a;
};
