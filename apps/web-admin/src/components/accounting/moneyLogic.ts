/** Pure helpers for "Tiền & đối soát": the money figures S1–S11 from GET /bank-integration/metrics (spec 34 §2). No fetching here. */
import { money, dateLabel } from "./types";

export type Blocker = { code: string; message: string; count?: number; firstDate?: string };
export type DayItem = { id: string; direction: "IN" | "OUT"; amount: string; classification: string; label: string; description: string | null; reference: string | null; matched: boolean; masked?: boolean };
export type Day = { date: string; lines: number; classified: number; toMatch: number; matched: number; bankBalance: string | null; company: string | null; personal: string | null; difference: string | null; balanceGap: boolean; items: DayItem[] };
export type Anomaly = { code: string; message: string; amount?: string; count?: number; since?: string };
export type Verification = "BANK_CONNECTION" | "STATEMENT_FILE" | "NONE";
export type BalanceState = "MATCH" | "MISMATCH" | "UNVERIFIED" | "INSUFFICIENT";
export type Status = "INSUFFICIENT" | "MISMATCH" | "ANOMALY" | "UNVERIFIED" | "OPEN" | "RECONCILED";
export type AccountMetrics = {
  account: { id: string; name: string; last4: string | null; holderType: string; openingDate: string | null; openingBalance: string | null; companyOpeningBalance?: string | null; lastImportAt: string | null; latestLineDate: string | null };
  anomalies?: Anomaly[]; s5Source?: "PROVIDER" | "STATEMENT" | null; lastReported?: { amount: string | null; date: string } | null;
  blockers: Blocker[]; s4: string | null; s5: string | null; s5Reason: string | null; s5At: string | null; s6: string | null; s7: string | null; s7Reason: string | null;
  certainThrough: string | null; certainAmount: string | null; balanceGaps: number; history: Day[];
  weeks?: Week[]; weeksReason?: string | null;
};
/** Đối chiếu tuần (07/11/2026): the bank's balance at the start of the week + what the books recorded = the expected balance. */
export type Week = {
  from: string; to: string; lines: number; start: string | null; recordedIn: string; recordedOut: string; expected: string | null;
  end: string | null; endReported: boolean; difference: string | null; gap: boolean; state: "MATCH" | "OPEN" | "MISMATCH" | "UNKNOWN"; reason: string | null;
  unrecorded: { count: number; in: string; out: string; items: { id: string; date: string; direction: "IN" | "OUT"; amount: string; description: string | null; masked?: boolean; machine?: boolean }[] };
  orphans: { count: number; items: { entryId: string; date: string; direction: "IN" | "OUT"; amount: string; title: string | null; party: string | null }[] };
};
export type Group = { key: string; label: string; out: string; back: string; lines: number };
export type Metrics = {
  generatedAt: string; range: { from: string; to: string }; hasCompanyAccount: boolean; funders: { id: string; name: string; last4: string | null }[];
  // Đợt 1: the two reconciliations are reported apart, and warnings never turn into accusations or debts.
  status?: Status;
  dataThrough?: { latestLineDate: string | null; lastImportAt: string | null };
  balanceCheck?: { verification?: Verification; gaps?: number; asOf?: string | null; asOfTime?: string | null; state: BalanceState; difference: string | null; reason: string | null; verifiedAt: string | null; source: "PROVIDER" | "STATEMENT" | null; lastReported: { amount: string | null; date: string } | null };
  transactionCheck?: { unclassified: number; toMatch: number; recordedNotOnStatement: number; open: number };
  anomalies?: Anomaly[];
  personal?: { lines: number; in: string; out: string; note: string };
  s1: { amount: string; lines: number; pending: { count: number; amount: string } };
  s2: { amount: string | null; lines?: number; groups: Group[]; blockers?: Blocker[] };
  s3: { amount: string | null; lines?: number; blockers?: Blocker[] };
  s4: { amount: string | null; asOf?: string | null; blockers: Blocker[]; certainThrough: string | null; certainAmount: string | null };
  s5: { amount: string | null; at: string | null; atTime?: string | null; verification?: Verification; reason: string | null; source?: "PROVIDER" | "STATEMENT" | null };
  s6: { amount: string | null; asOf?: string | null };
  s7: { amount: string | null; asOf?: string | null; verification?: Verification; reason: string | null; balanceGaps: number };
  s8: { amount: string; settledAdvances: string; note: string };
  s9: { amount: string; notBooked: string; people: { id: string; who: string; since: string; outstanding: string }[] };
  s10: { count: number; in: string; out: string; withoutAccount: number; items: { id: string; direction: string; amount: string; date: string; title: string; party: string; entryId: string }[] };
  s11: { amount: string | null };
  accounts: AccountMetrics[];
};

