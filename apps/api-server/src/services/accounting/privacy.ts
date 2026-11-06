/**
 * Đợt 1 / T6 — privacy of the accountant's PERSONAL bank account, enforced on the SERVER (never only in the page).
 *
 * A line is protected when it sits on an account whose legal holder is a person (holderType PERSONAL) and it is either
 * still unclassified or classified as the holder's own money (PERSONAL). For a protected line, anyone other than the
 * accountant sees amount, date, direction, label and count — never the transfer text, the reference or the label note.
 * Lines identified as company business (funding, expense, purchase, advance, refund, revenue, transfer) stay readable.
 */
export const PROTECTED_LABELS = ["UNCLASSIFIED", "PERSONAL"] as const;

/** Only the accountant (the account holder's role) reads the private detail. */
export const seesPrivateDetail = (role: string | null | undefined) => role === "ACCOUNTANT";

export const isProtectedLine = (l: { holderType?: string | null; classification?: string | null }) =>
  l.holderType === "PERSONAL" && (PROTECTED_LABELS as readonly string[]).includes(String(l.classification ?? ""));

export const MASKED_TEXT: Record<string, string> = {
  PERSONAL: "Khoản riêng của chủ tài khoản (nội dung được giữ kín)",
  UNCLASSIFIED: "Giao dịch chưa phân loại (nội dung được giữ kín đến khi kế toán phân loại)",
};

/** Only the accountant may act on a protected line (label, match, unmatch, suggestions): any other path could unmask it. */
export const PRIVATE_LINE_MESSAGE = "Giao dịch này nằm trên tài khoản cá nhân của kế toán và đang được giữ kín: chỉ kế toán thao tác với giao dịch này.";
export function requirePrivateAccess(role: string | null | undefined, line: { holderType?: string | null; classification?: string | null }, AccountingErrorCtor: new (m: string, s: number, extra?: any) => Error) {
  if (!seesPrivateDetail(role) && isProtectedLine(line)) throw new AccountingErrorCtor(PRIVATE_LINE_MESSAGE, 403, { code: "PRIVATE_LINE_ACCOUNTANT_ONLY" });
}

/** Returns the row as this viewer may see it. Adds `masked: true` when anything was hidden. */
export function maskBankRow<T extends Record<string, any>>(row: T, role: string | null | undefined): T & { masked: boolean } {
  if (seesPrivateDetail(role) || !isProtectedLine(row)) return { ...row, masked: false };
  const out: Record<string, any> = { ...row, masked: true, description: MASKED_TEXT[String(row.classification)] ?? MASKED_TEXT.UNCLASSIFIED };
  for (const k of ["reference", "classificationNote", "title", "party", "rulePattern"]) if (k in out) out[k] = k === "reference" ? "" : null;
  return out as T & { masked: boolean };
}
