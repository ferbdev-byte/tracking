/**
 * Thiết lập › "Người giữ tài khoản" and "Nối tự động (SePay)" (07/11/2026, SUPER_ADMIN). Pure helpers, no fetching:
 *  - who may keep an account (an active ACCOUNTANT) and which accounts can be kept (BANK + Công ty + in use), as the server checks;
 *  - the bodies sent to POST /accounting/accounts/:id/keeper;
 *  - the one-form SePay connection: which existing endpoints to call, in which order, and what their refusals mean in plain words.
 */
import type { KeptAccount } from "./companyMoneyLogic";

export const keepable = (a: Pick<KeptAccount, "type" | "bookTreatment" | "isActive">) => a.type === "BANK" && a.bookTreatment === "COMPANY" && a.isActive;

export type Person = { id: string; name: string };
/** Active accountants, by name (the server refuses anyone else as a keeper). */
export function activeAccountants(users: { id: string; username: string; fullName?: string | null; role: string; isActive?: boolean | null }[]): Person[] {
  return users
    .filter((u) => u.role === "ACCOUNTANT" && u.isActive !== false)
    .map((u) => ({ id: u.id, name: (u.fullName || "").trim() || u.username }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export const REASON_EXAMPLE = "Kế toán nghỉ việc, đã chuyển trả tiền";
/** Changing or ending a keeper takes company money out of one person's hands: a reason of at least 5 characters (kept in the audit log). */
export const reasonProblem = (reason: string) => (reason.trim().length < 5 ? `Ghi lý do, ít nhất 5 ký tự (ví dụ: ${REASON_EXAMPLE}).` : "");
export function assignProblem(userId: string, currentKeeper: string | null | undefined, reason: string): string {
  if (!userId) return "Chọn kế toán sẽ giữ tài khoản.";
  if (userId === currentKeeper) return "Người này đang giữ tài khoản.";
  return currentKeeper ? reasonProblem(reason) : "";
}
export const keeperBody = (version: number, userId: string | null, reason?: string) => ({ userId, version, ...(reason && reason.trim() ? { reason: reason.trim() } : {}) });
export const KEEPER_STAYS = "Hồ sơ, giấy tờ, lịch sử và giao dịch cũ của tài khoản vẫn ở lại công ty; không có gì bị xóa. Người thôi giữ mất quyền xem và xác nhận giao dịch của tài khoản này ngay.";

export function keeperErrorText(code?: string | null, message?: string | null): string {
  switch (code) {
    case "STALE_VERSION": return "Tài khoản vừa được cập nhật ở nơi khác. Đã tải lại; kiểm tra rồi làm lại.";
    case "REASON_REQUIRED": return `Ghi lý do (ví dụ: ${REASON_EXAMPLE}).`;
    case "KEEPER_ROLE": return "Chỉ giao tài khoản cho kế toán đang làm việc.";
    case "KEEPER_ACCOUNT": return "Chỉ giao được tài khoản ngân hàng đang dùng và tính vào sổ công ty.";
    default: return message || "Chưa lưu được. Tải lại để kiểm tra.";
  }
}

/* ── Nối tự động (SePay) ── */
export type Conn = { id: string; accountId: string; status: string; environment: string; ingestMode: string; version: number };
/** The account's connection that still counts (a revoked one is history). */
export const connectionOf = (conns: Conn[], accountId: string) => conns.find((c) => c.accountId === accountId && c.status !== "REVOKED") ?? null;

export type ConnectState =
  | { kind: "active" | "paused"; text: string }
  | { kind: "ready"; text: string; steps: ("create" | "activate")[] }
  | { kind: "blocked"; text: string };
/**
 * What the short form can do for an account. A real (LIVE), polling connection is created then activated with the token; when
 * a step already went through (created, activation refused), only the activation is sent again — never a second connection.
 */
export function connectState(account: Pick<KeptAccount, "accountLast4">, conn: Conn | null, liveEnabled: boolean): ConnectState {
  if (conn?.status === "ACTIVE") return { kind: "active", text: "Đang nhận tự động." };
  if (conn?.status === "PAUSED") return { kind: "paused", text: "Đã tạm dừng nhận tự động. Bật lại ở “Nâng cao”." };
  if (!liveEnabled) return { kind: "blocked", text: LIVE_DISABLED_TEXT };
  if (conn) {
    if (conn.status === "PENDING_OWNER_GRANT" && conn.environment === "LIVE" && conn.ingestMode === "POLLING")
      return { kind: "ready", text: "Kết nối đã tạo, chưa kích hoạt: dán mã API để kích hoạt.", steps: ["activate"] };
    return { kind: "blocked", text: "Tài khoản đang có một kết nối khác (thử nghiệm hoặc webhook). Xử lý ở “Nâng cao”." };
  }
  if (!/^\d{4}$/.test(account.accountLast4 ?? "")) return { kind: "blocked", text: "Thiếu 4 số cuối của tài khoản: sửa tài khoản ở danh mục bên trên trước." };
  return { kind: "ready", text: "Chưa nối tự động.", steps: ["create", "activate"] };
}

export const createBody = (account: Pick<KeptAccount, "id" | "accountLast4">) => ({
  accountId: account.id, provider: "SEPAY", environment: "LIVE", providerAccountLast4: account.accountLast4, ingestMode: "POLLING", shareScope: "ALL",
});
export const activateBody = (version: number, evidence: string, apiToken: string) => ({ version, ownerConfirmed: true, ownerGrantEvidence: evidence.trim(), apiToken: apiToken.trim() });

/** The evidence sentence, prefilled and editable: who linked the account on SePay, when. */
export const defaultEvidence = (account: Pick<KeptAccount, "bankName" | "accountLast4">, holder: string | null | undefined, day: string) =>
  `${(holder ?? "").trim() || "Chủ tài khoản"} tự liên kết tài khoản ${account.bankName || "ngân hàng"} ···${account.accountLast4 ?? ""} trên SePay và tạo mã API ngày ${day}.`;

export type ConnectForm = { apiToken: string; linked: boolean; evidence: string };
export function connectProblems(f: ConnectForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.apiToken.trim()) e.apiToken = "Dán mã API tạo trên SePay.";
  if (!f.linked) e.linked = "Đánh dấu khi chính chủ tài khoản đã tự liên kết tài khoản trên SePay.";
  if (f.evidence.trim().length < 10) e.evidence = "Ghi ai liên kết, ngày nào (ít nhất 10 ký tự).";
  return e;
}

export const LIVE_DISABLED_TEXT = "Máy chủ chưa bật kết nối thật — cần thêm BANK_LIVE_ENABLED trên Render.";
export function connectErrorText(code?: string | null, message?: string | null): string {
  switch (code) {
    case "LIVE_DISABLED": return LIVE_DISABLED_TEXT;
    case "SECRETS_UNAVAILABLE": return "Máy chủ chưa có khóa để cất mã API — cần thêm BANK_SECRETS_KEY trên Render.";
    case "ACCOUNT_NOT_VERIFIED": return `SePay chưa xác nhận tài khoản này. Kiểm tra: mã API đúng của công ty SePay đã liên kết tài khoản, và tài khoản trên SePay có đúng 4 số cuối như ở danh mục. ${message ?? ""}`.trim();
    case "API_TOKEN_REQUIRED": return "Dán mã API của SePay.";
    case "STALE_VERSION": return "Kết nối vừa được cập nhật ở nơi khác. Đã tải lại; bấm Nối tự động lần nữa.";
    default: return message || "Chưa nối được. Tải lại để kiểm tra.";
  }
}
