/**
 * Which bank account a bank payment / refund goes through (spec 34, P0 / B2). Pure rules shared by the payment form and its tests.
 * Mirrors the server (workflow.ts bankAccountFor): only ACTIVE BANK accounts the owner declared as company books can be used.
 */
export type CatalogAccount = { id: string; name: string; type: string; bankName?: string | null; accountLast4?: string | null; bookTreatment: string; isActive: boolean };
export type AccountChoice =
  | { state: "loading" }
  | { state: "none" }
  | { state: "one"; account: CatalogAccount }
  | { state: "many"; options: CatalogAccount[] };

/** Said the same way wherever a bank account is still missing (statement import, bank transfer, overview, my work). */
export const NO_BANK_ACCOUNT = "Chưa thiết lập tài khoản ngân hàng để nhập sao kê hoặc ghi nhận chuyển khoản.";
export const NO_BANK_ACCOUNT_HELP =
  "Chủ công ty khai báo tài khoản ở Thiết lập › Tài khoản & quỹ. Trong lúc chờ, thu chi bằng tiền mặt, tạm ứng và công nợ vẫn dùng bình thường.";

export const isCompanyBankAccount = (a: CatalogAccount) => a.type === "BANK" && a.isActive && a.bookTreatment === "COMPANY";

export function accountChoice(list: CatalogAccount[] | null): AccountChoice {
  if (list === null) return { state: "loading" };
  const options = list.filter(isCompanyBankAccount).sort((x, y) => x.name.localeCompare(y.name, "vi"));
  if (options.length === 0) return { state: "none" };
  if (options.length === 1) return { state: "one", account: options[0] };
  return { state: "many", options };
}

export const accountLabel = (a: CatalogAccount) => [a.name, a.bankName, a.accountLast4 ? `…${a.accountLast4}` : ""].filter(Boolean).join(" · ");

/** The account id to preselect: only when there is exactly one valid account (never a guess among several). */
export const defaultAccountId = (c: AccountChoice) => (c.state === "one" ? c.account.id : "");

/**
 * The method a later payment ("Ghi đã chi / đã thu", "hoàn ứng") starts on. Only a starting value, the person still chooses:
 * like the record's newest money line when there is one (a reversed cash payment is re-recorded as cash, cash handed back on a
 * cash advance is cash); otherwise everyday chi / thu / ứng start on cash, as on the one-screen form, and debts and salary on a
 * transfer. `lines` are the record's money lines, newest first.
 */
export function defaultPayMethod(kind: string, lines: { method: string }[]): "BANK" | "CASH" {
  const last = lines.find((l) => l.method === "BANK" || l.method === "CASH");
  if (last) return last.method as "BANK" | "CASH";
  return ["EXPENSE", "INCOME", "ADVANCE"].includes(kind) ? "CASH" : "BANK";
}

/** Why the form cannot be saved yet, or null when it can. Cash never needs an account. */
export function accountBlocker(method: string, accountId: string, c: AccountChoice): string | null {
  if (method !== "BANK") return null;
  if (c.state === "loading") return "Đang tải danh sách tài khoản…";
  if (c.state === "none") return NO_BANK_ACCOUNT;
  if (c.state === "many" && !c.options.some((o) => o.id === accountId)) return "Chọn tài khoản đã chuyển hoặc nhận tiền.";
  return null;
}

/** The body sent to the server: the chosen account for a bank movement, no account at all for cash. */
export function withAccount<T extends Record<string, unknown>>(payload: T, c: AccountChoice): T {
  const { accountId: _drop, ...rest } = payload as T & { accountId?: unknown };
  if (payload.method !== "BANK") return rest as T;
  const id = c.state === "one" ? c.account.id : String(payload.accountId ?? "");
  return (id ? { ...rest, accountId: id } : rest) as T;
}
