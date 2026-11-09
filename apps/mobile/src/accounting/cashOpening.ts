/**
 * Tiền mặt đầu kỳ (09/11/2026): the words of the cash card about the counted opening, and the checks of its form. Pure, shared
 * by the web card, the app card and their tests (apps/mobile/src/accounting/cashOpening.ts is a byte-for-byte copy).
 * The server decides: cash on hand = the cash counted at the start of day D + every cash movement from D on.
 */
export type CashOpening = { amount: string; date: string } | null;
export type CashFigure = { since: string | null; opening?: CashOpening; openingProblem?: string | null; beforeOpening?: number };

const group = (digits: string) => digits.replace(/^-/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const dong = (digits: string) => `${digits.startsWith("-") ? "-" : ""}${group(digits)} đ`;
const dayText = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** One line under the figure: where it comes from. */
export function cashSourceText(c: CashFigure): string {
  if (c.opening)
    return `Gồm ${dong(c.opening.amount)} tiền mặt đếm được đầu ngày ${dayText(c.opening.date)}, cộng trừ các khoản tiền mặt ghi từ ngày đó.${
      c.beforeOpening ? ` ${c.beforeOpening} khoản tiền mặt trước ngày đó đã nằm trong số đếm nên không tính lại.` : ""
    }`;
  return `Tiền mặt đã thu, đã rút về trừ tiền mặt đã chi, đã nộp${c.since ? `, từ ${dayText(c.since)}` : ""}. Chưa khai tiền mặt đầu kỳ.`;
}

/** Why the opening form cannot be sent yet (empty = ready). The count may be 0; never negative. */
export function openingProblems(f: { amount: string; date: string }, today: string): string[] {
  const out: string[] = [];
  if (!/^\d{1,12}$/.test(f.amount)) out.push("Nhập số tiền mặt đếm được (đồng).");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || f.date > today) out.push("Ngày đếm không được sau hôm nay.");
  return out;
}

export const OPENING_TITLE = "Khai tiền mặt đầu kỳ";
export const OPENING_HELP =
  "Đếm tiền mặt trong quỹ vào đầu một ngày rồi ghi số đó. Từ ngày này, tiền mặt theo sổ = số đếm được cộng trừ các khoản tiền mặt ghi từ ngày đó; các khoản trước ngày đó không tính lại.";
export const OPENING_ACCOUNTANT_HINT = "Chưa khai tiền mặt đầu kỳ: đếm tiền trong quỹ rồi báo chủ (SUPER_ADMIN) số đó để chủ khai.";
export const openingDoneText = (amount: string, date: string) =>
  `Đã khai ${dong(amount)} tiền mặt đếm được đầu ngày ${dayText(date)}.`;
