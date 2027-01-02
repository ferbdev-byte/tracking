/**
 * Dòng tiền (B242, owner 25/12/2026): what the page says, from GET /accounting/flow. Pure rules, no React, so they are tested
 * without a browser. Every figure comes from the server; this file only words it and says what one label press sends.
 */
import { money, dateLabel } from "./types";
import { signedAmount, clock } from "./bankFeedLogic";

export type FlowTag = "SALARY" | "OPERATIONS" | "PAYMENT" | "OTHER";
export const FLOW_TAGS: FlowTag[] = ["SALARY", "OPERATIONS", "PAYMENT", "OTHER"];
export const TAG_LABELS: Record<FlowTag, string> = { SALARY: "Lương", OPERATIONS: "Vận hành", PAYMENT: "Chi trả", OTHER: "Khác" };

type Pair = { in: string; out: string };
type Period = Pair & { from: string; to: string };
export type FlowLine = {
  id: string; source: "BANK" | "CASH"; account: string; date: string; time: string | null; direction: "IN" | "OUT"; amount: string; text: string;
  note: "FUNDING" | "INTERNAL" | null; counted: boolean; tag: FlowTag | null; taggedBy: string | null; taggedAt: string | null; canTag: boolean; alerts: ("BIG" | "NEW")[];
};
export type AlertItem = { id: string; date: string; time?: string | null; amount: string; text: string; account: string | null };
export type Flow = {
  generatedAt: string; today: string; day: string; accounts: number;
  range?: FlowRange | null; // B257; an answer kept from before it has none (= one day)
  periods: { today: Period; week: Period; month: Period };
  days: (Pair & { date: string })[];
  tags: { month: Record<FlowTag | "UNTAGGED", string>; untagged: number };
  lines: FlowLine[];
  balance: {
    bankVisible: boolean;
    bank: { accountId: string; name: string; amount: string | null; date: string | null; time: string | null; personalHolder: boolean }[];
    cash: { amount: string; since: string | null; problem: string | null } | null;
  };
  alerts: null | { limit: string; big: { total: number; items: AlertItem[] }; fresh: { total: number; items: AlertItem[] } };
};

const ZERO = BigInt(0);
const short = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** In minus out, with its sign: "+1.000 đ", "−1.000 đ", "0 đ". */
export function net(p: Pair) {
  const n = BigInt(p.in) - BigInt(p.out);
  return n === ZERO ? money("0") : `${n > ZERO ? "+" : "−"}${money((n < ZERO ? -n : n).toString())}`;
}

export function periodTiles(f: Flow) {
  const { today, week, month } = f.periods;
  return [
    { key: "today", label: "Hôm nay", range: dateLabel(today.from), p: today },
    { key: "week", label: "Tuần này", range: `${short(week.from)} – ${short(week.to)}`, p: week },
    { key: "month", label: "Tháng này", range: `${short(month.from)} – ${short(month.to)}`, p: month },
  ].map(({ key, label, range, p }) => ({ key, label, range, inText: money(p.in), outText: money(p.out), netText: net(p) }));
}

/** The 30-day bars (height in % of the biggest day) and the sentence a screen reader gets instead of the picture. */
export function chart(days: Flow["days"]) {
  let max = ZERO, totalIn = ZERO, totalOut = ZERO;
  let peak: { date: string; out: string } | null = null;
  for (const d of days) {
    const a = BigInt(d.in), b = BigInt(d.out);
    if (a > max) max = a;
    if (b > max) max = b;
    totalIn += a;
    totalOut += b;
    if (b > ZERO && (!peak || b > BigInt(peak.out))) peak = { date: d.date, out: d.out };
  }
  // a day with money keeps a visible stub (2%) beside a much bigger day
  const pct = (v: string) => (max === ZERO || BigInt(v) === ZERO ? 0 : Math.max(2, Number((BigInt(v) * BigInt(1000)) / max) / 10));
  const bars = days.map((d) => ({ date: d.date, in: pct(d.in), out: pct(d.out), title: `${dateLabel(d.date)}: vào ${money(d.in)}, ra ${money(d.out)}` }));
  const span = days.length ? `${dateLabel(days[0].date)} đến ${dateLabel(days[days.length - 1].date)}` : "";
  const summary = `Biểu đồ 30 ngày, từ ${span}. Tiền vào ${money(totalIn.toString())}, tiền ra ${money(totalOut.toString())}.`
    + (peak ? ` Ngày ra nhiều nhất là ${dateLabel(peak.date)}: ${money(peak.out)}.` : " Chưa có khoản ra nào.");
  return { bars, summary, empty: max === ZERO, first: days[0]?.date ?? null, last: days[days.length - 1]?.date ?? null };
}

