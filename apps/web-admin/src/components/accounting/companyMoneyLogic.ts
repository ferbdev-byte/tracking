/**
 * "Tiền công ty" (07/11/2026, SUPER_ADMIN): where the company's money is. The company cannot open a business account, so its money
 * sits in accounts in people's names (the accountant keeps one). Per company-book bank account: the company money in the books (S4),
 * the bank balance (S5) and whether they agree (S7 = bank − company − the holder's own money), from GET /bank-integration/metrics;
 * the keeper's name from GET /accounting/accounts. Pure helpers, no fetching; a figure that cannot be computed says why, never a guess.
 */
import { money } from "./types";
import { signed, type Metrics } from "./moneyLogic";

export type KeptAccount = {
  id: string; name: string; type: string; bankName: string | null; accountLast4: string | null; bookTreatment: string; isActive: boolean;
  keeperUserId?: string | null; keeperName?: string | null; version: number;
};

export type MoneyCard = {
  accountId: string;
  title: string;
  subtitle: string;
  keeperName: string | null;
  company: { value: string | null; reason: string | null };
  bank: { value: string | null; reason: string | null };
  personal: string | null;
  match: { tone: "ok" | "bad" | "wait"; text: string; detail: string | null };
};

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
