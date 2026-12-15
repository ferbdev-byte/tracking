/**
 * "Tiền công ty" (07/11/2026, SUPER_ADMIN): where the company's money is. The company cannot open a business account, so its money
 * sits in accounts in people's names (the accountant keeps one). Per company-book bank account: the company money in the books (S4),
 * the bank balance (S5) and whether they agree (S7 = bank − company − the holder's own money), from GET /bank-integration/metrics;
 * the keeper's name from GET /accounting/accounts. Pure helpers, no fetching; a figure that cannot be computed says why, never a guess.
 */
import { money, dateLabel } from "./types";
import { signed, type Metrics, type Week } from "./moneyLogic";

export type KeptAccount = {
  id: string; name: string; type: string; bankName: string | null; accountLast4: string | null; bookTreatment: string; isActive: boolean;
  keeperUserId?: string | null; keeperName?: string | null; version: number;
};

/**
 * B116 GĐ1: the bank accounts this person keeps. Outside the SUPER_ADMIN, the keeper imports the ACB file of these accounts and
 * matches their lines on /accounting/bank; every other account stays read only. Same rule as the server's isKeptBy (keeper.ts).
 */
export const keptAccountIds = (accounts: Pick<KeptAccount, "id" | "type" | "bookTreatment" | "isActive" | "keeperUserId">[], userId: string) =>
  userId ? accounts.filter((a) => a.type === "BANK" && a.bookTreatment === "COMPANY" && a.isActive === true && a.keeperUserId === userId).map((a) => a.id) : [];

export type MoneyCard = {
  accountId: string;
  title: string;
  subtitle: string;
  keeperName: string | null;
  company: { value: string | null; reason: string | null };
  bank: { value: string | null; reason: string | null };
  personal: string | null;
  match: { tone: "ok" | "bad" | "wait"; text: string; detail: string | null };
  /** "Khai số dư đầu": shown when the company money waits for the opening balance (or its company part). */
  opening: { needed: boolean; date: string | null; balance: string | null; version: number | null; bank: string };
  week: WeekView | null;
  pastWeeks: { key: string; title: string; tone: WeekView["tone"]; verdict: string }[];
  weeksReason: string | null;
};

export type WeekView = {
  title: string;
  bank: string;
  tone: "ok" | "bad" | "wait";
  verdict: string;
  detail: string | null;
  rows: { label: string; value: string; strong?: boolean }[];
  unrecorded: { id: string; date: string; amount: string; text: string; machine: boolean }[];
  unrecordedMore: number;
  orphans: { key: string; date: string; amount: string; text: string }[];
};

/**
 * One week of Đối chiếu tuần in words: "Số dư ACB đầu tuần + tiền vào đã ghi sổ − tiền ra đã ghi sổ = số dư phải có", against the
 * balance ACB shows at the end of the week; what makes them differ is listed (movements without a record, records ACB never showed).
 */