export const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export function dayTitle(day: string, today: string) {
  if (day === today) return `Hôm nay, ${dateLabel(day)}`;
  if (day === shiftDay(today, -1)) return `Hôm qua, ${dateLabel(day)}`;
  return `Ngày ${dateLabel(day)}`;
}
/** Money in and out of the lines of one day, counted the server's way (money between the company's own accounts is not). */
export function dayTotals(lines: FlowLine[]) {
  let a = ZERO, b = ZERO;
  for (const l of lines) if (l.counted) { if (l.direction === "IN") a += BigInt(l.amount); else b += BigInt(l.amount); }
  return { in: money(a.toString()), out: money(b.toString()), count: lines.length };
}

/** B257: the list shows one day, or every line of this week (from Monday) or this month at once. */
export type FlowRange = "week" | "month";
/** The page's one read: nothing for today (the address B255 warms and keeps), one day, or this week / this month. */
export const flowQuery = (range: FlowRange | null, day: string | null) => (range ? `?range=${range}` : day ? `?day=${day}` : "");
export const RANGES: { key: FlowRange | null; label: string }[] = [{ key: null, label: "Hôm nay" }, { key: "week", label: "Tuần này" }, { key: "month", label: "Tháng này" }];
export function listTitle(f: Flow) {
  const p = f.range ? f.periods[f.range] : null;
  return p ? `${f.range === "week" ? "Tuần này" : "Tháng này"}, ${short(p.from)} – ${short(p.to)}` : dayTitle(f.day, f.today);
}
export type SourceFilter = "ALL" | "BANK" | "CASH";
export type TagFilter = "ALL" | FlowTag | "NONE";
export const SOURCE_FILTERS: { key: SourceFilter; label: string }[] = [{ key: "ALL", label: "Cả hai" }, { key: "BANK", label: "Ngân hàng" }, { key: "CASH", label: "Tiền mặt" }];
export const TAG_FILTERS: { key: TagFilter; label: string }[] = [
  { key: "ALL", label: "Mọi nhãn" }, ...FLOW_TAGS.map((t) => ({ key: t, label: TAG_LABELS[t] })), { key: "NONE", label: "Chưa gắn nhãn" },
];
/** The lines both filters keep. "Chưa gắn nhãn" = money out a person can still label (money in and transfers take no label). */
export const filterLines = (lines: FlowLine[], source: SourceFilter, tag: TagFilter) =>
  lines.filter((l) => (source === "ALL" || l.source === source) && (tag === "ALL" || (tag === "NONE" ? l.canTag && !l.tag : l.tag === tag)));
/** A week or a month: one group per day in the server's order (newest day first), each with that day's totals. */
export function byDay(lines: FlowLine[], today: string) {
  const days = new Map<string, FlowLine[]>();
  for (const l of lines) days.set(l.date, [...(days.get(l.date) ?? []), l]);
  return [...days].map(([date, ls]) => ({ date, title: dayTitle(date, today), lines: ls, totals: dayTotals(ls) }));
}
/** Nothing to count yet: no company bank account this person sees and an empty cash book. One card replaces a page of zeros. */
export const notSetUp = (f: Flow) => f.accounts === 0 && f.balance.cash === null;

