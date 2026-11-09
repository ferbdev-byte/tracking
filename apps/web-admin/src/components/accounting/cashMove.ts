/**
 * The words of the two cash moves between the bank and the cash box (09/11/2026). Pure, shared by the cash card and its test.
 * Both are internal transfers: never income, never expense.
 */
export type CashMoveKind = "DEPOSIT" | "WITHDRAWAL";
export function cashMoveWords(kind: CashMoveKind) {
  return kind === "DEPOSIT"
    ? {
        path: "/cash/deposits", verb: "nộp", short: "Nộp", title: "Nộp tiền mặt vào tài khoản", button: "Ghi lần nộp", done: "Đã ghi lần nộp", preposition: "vào",
        accountLabel: "Nộp vào tài khoản",
        help: "Ghi khi đã nộp tiền mặt vào tài khoản công ty (tại quầy, máy nộp tiền). Đây là chuyển nội bộ: không phải thu, không phải chi.",
      }
    : {
        path: "/cash/withdrawals", verb: "rút", short: "Rút", title: "Rút tiền mặt từ tài khoản", button: "Ghi lần rút", done: "Đã ghi lần rút", preposition: "từ",
        accountLabel: "Rút từ tài khoản",
        help: "Ghi khi đã rút tiền từ tài khoản công ty về quỹ tiền mặt (ATM, tại quầy). Đây là chuyển nội bộ: không phải chi; khoản chi ghi khi tiêu tiền mặt đó.",
      };
}
