/** Pure rules of the "Ứng lương" screen (no fetching): state words, employee search, selection checks and total. */
export type Employee = { id: string; name: string; username: string; employeeCode: string | null; position: string | null; role: string; openAdvance: string };
export type AdvanceRow = {
  id: string; userId: string; entryId: string; amount: string; advanceDate: string; status: string; state: string; createdAt: string;
  transferredAt: string | null; transferReference: string | null; inBooks: boolean; payrollSlipId: string | null;
  employeeName: string; employeeCode: string | null; createdByName: string; transferredByName: string | null;
  payrollPeriodName: string | null; payrollSlipStatus: string | null;
  /** The office's note on the advance's money record ("" when none); never shown to the employee. */
  note?: string;
};

/** One word per state, in the owner's words. "Đã ghi chuyển khoản" is what the accountant recorded, never "đã nhận tiền". */
export const ADVANCE_STATE: Record<string, { label: string; tone: "warn" | "info" | "ok" | "mute"; help: string }> = {
  WAITING_TRANSFER: { label: "Chờ chuyển khoản", tone: "warn", help: "Đã ghi nhận, kế toán chưa chuyển tiền." },
  TRANSFERRED: { label: "Đã ghi chuyển khoản", tone: "info", help: "Kế toán đã ghi là đã chuyển tiền." },
  RECONCILED: { label: "Đã đối soát", tone: "ok", help: "Lần chuyển đã khớp với một dòng sao kê ngân hàng." },
  PAYROLL_DONE: { label: "Đã xử lý vào kỳ lương", tone: "ok", help: "Đã trừ vào phiếu lương đã phát hành." },
};

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
/** Search by name, username or employee code; accents and case do not matter. */
export function filterEmployees(list: Employee[], q: string): Employee[] {
  const k = fold(q);
  if (!k) return list;
  return list.filter((p) => [p.name, p.username, p.employeeCode ?? ""].some((v) => fold(v).includes(k)));
}

export const validAmount = (v: string) => /^[1-9]\d{0,11}$/.test(v);
/** Sum of the valid amounts of the chosen people (what the button shows). */
export function selectionTotal(sel: { amount: string }[]): bigint {
  return sel.reduce((n, s) => (validAmount(s.amount) ? n + BigInt(s.amount) : n), BigInt(0));
}
/** Why the selection cannot be confirmed yet ([] = ready). Zero, empty and non-numbers are refused here and by the server. */
export function selectionProblems(sel: { userId: string; amount: string }[]): string[] {
  if (!sel.length) return ["Chọn ít nhất một nhân viên."];
  const bad = sel.filter((s) => !validAmount(s.amount));
  return bad.length ? [`Còn ${bad.length} người đã chọn chưa có số tiền hợp lệ (lớn hơn 0).`] : [];
}

/** B259: the confirmation's lines; one filled from an employee's ask on the app carries that ask, so the server answers it with this advance. */
export const batchItems = (sel: { userId: string; amount: string }[], askOf: Record<string, string>, note: string) =>
  sel.map((s) => ({ ...s, ...(note.trim() ? { note: note.trim() } : {}), ...(askOf[s.userId] ? { requestId: askOf[s.userId] } : {}) }));

/** A reference when the accountant leaves it empty: the server needs one to keep each transfer distinct; it is never invented as a bank code. */
export const autoReference = (advanceId: string, method: "BANK" | "CASH") => `${method === "BANK" ? "CK" : "TM"}-UL-${advanceId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