export function weekView(w: Week, bank = "ngân hàng"): WeekView {
  const title = `Tuần ${dateLabel(w.from).slice(0, 5)} – ${dateLabel(w.to)}`;
  const amt = (dir: "IN" | "OUT", v: string) => `${dir === "IN" ? "+" : "−"}${money(v)}`;
  const unrecorded = w.unrecorded.items.map((i) => ({ id: i.id, date: dateLabel(i.date), amount: amt(i.direction, i.amount), text: i.description || "Không có nội dung", machine: !!i.machine }));
  const orphans = w.orphans.items.map((o) => ({ key: o.entryId, date: dateLabel(o.date), amount: amt(o.direction, o.amount), text: [o.title, o.party].filter(Boolean).join(" · ") || "Hồ sơ không có tên" }));
  const rows = w.start === null || w.expected === null
    ? []
    : [
        { label: `Số dư ${bank} đầu tuần`, value: money(w.start) },
        { label: "+ Tiền vào đã ghi sổ", value: money(w.recordedIn) },
        { label: "− Tiền ra đã ghi sổ", value: money(w.recordedOut) },
        { label: "= Số dư phải có", value: money(w.expected), strong: true },
        ...(w.end !== null ? [{ label: w.endReported ? `Số dư ${bank} cuối tuần` : `Số dư ${bank} cuối tuần (tính từ biến động)`, value: money(w.end), strong: true }] : []),
      ];
  const open = w.unrecorded.count + w.orphans.count;
  let tone: WeekView["tone"], verdict: string, detail: string | null;
  if (w.state === "UNKNOWN") { tone = "wait"; verdict = "Chưa so được"; detail = w.reason; }
  else if (w.state === "MATCH") { tone = "ok"; verdict = "Khớp"; detail = w.lines ? `Mọi biến động trong tuần đều đã có hồ sơ, số dư ${bank} đúng bằng số dư phải có.` : "Tuần này chưa có biến động nào."; }
  else if (w.state === "OPEN") { tone = "wait"; verdict = "Khớp số tiền, còn việc"; detail = `${open} khoản cần ghép: biến động chưa có hồ sơ và hồ sơ ${bank} chưa thấy có cùng số tiền.`; }
  else {
    tone = "bad"; verdict = w.difference !== null && BigInt(w.difference) !== BigInt(0) ? `Lệch ${signed(w.difference)}` : "Lệch";
    detail = w.gap ? `Số dư ${bank} trong tuần không liền mạch: có thể thiếu một biến động. ` : "";
    detail += w.unrecorded.count ? `${w.unrecorded.count} biến động chưa có hồ sơ.` : "";
    detail += w.orphans.count ? ` ${w.orphans.count} hồ sơ ghi chuyển khoản mà ${bank} chưa có biến động.` : "";
    detail = detail.trim() || null;
  }
  return { title, bank, tone, verdict, detail, rows, unrecorded, unrecordedMore: Math.max(0, w.unrecorded.count - unrecorded.length), orphans };
}

/** "Khai số dư đầu" form: date (default today), the ACB balance at the start of that day, how much of it is company money. */
export type OpeningForm = { date: string; balance: string; company: string };
const digits = (v: string) => v.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
export function openingProblems(f: OpeningForm, today: string): Partial<Record<keyof OpeningForm, string>> {
  const p: Partial<Record<keyof OpeningForm, string>> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) p.date = "Chọn ngày bắt đầu theo dõi.";
  else if (f.date > today) p.date = "Ngày bắt đầu không được sau hôm nay.";
  if (!digits(f.balance)) p.balance = "Nhập số dư ACB đầu ngày (xem trên app ACB).";
  const c = digits(f.company);
  if (!c) p.company = "Nhập phần tiền công ty trong số dư (thường là toàn bộ).";
  else if (digits(f.balance) && BigInt(c) > BigInt(digits(f.balance))) p.company = "Tiền công ty không lớn hơn số dư ACB.";
  return p;
}
export const openingBody = (version: number, f: OpeningForm) => ({ version, openingDate: f.date, openingBalance: digits(f.balance), companyOpeningBalance: digits(f.company) });
export function openingErrorText(code: string | undefined, message: string) {
  if (code === "STALE_VERSION") return "Tài khoản vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi lưu lại.";
  if (code === "OPENING_OWNER_ONLY") return "Chỉ chủ công ty khai số dư đầu.";
  return message || "Chưa lưu được số dư đầu. Thử lại.";
}

