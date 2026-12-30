/** Pure rules for "Việc của tôi" (spec 34 §3–§5): which row leads where, and the end-of-day / end-of-month checks. No fetching. */
import { money, dateLabel } from "./types";
import type { Metrics } from "./moneyLogic";
import { NO_BANK_ACCOUNT } from "./paymentAccount";
import { payVerb } from "./recordPlan";

export type TaskItem = { id: string; kind?: string; title: string; party?: string; amount?: string; remaining?: string; advanceBalance?: string; dueDate?: string | null; overdue?: boolean; date?: string | null; direction?: string; lastDate?: string | null; strength?: string; action: { label: string; target: { type: string; id: string; periodId?: string | null } } };
export type TaskGroup = { id: string; title: string; hint: string; owner?: string; total: number; items: TaskItem[] };
export type Tasks = { generatedAt: string; role?: string; groups: TaskGroup[]; total: number };

/** Where the main button of a row goes. "entry" = open that record here; "filter" = the record list with that filter; "href" = another
 * page; "salaryAdvance" = Ứng tiền › Ứng lương on this page (an /accounting?muc=… href would change the address but not the screen). */
export type Go = { kind: "href"; href: string } | { kind: "entry"; id: string } | { kind: "filter"; filter: string } | { kind: "salaryAdvance" };
const FILTER: Record<string, string> = { REVIEW: "REVIEW", PAYMENT: "PAYMENT", SETTLEMENT: "SETTLEMENT", DEBT_DUE: "DUE_SOON", RETURNED: "DRAFT", DRAFT: "DRAFT" };
export const OWNER_ONLY = ["PAYROLL_ADJUSTMENT_REVIEW"];

export function goFor(g: TaskGroup): Go {
  switch (g.id) {
    case "IMPORT_STATEMENT": return { kind: "href", href: "/accounting/bank#nhap-sao-ke" };
    // B116 GĐ1: large ACB money out with no approval; the owner approves each line on the statement page (Hôm nay never writes)
    case "BIG_SPEND": return { kind: "href", href: "/accounting/bank#chi-lon" };
    case "FUNDING_CONFIRM": return { kind: "href", href: "/accounting/cashflow#tien-cap" };
    case "BANK_UNCLASSIFIED":
    case "BANK_TO_BOOK": return { kind: "href", href: "/accounting/worklist" };
    // bước 5 (DAC-TA-WEB-CAP-CAO.md): papers in the document store, contracts on their own page
    case "PAPER_EXPIRING": return { kind: "href", href: "/accounting/data?expiring=1" };
    case "CONTRACT_ENDING": return { kind: "href", href: "/accounting/contracts" };
    // B259: employees' requests on the app; Ứng tiền opens on Ứng lương, where each is approved or refused with a reason
    case "SALARY_ADVANCE_REQUEST": return { kind: "salaryAdvance" };
    case "PAYROLL_ADJUSTMENT_REVIEW":
    case "PAYROLL_ADJUSTMENT_WAITING": {
      const p = g.items[0]?.action.target.periodId;
      return { kind: "href", href: p ? `/payroll/${encodeURIComponent(p)}` : "/payroll" };
    }
  }
  if (g.total === 1 && g.items[0]?.action.target.type === "ENTRY") return { kind: "entry", id: g.items[0].action.target.id };
  if (FILTER[g.id]) return { kind: "filter", filter: FILTER[g.id] };
  const first = g.items[0]?.action.target;
  return first?.type === "ENTRY" ? { kind: "entry", id: first.id } : { kind: "href", href: "/accounting/worklist" };
}