export type ChipView = { tone: "ok" | "warn" | "danger" | "info" | "mute"; text: string };
export function lineView(l: FlowLine) {
  const chips: ChipView[] = [];
  if (l.note === "INTERNAL") chips.push({ tone: "mute", text: "Chuyển giữa tài khoản công ty, không tính" });
  if (l.note === "FUNDING") chips.push({ tone: "info", text: "Tiền nạp" });
  if (l.alerts.includes("BIG")) chips.push({ tone: "danger", text: "Chi lớn chưa duyệt" });
  if (l.alerts.includes("NEW")) chips.push({ tone: "warn", text: "Người nhận lần đầu" });
  return {
    when: [l.time, l.account].filter(Boolean).join(" · "),
    text: l.text || (l.source === "BANK" ? "Ngân hàng không ghi nội dung" : "Không có nội dung"),
    amount: signedAmount(l.direction, l.amount),
    chips,
    tagged: l.tag && l.taggedBy ? `${l.taggedBy} gắn${l.taggedAt ? ` lúc ${clock(l.taggedAt)}` : ""}` : null,
  };
}

/** One press on a label: the id is new for every press (a retry of the same label writes nothing new on the server). */
export const tagBody = (l: FlowLine, tag: FlowTag | null, id: string) => ({ id, source: l.source, lineId: l.id, tag });
/** Pressing the label a line already has takes the label off. */
export const nextTag = (l: FlowLine, pressed: FlowTag): FlowTag | null => (l.tag === pressed ? null : pressed);
export function tagSavedText(l: FlowLine, tag: FlowTag | null) {
  const what = `khoản ${signedAmount(l.direction, l.amount)}${l.time ? ` lúc ${l.time}` : ""}`;
  return tag ? `Đã gắn nhãn ${TAG_LABELS[tag]} cho ${what}.` : `Đã bỏ nhãn của ${what}.`;
}
export function tagErrorText(code: string | undefined, message: string | undefined) {
  if (code === "KEEPER_ONLY") return "Bạn không giữ tài khoản này nên không gắn nhãn được. Nhờ người giữ tài khoản hoặc chủ công ty gắn.";
  if (code === "TAG_INTERNAL" || code === "TAG_OUT_ONLY") return message || "Khoản này không gắn nhãn.";
  return message || "Chưa lưu được nhãn. Tải lại rồi thử lại.";
}

export function tagRows(f: Flow) {
  return [...FLOW_TAGS.map((t) => ({ key: t as string, label: TAG_LABELS[t], amount: f.tags.month[t] })), { key: "UNTAGGED", label: "Chưa gắn nhãn", amount: f.tags.month.UNTAGGED }]
    .map((r) => ({ ...r, text: money(r.amount) }));
}

export function balanceRows(f: Flow) {
  const rows = f.balance.bank.map((b) => ({
    key: b.accountId,
    label: b.name,
    value: b.amount === null ? null : money(b.amount),
    note: b.amount === null
      ? "Ngân hàng chưa gửi số dư cho tài khoản này."
      : `Số dư ngân hàng báo ngày ${dateLabel(b.date)}${b.time ? ` lúc ${b.time}` : ""}.${b.personalHolder ? " Tài khoản đứng tên cá nhân nên có thể gồm cả tiền riêng của chủ tài khoản." : ""}`,
  }));
  const cash = f.balance.cash;
  rows.push({
    key: "cash",
    label: "Tiền mặt",
    value: cash ? money(cash.amount) : null,
    note: !cash ? "Chưa có khoản tiền mặt nào trong sổ."
      : cash.problem ? cash.problem
      : `Theo sổ tiền mặt${cash.since ? `, tính từ ngày ${dateLabel(cash.since)}` : ""}.${BigInt(cash.amount) < ZERO ? " Số âm: có thể còn khoản thu tiền mặt chưa ghi." : ""}`,
  });
  return rows;
}
