/** Pure helpers for "Tiền & đối soát": the money figures S1–S11 from GET /bank-integration/metrics (spec 34 §2). No fetching here. */
import { money, dateLabel } from "./types";

export type Blocker = { code: string; message: string; count?: number; firstDate?: string };
export type DayItem = { id: string; direction: "IN" | "OUT"; amount: string; classification: string; label: string; description: string | null; reference: string | null; matched: boolean };
export type Day = { date: string; lines: number; classified: number; toMatch: number; matched: number; bankBalance: string | null; company: string | null; personal: string | null; difference: string | null; balanceGap: boolean; items: DayItem[] };
export type AccountMetrics = {
  account: { id: string; name: string; last4: string | null; holderType: string; openingDate: string | null; openingBalance: string | null; lastImportAt: string | null; latestLineDate: string | null };
  blockers: Blocker[]; s4: string | null; s5: string | null; s5Reason: string | null; s5At: string | null; s6: string | null; s7: string | null; s7Reason: string | null;
  certainThrough: string | null; certainAmount: string | null; balanceGaps: number; history: Day[];
};
export type Group = { key: string; label: string; out: string; back: string; lines: number };
export type Metrics = {
  generatedAt: string; range: { from: string; to: string }; hasCompanyAccount: boolean; funders: { id: string; name: string; last4: string | null }[];
  s1: { amount: string; lines: number; pending: { count: number; amount: string } };
  s2: { amount: string | null; lines?: number; groups: Group[]; blockers?: Blocker[] };
  s3: { amount: string | null; lines?: number; blockers?: Blocker[] };
  s4: { amount: string | null; blockers: Blocker[]; certainThrough: string | null; certainAmount: string | null };
  s5: { amount: string | null; at: string | null; reason: string | null };
  s6: { amount: string | null };
  s7: { amount: string | null; reason: string | null; balanceGaps: number };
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

/** The check "bank = company + personal", in words and with a tone. */
export function checkView(m: Metrics): { tone: "ok" | "bad" | "wait"; text: string; detail: string } {
  if (m.s7.amount === null) return { tone: "wait", text: "Chưa so được", detail: m.s7.reason ?? "Thiếu số liệu." };
  if (BigInt(m.s7.amount) === BigInt(0)) return { tone: "ok", text: "Khớp · chênh lệch 0", detail: "Số dư ngân hàng bằng tiền công ty cộng tiền riêng." };
  const gaps = m.s7.balanceGaps ? ` Có ${m.s7.balanceGaps} chỗ số dư không liền mạch: có thể thiếu giao dịch trên sao kê.` : "";
  return { tone: "bad", text: `Lệch ${signed(m.s7.amount)}`, detail: `Số dư ngân hàng khác tiền công ty cộng tiền riêng.${gaps}` };
}

export const signed = (v: string) => (BigInt(v) > BigInt(0) ? `+${money(v)}` : BigInt(v) < BigInt(0) ? `−${money((-BigInt(v)).toString())}` : money("0"));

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
