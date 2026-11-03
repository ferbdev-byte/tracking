/** Pure helpers for the co-founder dashboard. Every number is shown exactly as the server computed it; nothing is derived or guessed here. */
import { Connection, syncSummary } from "./cashflowLogic";

export type SyncEntry = {
  id: string; accountName: string; provider: string; environment: "LIVE" | "SANDBOX"; status: string; state: string; verified: boolean;
  sync: Connection["health"]["sync"]; alerts: { code: string; level: "WARN" | "ERROR" }[];
};
export type BookBalance = { accountId: string; name: string; openingBalance: string | null; openingDate: string | null; complete: boolean; bookBalance: string | null; blockers: { code: string; count?: number; message: string }[]; label: string };
export type Pipeline = { verified: number; typed: number; unclassified: number; classified: number; funding: number; internalTransfer: number; reconciled: number; booked: number; total: number };
export type Discrepancy = { code: string; count: number; amount?: string; message: string };

/** Adapt a sync entry to the shape syncSummary understands, so the co-founder screen and the cash-flow screen always say the same thing. */
export function syncRow(c: SyncEntry, now = Date.now()) {
  const asConn: Connection = {
    id: c.id, accountName: c.accountName, provider: c.provider, environment: c.environment, status: c.status, shareScope: "ALL",
    lastEventAt: null, lastSyncAt: c.sync?.lastSuccessAt ?? null, ingestMode: c.sync?.mode,
    health: { state: c.state, live: false, sandbox: c.environment === "SANDBOX", verified: c.verified, alerts: c.alerts.map((a) => ({ ...a, message: "" })), sync: c.sync },
  };
  const s = syncSummary(asConn, now);
  return { id: c.id, accountName: c.accountName, environment: c.environment, kind: c.environment === "SANDBOX" ? "Thử nghiệm" : "Thật", ...s };
}

/** "Last updated" across all connections: the OLDEST successful pass, because one stale connection makes the whole picture stale. */
export function overallFreshness(list: SyncEntry[]): { text: string; at: string | null } {
  const active = list.filter((c) => c.status === "ACTIVE");
  if (!active.length) return { text: "Chưa có kết nối ngân hàng nào đang chạy: số liệu chỉ từ sao kê bạn nhập.", at: null };
  const times = active.map((c) => c.sync?.lastSuccessAt).filter(Boolean) as string[];
  if (times.length < active.length) return { text: "Có kết nối chưa đồng bộ lần nào.", at: null };
  const oldest = times.reduce((a, b) => (new Date(a) < new Date(b) ? a : b));
  return { text: "Lần cập nhật thành công gần nhất của kết nối cũ nhất", at: oldest };
}

/** The stages of a bank line are DIFFERENT facts and are never merged into one "done". */
export function pipelineStages(p: Pipeline) {
  return [
    { key: "verified", label: "Đã xác minh với nhà cung cấp", count: p.verified, hint: "Nhà cung cấp xác nhận giao dịch có thật." },
    { key: "typed", label: "Nhập từ sao kê", count: p.typed, hint: "Do kế toán nhập từ sao kê, chưa có xác minh tự động." },
    { key: "unclassified", label: "Chưa phân loại", count: p.unclassified, hint: "Chưa biết là gì." },
    { key: "classified", label: "Đã phân loại, chưa ghi sổ", count: p.classified, hint: "Đã có loại thu/chi nhưng chưa có hồ sơ." },
    { key: "funding", label: "Tiền cấp / chuyển nội bộ", count: p.funding + p.internalTransfer, hint: "Không phải thu/chi nên không cần hồ sơ." },
    { key: "reconciled", label: "Đã đối soát với hồ sơ", count: p.reconciled, hint: "Đã gắn với một hồ sơ nội bộ." },
    { key: "booked", label: "Đã ghi sổ", count: p.booked, hint: "Hồ sơ đã ghi nhận và chưa bị đảo." },
  ];
}

export const discrepancyTone = (code: string): "error" | "warn" =>
  ["OUT_UNCLASSIFIED_OLD", "RECORD_NOT_ON_BANK", "PROVIDER_CONFLICT", "BALANCE_GAP", "UNVERIFIED_LINES"].includes(code) ? "error" : "warn";

/** What to show for a book balance. A number only when the data is complete; otherwise the reasons. Never called the bank balance. */
export function bookBalanceView(b: BookBalance): { value: string | null; note: string } {
  if (b.complete && b.bookBalance !== null) return { value: b.bookBalance, note: "Tính từ hồ sơ trong Tracking, không phải số dư thực tế tại ngân hàng." };
  return { value: null, note: b.blockers.length ? `Chưa tính: ${b.blockers.map((x) => x.message).join(" ")}` : "Chưa tính." };
}

/** Difference between our book and what the bank reported is only worth showing when both exist; it is a prompt to look, not an error. */
export function bookVsBank(book: BookBalance, bank: { bankBalance: string | null } | undefined): { shown: boolean; diff?: string } {
  const view = bookBalanceView(book);
  if (view.value === null || !bank || bank.bankBalance === null) return { shown: false };
  return { shown: true, diff: (BigInt(bank.bankBalance) - BigInt(view.value)).toString() };
}

export const RANGES = {
  ALL: { label: "Từ trước đến nay", from: () => "2020-01-01" },
  MONTH: { label: "Tháng này", from: (today: string) => `${today.slice(0, 7)}-01` },
  LAST30: { label: "30 ngày gần nhất", from: (today: string) => new Date(new Date(today).getTime() - 29 * 86400000).toISOString().slice(0, 10) },
} as const;