/** One card per company-book bank account the metrics cover, in the metrics' order. */
export function moneyCards(m: Metrics | null, accounts: KeptAccount[]): MoneyCard[] {
  if (!m) return [];
  return m.accounts.map((a) => {
    const kept = accounts.find((x) => x.id === a.account.id);
    const keeper = kept?.keeperName ?? null;
    const last4 = a.account.last4 ? ` ···${a.account.last4}` : "";
    const match: MoneyCard["match"] =
      a.s7 === null
        ? { tone: "wait", text: a.s5 === null ? "Chưa xác minh số dư ngân hàng" : "Chưa so được", detail: a.s7Reason ?? a.s5Reason ?? null }
        : BigInt(a.s7) === BigInt(0)
          ? { tone: "ok", text: "Khớp", detail: "Số dư ngân hàng bằng tiền công ty cộng tiền riêng của chủ tài khoản." }
          : { tone: "bad", text: `Lệch ${signed(a.s7)}`, detail: "Số dư ngân hàng khác tiền công ty cộng tiền riêng: kiểm tra giao dịch chưa phân loại hoặc thiếu sao kê." };
    return {
      accountId: a.account.id,
      title: keeper ? `Tiền công ty đang ở tài khoản của ${keeper}` : `Tiền công ty đang ở tài khoản ${a.account.name}`,
      subtitle: `${a.account.name}${last4}${keeper ? "" : " · chưa giao người giữ"}`,
      keeperName: keeper,
      company: a.s4 !== null ? { value: money(a.s4), reason: null } : { value: null, reason: a.blockers.map((b) => b.message).join(" ") || "Chưa tính được." },
      bank: a.s5 !== null ? { value: money(a.s5), reason: null } : { value: null, reason: a.s5Reason ?? "Chưa có số dư do ngân hàng báo." },
      personal: a.s6 !== null && BigInt(a.s6) !== BigInt(0) ? money(a.s6) : null,
      match,
      opening: {
        needed: a.blockers.some((b) => b.code === "NO_OPENING" || b.code === "OPENING_NOT_SPLIT"),
        date: a.account.openingDate, balance: a.account.openingBalance, version: kept?.version ?? null, bank: kept?.bankName || "ngân hàng",
      },
      week: a.weeks?.length ? weekView(a.weeks[0], kept?.bankName || undefined) : null,
      pastWeeks: (a.weeks ?? []).slice(1).map((w) => { const v = weekView(w, kept?.bankName || undefined); return { key: w.from, title: v.title, tone: v.tone, verdict: v.verdict }; }),
      weeksReason: a.weeksReason ?? (a.weeks && !a.weeks.length ? `Chưa có biến động ${kept?.bankName || "ngân hàng"} nào để đối chiếu.` : null),
    };
  });
}

/** "Thôi giao": the company money still in that account (S4), or why it cannot be said. */
export function companyMoneyIn(m: Metrics | null, accountId: string): { value: string | null; text: string } {
  const a = m?.accounts.find((x) => x.account.id === accountId);
  if (!m) return { value: null, text: "Chưa tải được số tiền công ty trong tài khoản này. Kiểm tra ở Tiền công ty trước khi thôi giao." };
  if (!a) return { value: null, text: "Tài khoản này chưa có số liệu tiền công ty (chưa có sao kê hoặc chưa tính vào sổ công ty)." };
  if (a.s4 === null) return { value: null, text: `Chưa tính được tiền công ty trong tài khoản này: ${a.blockers.map((b) => b.message).join(" ") || "thiếu số liệu."}` };
  return { value: money(a.s4), text: `Tiền công ty còn trong tài khoản này: ${money(a.s4)}` };
}

/** The owner's money pages, as cards under the per-account figures (same URLs as before). */
export const MONEY_PAGES = [
  { href: "/accounting/cofounder", title: "Tổng quan", text: "Tiền đã cấp, đã chi theo nhóm, còn lại, báo cáo tháng." },
  { href: "/accounting/cashflow", title: "Chi tiết tiền & tiền cấp", text: "Tiền công ty theo ngân hàng, xác nhận tiền cấp, đồng bộ ngân hàng, tiền vào ra từng ngày." },
  { href: "/accounting/worklist", title: "Sao kê cần xử lý", text: "Dòng sao kê chưa phân loại hoặc chưa ghi sổ." },
  { href: "/accounting/bank", title: "Nhập sao kê & đối soát", text: "Nhập file sao kê, phân loại, ghép với hồ sơ." },
  { href: "/accounting/cashbook", title: "Sổ quỹ ACB (cũ)", text: "Sổ quỹ ghi tay trước đây, vẫn xem được." },
] as const;
