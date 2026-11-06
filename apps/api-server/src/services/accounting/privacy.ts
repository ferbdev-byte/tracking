/**
 * Privacy of PERSONAL bank accounts, enforced on the SERVER (never only in the page).
 *
 * A line is protected when it sits on an account whose legal holder is a person (holderType PERSONAL) and it is either
 * still unclassified or classified as the holder's own money (PERSONAL). For a protected line, anyone other than the
 * SUPER_ADMIN sees amount, date, direction, label and count — never the transfer text, the reference or the label note.
 * Lines identified as company business (funding, expense, purchase, advance, refund, revenue, transfer) stay readable.
 *
 * Owner decision 06/11/2026 (replaces Đợt 1 / T6, where only the accountant read the detail): the SUPER_ADMIN sees every
 * line in full; the accountant never sees personal transactions in detail — they still count in the balance checks, as
 * totals only. Statement pages are SUPER_ADMIN-only anyway (isAccountingOwner); this masking is the second lock.
 */
import { isAccountingOwner } from "./rules";

export const PROTECTED_LABELS = ["UNCLASSIFIED", "PERSONAL"] as const;

/** Only the SUPER_ADMIN reads the private detail. */
export const seesPrivateDetail = (role: string | null | undefined) => isAccountingOwner(role);

export const isProtectedLine = (l: { holderType?: string | null; classification?: string | null }) =>
  l.holderType === "PERSONAL" && (PROTECTED_LABELS as readonly string[]).includes(String(l.classification ?? ""));

export const MASKED_TEXT: Record<string, string> = {
  PERSONAL: "Khoản riêng của chủ tài khoản (nội dung được giữ kín)",
  UNCLASSIFIED: "Giao dịch chưa phân loại (nội dung được giữ kín)",
};

/** Only the SUPER_ADMIN may act on a protected line (label, match, unmatch, suggestions): any other path could unmask it. */
export const PRIVATE_LINE_MESSAGE = "Giao dịch này nằm trên tài khoản cá nhân và đang được giữ kín: chỉ SUPER_ADMIN thao tác với giao dịch này.";
export function requirePrivateAccess(role: string | null | undefined, line: { holderType?: string | null; classification?: string | null }, AccountingErrorCtor: new (m: string, s: number, extra?: any) => Error) {
  if (!seesPrivateDetail(role) && isProtectedLine(line)) throw new AccountingErrorCtor(PRIVATE_LINE_MESSAGE, 403, { code: "PRIVATE_LINE_OWNER_ONLY" });
}

/** Returns the row as this viewer may see it. Adds `masked: true` when anything was hidden. */
export function maskBankRow<T extends Record<string, any>>(row: T, role: string | null | undefined): T & { masked: boolean } {
  if (seesPrivateDetail(role) || !isProtectedLine(row)) return { ...row, masked: false };
  const out: Record<string, any> = { ...row, masked: true, description: MASKED_TEXT[String(row.classification)] ?? MASKED_TEXT.UNCLASSIFIED };
  for (const k of ["reference", "classificationNote", "title", "party", "rulePattern"]) if (k in out) out[k] = k === "reference" ? "" : null;
  return out as T & { masked: boolean };
}