/** Button text on a row: what you will DO there, in plain words. */
export const ACTION: Record<string, string> = {
  IMPORT_STATEMENT: "Nhập sao kê", FUNDING_CONFIRM: "Xác nhận", BANK_UNCLASSIFIED: "Phân loại", BANK_TO_BOOK: "Ghi sổ",
  BANK_NOT_ON_STATEMENT: "Xem", MISSING_DOCUMENT: "Bổ sung", PAPER_EXPIRING: "Xem giấy tờ", CONTRACT_ENDING: "Xem hợp đồng", PAYMENT: "Ghi đã trả", SETTLEMENT: "Quyết toán", DEBT_DUE: "Xem nợ",
  BIG_SPEND: "Xem sao kê", SALARY_ADVANCE_REQUEST: "Duyệt", RETURNED: "Sửa", DRAFT: "Tiếp tục", REVIEW: "Xem và duyệt", ENTRY_ADJUSTMENT: "Xem", PAYROLL_ADJUSTMENT_REVIEW: "Xem và duyệt", PAYROLL_ADJUSTMENT_WAITING: "Xem",
};
/** The row's button: "Chờ ghi nhận thu/chi" says the verb of its records (an expense is "Ghi đã chi", not "Ghi đã trả"). */
export function actionFor(g: TaskGroup): string {
  if (g.id !== "PAYMENT") return ACTION[g.id] ?? "Xem";
  const verbs = new Set(g.items.map((i) => (i.kind === "ADVANCE" ? "đưa tiền" : i.kind ? payVerb(i.kind) : "")));
  return verbs.size === 1 && !verbs.has("") ? `Ghi đã ${[...verbs][0]}` : "Ghi thu chi";
}
/** Rows that are only for information (nothing to do now). */
export const INFO_ONLY = ["PAYROLL_ADJUSTMENT_WAITING", "SPEND_ASKED"];

/** One short line under a row's title, from the first item(s), never invented. */
export function detailFor(g: TaskGroup): string {
  const i = g.items[0];
  if (!i) return g.hint;
  const more = g.total > 1 ? ` · và ${g.total - 1} khoản khác` : "";
  const amt = (x: TaskItem) => (x.amount ? `${x.direction === "IN" ? "+" : x.direction === "OUT" ? "−" : ""}${money(x.amount)}` : "");
  switch (g.id) {
    case "IMPORT_STATEMENT": return `${g.items.map((x) => `${x.title}${x.party && !x.title.includes(x.party.replace("…", "")) ? ` ${x.party}` : ""}`).join(", ")} · chưa nhập hôm nay${i.lastDate ? ` · dữ liệu mới nhất ${dateLabel(i.lastDate)}` : " · chưa có dòng nào"}`;
    case "FUNDING_CONFIRM": return `${g.total} khoản · ${money(i.amount ?? "0")} ngày ${dateLabel(i.date ?? null)}${i.strength === "STRONG" ? " · bằng chứng chắc chắn" : ""}`;
    case "BANK_UNCLASSIFIED":
    case "BIG_SPEND":
    case "BANK_TO_BOOK": return `${g.total} dòng · ${g.items.slice(0, 3).map(amt).join(" · ")}${g.total > 3 ? " …" : ""}`;
    case "DEBT_DUE": return `${i.party || i.title} · còn ${money(i.remaining ?? i.amount ?? "0")} · ${i.overdue ? "quá hạn" : "hạn"} ${dateLabel(i.dueDate ?? null)}${more}`;
    case "SETTLEMENT": return `${i.party || i.title} · còn treo ${money(i.advanceBalance ?? "0")}${more}`;
    case "PAYMENT": return `${i.title}${i.party ? ` · ${i.party}` : ""} · còn ${money(i.remaining ?? i.amount ?? "0")}${more}`;
    default: return `${i.title}${i.party ? ` · ${i.party}` : ""}${i.amount ? ` · ${money(i.amount)}` : ""}${more}`;
  }
}

export type Check = { ok: boolean | null; text: string; href?: string };
const has = (t: Tasks, id: string) => t.groups.find((g) => g.id === id);

/**
 * End-of-day checks, computed by the system (nobody ticks them). ok=null means "cannot tell yet".
 * owner=false (the accountant): statements and the bank balance are the SUPER_ADMIN's (06/11/2026), so only the books' checks.
 */