/** A figure is either a number or the reason it cannot be shown yet. Never both, never a guess. */
export function figure(amount: string | null, blockers: Blocker[] | undefined, fallback = "Chưa tính được"): { value: string | null; reason: string | null } {
  if (amount !== null) return { value: money(amount), reason: null };
  return { value: null, reason: blockers?.length ? blockers.map((b) => b.message).join(" ") : fallback };
}

/**
 * The check "bank = company + personal", in words and with a tone.
 * "Khớp" only when a bank-reported balance exists for the same account at the same moment (Đợt 1, A):
 * a balance computed from the imported lines is never shown as the bank's own figure.
 */
export function checkView(m: Metrics): { tone: "ok" | "bad" | "wait"; text: string; detail: string } {
  const st = m.balanceCheck?.state;
  if (st === "UNVERIFIED") return { tone: "wait", text: "Chưa xác minh số dư ngân hàng", detail: m.balanceCheck?.reason ?? m.s5.reason ?? "Chưa có số dư do ngân hàng báo cho cùng tài khoản và cùng thời điểm." };
  if (st === "INSUFFICIENT") return { tone: "wait", text: "Chưa so được", detail: m.balanceCheck?.reason ?? m.s7.reason ?? "Thiếu số liệu." };
  if (m.s7.amount === null) return { tone: "wait", text: m.s5.amount === null && m.s4.amount !== null ? "Chưa xác minh số dư ngân hàng" : "Chưa so được", detail: m.s7.reason ?? "Thiếu số liệu." };
  const basis = sourceText(m);
  const gaps = m.s7.balanceGaps ? ` Số dư từng dòng không liền mạch ở ${m.s7.balanceGaps} chỗ: sao kê có thể thiếu giao dịch hoặc thừa giao dịch.` : "";
  if (BigInt(m.s7.amount) === BigInt(0)) {
    const viaBank = basisOf(m) === "BANK_CONNECTION";
    return { tone: gaps ? "bad" : "ok", text: viaBank ? "Khớp · đã xác minh từ ngân hàng" : "Khớp theo file sao kê đã nhập", detail: `Số dư bằng tiền công ty cộng tiền riêng. ${basis}${viaBank ? "" : " Chưa xác minh trực tiếp từ ngân hàng."}${gaps}` };
  }
  return { tone: "bad", text: `Lệch ${signed(m.s7.amount)}`, detail: `Số dư khác tiền công ty cộng tiền riêng. ${basis}${gaps}` };
}

/** A = statement file uploaded by the accountant, B = bank connection verified by the provider, C = none. */
export const basisOf = (m: Metrics): Verification => m.balanceCheck?.verification ?? m.s5.verification ?? (m.s5.source === "PROVIDER" ? "BANK_CONNECTION" : m.s5.source === "STATEMENT" || m.s5.amount !== null ? "STATEMENT_FILE" : "NONE");
export const BASIS_TEXT: Record<Verification, string> = {
  BANK_CONNECTION: "Đã xác minh từ ngân hàng (kết nối ngân hàng)",
  STATEMENT_FILE: "Theo file sao kê kế toán đã nhập",
  NONE: "Chưa xác minh được số dư",
};
/** "Nguồn: … · lúc/cuối ngày …" for the bank balance. */
export function sourceText(m: Metrics): string {
  const b = basisOf(m);
  if (b === "NONE" || !m.s5.at) return `Nguồn số dư: ${BASIS_TEXT.NONE}.`;
  const when = m.s5.atTime ? `lúc ${new Date(m.s5.atTime).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" })}` : `sau giao dịch cuối cùng ngày ${dateLabel(m.s5.at)} trong file (sao kê chỉ có ngày, không có giờ)`;
  return `Nguồn số dư: ${BASIS_TEXT[b]}, ${when}.`;
}

export const signed = (v: string) => (BigInt(v) > BigInt(0) ? `+${money(v)}` : BigInt(v) < BigInt(0) ? `−${money((-BigInt(v)).toString())}` : money("0"));

