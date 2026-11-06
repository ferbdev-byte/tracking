// IT is a technical-support role: it must not approve, record money or prepare payroll.
export const ACCOUNTING_ROLES = ["ACCOUNTANT", "SUPER_ADMIN"];
/**
 * Owner decision (06/11/2026): the accountant creates and processes the company records (thu chi, ứng tiền, công nợ,
 * chứng từ); bank statements (import, every line, matching), bank feeds, balances and the money reports are the
 * SUPER_ADMIN's alone. Enforced on the server: the accountant gets 403 there, not just a hidden screen.
 */
export const isAccountingOwner = (role: string | null | undefined) => role === "SUPER_ADMIN";
export const ACCOUNTING_KINDS = [
  "INCOME",
  "EXPENSE",
  "ADVANCE",
  "RECEIVABLE",
  "PAYABLE",
  "PAYROLL",
  // Chuyển giữa các tài khoản của chính công ty: tính vào số dư sổ quỹ, KHÔNG phải doanh thu/chi phí.
  "TRANSFER_OUT",
  "TRANSFER_IN",
];
export const TRANSFER_KINDS = ["TRANSFER_OUT", "TRANSFER_IN"];
export class AccountingError extends Error {
  constructor(
    message: string,
    public status = 409,
    /** machine-readable extras sent to the client next to `error` (code, currentVersion, existing…) */
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}
export function amount(value: unknown): bigint {
  if (typeof value !== "string" || !/^[1-9]\d{0,11}$/.test(value))
    throw new AccountingError(
      "Số tiền phải là VND nguyên dương, tối đa 999.999.999.999.",
      400,
    );
  return BigInt(value);
}
export function uuid(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value)
  )
    throw new AccountingError("Mã hồ sơ không hợp lệ.", 400);
  return value;
}
export function text(value: unknown, max: number, required = true): string {
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    throw new AccountingError("Thông tin chưa đầy đủ hoặc quá dài.", 400);
  return value.trim();
}
export function date(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^20\d\d-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw new AccountingError("Ngày không hợp lệ (2000–2099).", 400);
  return value;
}
export function version(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1)
    throw new AccountingError("Phiên bản hồ sơ không hợp lệ.", 400);
  return value as number;
}
export function actualDate(value: unknown): string {
  const result = date(value),
    current = new Date(Date.now() + 25200000).toISOString().slice(0, 10);
  if (result > current)
    throw new AccountingError(
      "Không ghi nhận tiền thực tế vào ngày trong tương lai.",
      400,
    );
  return result;
}
export function method(value: unknown): string {
  if (value !== "CASH" && value !== "BANK")
    throw new AccountingError("Chọn tiền mặt hoặc chuyển khoản.", 400);
  return value;
}
export function canEdit(
  entry: { status: string; createdBy: string },
  actor: string,
) {
  return (
    ["DRAFT", "REJECTED"].includes(entry.status) && entry.createdBy === actor
  );
}
export function requireState(entry: { status: string }, states: string[]) {
  if (!states.includes(entry.status))
    throw new AccountingError(
      "Hồ sơ đã thay đổi trạng thái. Tải lại để kiểm tra.",
    );
}
export function requireOtherActor(creator: string, actor: string) {
  if (creator === actor)
    throw new AccountingError(
      "Người lập không được tự duyệt hồ sơ của chính mình, kể cả SUPER_ADMIN.",
      403,
    );
}
export function assertWithin(value: bigint, available: bigint) {
  if (value <= BigInt(0) || value > available)
    throw new AccountingError(
      "Số tiền vượt số còn lại. Tải lại và kiểm tra trước khi ghi nhận.",
    );
}
export function direction(kind: string) {
  return ["INCOME", "RECEIVABLE", "TRANSFER_IN"].includes(kind) ? "IN" : "OUT";
}
export function serialize(value: unknown): any {
  return JSON.parse(
    JSON.stringify(value, (_key, v) =>
      typeof v === "bigint" ? v.toString() : v,
    ),
  );
}