export function dayChecks(t: Tasks, m: Metrics | null, owner = true): Check[] {
  const imp = has(t, "IMPORT_STATEMENT"), un = has(t, "BANK_UNCLASSIFIED"), book = has(t, "BANK_TO_BOOK"), doc = has(t, "MISSING_DOCUMENT");
  const diff = m?.s7.amount ?? null;
  const documents: Check = { ok: !doc, text: doc ? `${doc.total} khoản chi chưa có chứng từ quá 7 ngày` : "Khoản thiếu chứng từ đều còn trong hạn hoặc đã bổ sung" };
  if (!owner) return [documents];
  return [
    { ok: m?.hasCompanyAccount === false ? null : !imp, text: imp ? "Chưa nhập sao kê hôm nay" : m?.hasCompanyAccount === false ? NO_BANK_ACCOUNT : "Sao kê đã nhập hôm nay", href: imp ? "/accounting/bank#nhap-sao-ke" : undefined },
    { ok: !un, text: un ? `Còn ${un.total} dòng sao kê chưa phân loại` : "Mọi dòng sao kê đã phân loại", href: un ? "/accounting/worklist" : undefined },
    { ok: !book, text: book ? `Còn ${book.total} dòng đã phân loại chưa ghi sổ` : "Mọi dòng thu chi đã ghi sổ hoặc ghép", href: book ? "/accounting/worklist" : undefined },
    m?.balanceCheck?.state === "UNVERIFIED"
      ? { ok: null, text: "Chưa xác minh số dư ngân hàng: sao kê chưa có số dư do ngân hàng báo", href: "/accounting/cashflow" }
      : diff === null
      ? { ok: null, text: `Chênh lệch: ${m?.s7.reason ?? "chưa so được"}`, href: "/accounting/cashflow" }
      : BigInt(diff) === BigInt(0)
        ? { ok: true, text: `Chênh lệch = 0 (ngân hàng ${money(m!.s5.amount ?? "0")})` }
        : { ok: false, text: `Chênh lệch ${money(diff)}: kiểm tra sao kê có thiếu giao dịch không`, href: "/accounting/cashflow" },
    documents,
    ...(m?.anomalies?.length ? [{ ok: false, text: `${m.anomalies.length} cảnh báo cần kiểm tra: ${m.anomalies[0].message}`, href: "/accounting/cashflow" }] : []),
  ];
}

/** End-of-month checks, shown from the 25th. No "close the month" button: locking a period is still the owner's decision. */
export function monthChecks(t: Tasks, m: Metrics | null, owner = true): Check[] {
  const debt = has(t, "DEBT_DUE");
  if (!owner) {
    // the accountant: open advances from the "Tạm ứng cần giải trình" task (the books), never the bank figures
    const open = has(t, "SETTLEMENT");
    return [
      { ok: !open, text: open ? `${open.total} khoản tạm ứng còn treo: cần giải trình` : "Không còn tạm ứng treo" },
      { ok: !debt, text: debt ? `${debt.total} khoản công nợ đến hạn cần xem` : "Công nợ đến hạn đã xem" },
    ];
  }
  const day = dayChecks(t, m);
  const advances = m ? BigInt(m.s9.amount) : null;
  return [
    { ok: day[1].ok && day[2].ok, text: "Mọi dòng sao kê trong tháng đã phân loại và ghi sổ", href: day[1].ok && day[2].ok ? undefined : "/accounting/worklist" },
    { ok: day[3].ok, text: "Chênh lệch bằng 0 vào ngày cuối tháng", href: day[3].href },
    { ok: advances === null ? null : advances === BigInt(0), text: advances === null || advances === BigInt(0) ? "Không còn tạm ứng treo" : `Tạm ứng còn treo ${money(advances.toString())}: cần giải trình` },
    { ok: !debt, text: debt ? `${debt.total} khoản công nợ đến hạn cần xem` : "Công nợ đến hạn đã xem" },
  ];
}

/**
 * "Hôm nay" (07/11/2026): the 3–5 big cards at the top, each a count that leads to the work. Every number comes from a read the
 * page already makes or an existing endpoint (tasks, GET /bank/feed, GET /documents/missing, GET /payroll-sources); a source that
 * did not answer (null) shows no card rather than a wrong zero. The colour is the tab the card opens.
 */