/** Overall state of the reconciliation, in words. Order: data missing > bank disagrees > warnings > unverified > work left > done. */
export const STATUS_TEXT: Record<Status, { text: string; tone: "ok" | "warn" | "danger" | "mute"; help: string }> = {
  INSUFFICIENT: { text: "Chưa đủ dữ liệu", tone: "mute", help: "Thiếu số dư đầu ngày D, phần tiền công ty, hoặc còn dòng chưa phân loại." },
  MISMATCH: { text: "Số dư lệch", tone: "danger", help: "Số dư ngân hàng khác tiền công ty cộng tiền riêng. Kiểm tra sao kê có thiếu giao dịch không." },
  ANOMALY: { text: "Có cảnh báo cần kiểm tra", tone: "danger", help: "Có điểm bất thường cần kế toán xác minh. Đây là cảnh báo, không phải kết luận sai phạm." },
  UNVERIFIED: { text: "Chưa xác minh số dư ngân hàng", tone: "warn", help: "Đã tính tiền công ty, nhưng chưa có số dư do ngân hàng báo để đối chiếu độc lập." },
  OPEN: { text: "Số dư khớp · còn giao dịch cần ghép", tone: "warn", help: "Số dư đã khớp; vẫn còn dòng chưa phân loại, chưa ghép hồ sơ, hoặc hồ sơ chưa lên sao kê." },
  RECONCILED: { text: "Đã đối soát", tone: "ok", help: "Số dư khớp và mọi giao dịch đã được phân loại, ghép hồ sơ." },
};
export function statusView(m: Metrics) {
  if (!m.status) return null;
  const base = { code: m.status, ...STATUS_TEXT[m.status] };
  // "Đã đối soát" based on an uploaded file must say so: it is not a bank-verified balance.
  if ((m.status === "RECONCILED" || m.status === "OPEN") && basisOf(m) === "STATEMENT_FILE")
    return { ...base, text: m.status === "RECONCILED" ? "Đã đối soát theo file sao kê" : "Số dư khớp theo file sao kê · còn giao dịch cần ghép", help: `${base.help} Số dư lấy từ file sao kê kế toán tải lên, chưa xác minh trực tiếp từ ngân hàng.` };
  if (m.status === "RECONCILED" && basisOf(m) === "BANK_CONNECTION") return { ...base, text: "Đã đối soát · số dư đã xác minh từ ngân hàng" };
  return base;
}

/** Transaction-to-record reconciliation (separate from the balance check), as short lines. */
export function transactionRows(m: Metrics): { label: string; count: number; href: string }[] {
  const t = m.transactionCheck;
  if (!t) return [];
  return [
    { label: "Dòng sao kê chưa phân loại", count: t.unclassified, href: "/accounting/worklist" },
    { label: "Dòng đã phân loại chưa ghép hồ sơ", count: t.toMatch, href: "/accounting/worklist" },
    { label: "Hồ sơ đã ghi chưa thấy trên sao kê", count: t.recordedNotOnStatement, href: "/accounting/worklist" },
  ];
}

/** "Tính đến sao kê dd/mm/yyyy" — the moment every "as of now" figure refers to. */
export function asOfText(m: Metrics): string {
  const last = m.accounts.map((a) => a.account.latestLineDate).filter(Boolean).sort().pop();
  return last ? `tính đến sao kê ${dateLabel(last)}` : "chưa có sao kê nào";
}

/** Rows for "money paid out by group": a money-out total plus what came back (e.g. an advance refunded). */
export function groupRows(m: Metrics): { label: string; out: string; back: string | null; lines: number }[] {
  return m.s2.groups.map((g) => ({ label: g.label, out: money(g.out), back: BigInt(g.back) > BigInt(0) ? money(g.back) : null, lines: g.lines }));
}

/** One day of the reconciliation history, as short chips. */
export function dayView(d: Day) {
  const classifiedDone = d.classified === d.lines;
  const matchedDone = d.matched === d.toMatch;
  return {
    date: dateLabel(d.date),
    classified: { text: `${d.classified}/${d.lines}`, tone: classifiedDone ? "ok" : "warn" } as const,
    matched: { text: d.toMatch ? `${d.matched}/${d.toMatch}` : "—", tone: matchedDone ? "ok" : "warn" } as const,
    bank: d.bankBalance === null ? "—" : money(d.bankBalance),
    company: d.company === null ? "chưa tính" : money(d.company),
    difference: d.difference === null ? { text: d.company === null ? "chưa so" : "—", tone: "mute" as const } : BigInt(d.difference) === BigInt(0) ? { text: "0", tone: "ok" as const } : { text: signed(d.difference), tone: "danger" as const },
    gap: d.balanceGap,
  };
}

/** Period choices for the period figures (S1, S2, S3, S8). "As of now" figures ignore the period. */
export function rangeFrom(choice: "D" | "MONTH" | "LAST30", today: string, opening: string | null): string | null {
  if (choice === "MONTH") return `${today.slice(0, 7)}-01`;
  if (choice === "LAST30") return new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86400000).toISOString().slice(0, 10);
  return opening;
}
