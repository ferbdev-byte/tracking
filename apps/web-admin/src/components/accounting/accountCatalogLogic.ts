/** Pure helpers for the account catalogue screen (no React) so they can be tested without a browser. */
export type Account = {
  id: string;
  name: string;
  type: "BANK" | "CASH";
  bankName: string | null;
  accountLast4: string | null;
  statementKey: string | null;
  holderType: "UNSPECIFIED" | "COMPANY" | "PERSONAL";
  holderNote: string;
  bookTreatment: "UNDECIDED" | "COMPANY" | "FUNDING_SOURCE" | "OUTSIDE_BOOKS";
  openingBalance: string | null;
  companyOpeningBalance?: string | null;
  openingDate: string | null;
  isActive: boolean;
  version: number;
};

export const holderLabels: Record<Account["holderType"], string> = {
  UNSPECIFIED: "Chưa xác định",
  COMPANY: "Công ty (theo khai báo)",
  PERSONAL: "Cá nhân (theo khai báo)",
};
export const treatmentLabels: Record<Account["bookTreatment"], string> = {
  UNDECIDED: "Chưa quyết định",
  COMPANY: "Dùng thu/chi hộ công ty (tài khoản kế toán)",
  FUNDING_SOURCE: "Nguồn nạp tiền (không phải thu/chi công ty)",
  OUTSIDE_BOOKS: "Ngoài sổ công ty",
};
export const treatmentHelp: Record<Account["bookTreatment"], string> = {
  UNDECIDED: "Có thể nhập sao kê nhưng chưa tính vào báo cáo thu/chi nào.",
  COMPANY: "Kế toán nhận tiền nạp và chi cho công ty qua tài khoản này. Chủ sở hữu vẫn là cá nhân; chỉ phần tiền công ty được tính vào sổ nội bộ.",
  FUNDING_SOURCE: "Tiền từ tài khoản này chuyển cho kế toán được ghi là tiền nạp, không phải doanh thu.",
  OUTSIDE_BOOKS: "Không tính vào thu/chi và số dư công ty.",
};

export type Form = {
  name: string;
  type: "BANK" | "CASH";
  bankName: string;
  accountLast4: string;
  statementKey: string;
  holderType: Account["holderType"];
  holderNote: string;
  bookTreatment: Account["bookTreatment"];
  openingBalance: string;
  companyOpeningBalance: string;
  openingDate: string;
};
export const blankForm = (): Form => ({
  name: "", type: "BANK", bankName: "", accountLast4: "", statementKey: "",
  holderType: "UNSPECIFIED", holderNote: "", bookTreatment: "UNDECIDED", openingBalance: "", companyOpeningBalance: "", openingDate: "",
});
export const formFrom = (a: Account): Form => ({
  name: a.name, type: a.type, bankName: a.bankName ?? "", accountLast4: a.accountLast4 ?? "",
  statementKey: a.statementKey ?? "", holderType: a.holderType, holderNote: a.holderNote,
  bookTreatment: a.bookTreatment, openingBalance: a.openingBalance ?? "", companyOpeningBalance: a.companyOpeningBalance ?? "", openingDate: a.openingDate ?? "",
});

/** Field-level messages that say how to fix, before anything is sent. Empty = ok. */
export function validateForm(f: Form): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.name.trim()) e.name = "Đặt một tên dễ nhớ, ví dụ “ACB doanh nghiệp”.";
  if (f.type === "BANK" && f.accountLast4 && !/^\d{4}$/.test(f.accountLast4))
    e.accountLast4 = "Chỉ nhập đúng 4 chữ số cuối. Không nhập số tài khoản đầy đủ.";
  if (f.type === "CASH" && (f.bankName || f.accountLast4)) e.bankName = "Quỹ tiền mặt không có ngân hàng hay số tài khoản.";
  const hasBalance = f.openingBalance.trim() !== "";
  if (hasBalance && !/^-?\d{1,12}$/.test(f.openingBalance.trim()))
    e.openingBalance = "Nhập số nguyên VND (có thể âm), không dấu chấm hay chữ.";
  if (hasBalance !== Boolean(f.openingDate))
    e.openingDate = hasBalance ? "Chọn ngày D (số dư trên là số dư ĐẦU ngày này)." : "Nhập số dư tương ứng hoặc xóa ngày.";
  const company = f.companyOpeningBalance.trim();
  if (company !== "") {
    if (!/^\d{1,12}$/.test(company)) e.companyOpeningBalance = "Nhập số nguyên VND, không âm, không dấu chấm hay chữ.";
    else if (!hasBalance) e.companyOpeningBalance = "Nhập số dư đầu ngày D trước.";
    else if (/^-?\d{1,12}$/.test(f.openingBalance.trim()) && BigInt(company) > (BigInt(f.openingBalance.trim()) > BigInt(0) ? BigInt(f.openingBalance.trim()) : BigInt(0)))
      e.companyOpeningBalance = "Tiền công ty không thể lớn hơn số dư ngân hàng đầu ngày D.";
  }
  return e;
}

/** Body for POST/PUT. Treatment is sent only when the user may decide it, so an accountant never overwrites it by accident. */
export function toBody(f: Form, opts: { canDecideTreatment: boolean; version?: number; confirmDistinct?: boolean }) {
  const body: Record<string, unknown> = {
    name: f.name.trim(),
    type: f.type,
    bankName: f.type === "BANK" ? f.bankName.trim() : "",
    accountLast4: f.type === "BANK" ? f.accountLast4.trim() : "",
    statementKey: f.statementKey.trim(),
    holderType: f.holderType,
    holderNote: f.holderNote.trim(),
    openingBalance: f.openingBalance.trim() === "" ? null : f.openingBalance.trim(),
    openingDate: f.openingDate || null,
  };
  // Treatment and the company part of the opening balance are the owner's decisions: an accountant never sends them.
  if (opts.canDecideTreatment) { body.bookTreatment = f.bookTreatment; body.companyOpeningBalance = f.companyOpeningBalance.trim() === "" ? null : f.companyOpeningBalance.trim(); }
  if (opts.version !== undefined) body.version = opts.version;
  if (opts.confirmDistinct) body.confirmDistinct = true;
  return body;
}

/** What is still missing before this account can be relied on — shown as plain checklist items, never guessed. */
export function missingSetup(a: Account): string[] {
  const out: string[] = [];
  if (a.openingBalance === null) out.push("Chưa đặt số dư đầu ngày D");
  else if (a.holderType === "PERSONAL" && a.bookTreatment === "COMPANY" && (a.companyOpeningBalance ?? null) === null) out.push("Chưa nhập phần tiền công ty trong số dư đầu ngày D");
  if (a.holderType === "UNSPECIFIED") out.push("Chưa khai báo chủ tài khoản");
  if (a.bookTreatment === "UNDECIDED") out.push("Chưa quyết định cách tính vào sổ công ty");
  if (a.type === "BANK" && !a.statementKey) out.push("Chưa có mã tài khoản trên sao kê");
  return out;
}
