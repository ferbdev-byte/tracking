import { AccountingError, isAccountingOwner } from "./rules";

/**
 * B242 (owner 25/12/2026): accounting is slimmed to the money flow. The scrap trade — goods by weight, the debts of scrap
 * customers and partners (phải thu / phải trả), the "Mua hàng" label and labels guessed from the name in a transfer — is off
 * unless the API runs with ACCOUNTING_SCRAP=1. Not tied to NODE_ENV: render.yaml does not set it, so a forgotten setting keeps
 * the part off. No code and no data is removed: with the flag on everything works as before.
 */
export const scrapOn = () => process.env.ACCOUNTING_SCRAP === "1";
export const DEBT_KINDS = ["RECEIVABLE", "PAYABLE"];

/**
 * With the part off: the SUPER_ADMIN may still look its old data up (`read`); every write, and anyone else, is refused —
 * 404 for everyone but the owner, as if the part were not there, and 403 for the owner's writes.
 */
export function requireScrap(role: string | null | undefined, read = false) {
  if (scrapOn() || (read && isAccountingOwner(role))) return;
  throw isAccountingOwner(role)
    ? new AccountingError("Phần này đã ngừng. Chủ công ty chỉ xem lại được, không ghi thêm.", 403, { code: "SCRAP_OFF" })
    : new AccountingError("Phần này đã ngừng.", 404, { code: "SCRAP_OFF" });
}