export type CardGo = Go | { kind: "module"; module: "payroll" };
export type TodayCard = { key: "feed" | "papers" | "advances" | "debts" | "payroll"; title: string; count: number; more: boolean; note: string; tab: "feed" | "papers" | "owed"; go: CardGo };
export type TodayExtras = {
  feed: { accounts: unknown[]; counts: { waiting: number; machine: number } } | null;
  missing: unknown[] | null;
  payroll: { entryId: string | null }[] | null;
  month: string;
};
/** GET /documents/missing answers at most this many records. */
export const MISSING_LIMIT = 50;
/** One record that still has no document, as GET /documents/missing lists it (newest first). */
export type MissingRow = { id: string; kind: string; title: string; party: string | null; amount: string; date: string; status: string };
/** The heading of that list on "Giấy tờ". A full answer is the newest 50, never called the whole list. */
export const missingHeading = (n: number) => (n >= MISSING_LIMIT ? `${MISSING_LIMIT} khoản chi gần nhất còn thiếu chứng từ` : `${n} khoản chi còn thiếu chứng từ`);
export function todayCards(t: Tasks, x: TodayExtras): TodayCard[] {
  const cards: TodayCard[] = [];
  if (x.feed && x.feed.accounts.length > 0) {
    const { waiting, machine } = x.feed.counts;
    cards.push({ key: "feed", title: "Biến động chờ xác nhận", count: waiting + machine, more: false, tab: "feed", go: { kind: "href", href: "/accounting/feed" },
      note: waiting + machine ? `${waiting} cần chọn loại · ${machine} máy đã nhận` : "Không có giao dịch nào đang chờ" });
  }
  if (x.missing) {
    const n = x.missing.length;
    cards.push({ key: "papers", title: "Khoản thiếu hóa đơn", count: n, more: n >= MISSING_LIMIT, tab: "papers", go: { kind: "href", href: "/accounting/data" },
      note: n ? "Khoản chi chưa có hóa đơn hay chứng từ. Gắn ở Giấy tờ." : "Khoản chi nào cũng đã có chứng từ" });
  }
  const settle = has(t, "SETTLEMENT"), due = has(t, "DEBT_DUE");
  cards.push({ key: "advances", title: "Ứng chưa quyết toán", count: settle?.total ?? 0, more: false, tab: "owed", go: { kind: "filter", filter: "SETTLEMENT" },
    note: settle ? detailFor(settle) : "Không còn khoản ứng tiền công việc nào treo" });
  cards.push({ key: "debts", title: "Công nợ đến hạn", count: due?.total ?? 0, more: false, tab: "owed", go: { kind: "filter", filter: "DUE_SOON" },
    note: due ? detailFor(due) : "Không có khoản nào đến hạn trong 7 ngày tới" });
  if (x.payroll) {
    const n = x.payroll.filter((s) => !s.entryId).length;
    const m = x.month.split("-").reverse().join("/");
    cards.push({ key: "payroll", title: "Lương chờ ghi chi", count: n, more: false, tab: "owed", go: { kind: "module", module: "payroll" },
      note: n ? `Phiếu lương tháng ${m} đã phát hành, chưa lập hồ sơ trả lương` : `Phiếu lương tháng ${m} đã có hồ sơ trả lương (hoặc chưa phát hành)` });
  }
  return cards;
}

/** The six "Tôi muốn…" buttons (spec 34 §5.1). */
export const WANTS = [
  { key: "expense", title: "Ghi khoản chi", desc: "Chi phí vận hành, có chứng từ" },
  { key: "income", title: "Ghi khoản thu", desc: "Khách trả tiền, khách trả nợ" },
  { key: "funding", title: "Người nạp tiền vừa chuyển tiền", desc: "Xác nhận tiền nạp, không phải doanh thu" },
  { key: "advance", title: "Đưa tạm ứng", desc: "Đưa trước cho người đi mua, quyết toán sau" },
  { key: "purchase", title: "Mua hàng", desc: "Trả ngay hoặc ghi nợ nhà cung cấp" },
  { key: "import", title: "Nhập sao kê", desc: "Tải file Excel sao kê ACB" },
] as const;
export type Want = (typeof WANTS)[number]["key"];
