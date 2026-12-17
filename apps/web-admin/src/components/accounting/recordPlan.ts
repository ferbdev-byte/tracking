/**
 * "Ghi nhận" in one go (accounting UX redesign): what the last step of the entry form will ask the server to do, in order,
 * and the checks that must pass before it starts. Pure — the screen runs the steps and shows each server answer.
 *
 * Order (each step only after the server confirmed the previous one):
 *   1. create the record (client-made id: sending it again never makes a second record)
 *   2. attach the chosen files
 *   3. "Ghi nhận" (transition POST) — not for payroll, which keeps its separate approver
 *   4. only if the person says the money has really moved: one payment line (client-made id: a retry never pays twice)
 * The system never moves bank money; step 4 only records what already happened outside it.
 */
import { money, today } from "./types";
import { NO_BANK_ACCOUNT, type AccountChoice } from "./paymentAccount";

export type PaidNow = "" | "yes" | "no";
export type PayFields = { paidNow: PaidNow; payMethod: "CASH" | "BANK"; payAccountId: string; payReference: string; payDate: string };
export const PAY_DEFAULTS = (): PayFields => ({ paidNow: "", payMethod: "CASH", payAccountId: "", payReference: "", payDate: today() });

/** Kinds that need a document, or a written reason, before they can be recorded (same rule as the server). */
export const needsDocumentToPost = (kind: string) => ["EXPENSE", "PAYABLE", "TRANSFER_OUT"].includes(kind);
/** Debts are usually paid later: the form proposes "chưa" for them, and asks for the others. */
export const paidLaterByDefault = (kind: string) => ["RECEIVABLE", "PAYABLE"].includes(kind);

const VERB: Record<string, string> = { INCOME: "thu", RECEIVABLE: "thu", TRANSFER_IN: "nhận", EXPENSE: "chi", PAYABLE: "trả", ADVANCE: "đưa", TRANSFER_OUT: "chuyển" };
export const payVerb = (kind: string) => VERB[kind] ?? "chi";
/** The question of the "Tiền" step, in the words of the kind. */
export function payQuestion(kind: string): string {
  if (kind === "ADVANCE") return "Đã đưa tiền ứng cho người nhận chưa?";
  if (kind === "PAYABLE") return "Đã trả nhà cung cấp chưa?";
  if (kind === "RECEIVABLE") return "Khách đã trả tiền chưa?";
  if (kind === "TRANSFER_OUT") return "Tiền đã chuyển đi chưa?";
  if (kind === "TRANSFER_IN") return "Tiền đã về chưa?";
  return kind === "INCOME" ? "Tiền đã thu được chưa?" : "Tiền đã chi chưa?";
}

export const ALLOWED_FILE_TYPES = ["image/jpeg", "image/png", "application/pdf"];
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_FILES = 5;
/** Why a chosen file cannot be attached, or null. */
export function fileProblem(file: { name: string; type: string; size: number }): string | null {
  if (!ALLOWED_FILE_TYPES.includes(file.type)) return `“${file.name}” không phải JPG, PNG hoặc PDF.`;
  if (file.size > MAX_FILE_BYTES) return `“${file.name}” lớn hơn 2 MB.`;
  return null;
}

/** Documents rule for recording now. Saving a draft never needs it. */
export function documentProblem(kind: string, files: number, missingReason: string): string | null {
  if (!needsDocumentToPost(kind) || files > 0 || missingReason.trim()) return null;
  return "Khoản này cần chứng từ trước khi ghi nhận: chọn tệp, hoặc ghi lý do chưa có chứng từ.";
}

/** Checks of the "Tiền" step. Empty object = ready. */
export function validatePay(kind: string, p: PayFields, bank: AccountChoice): Record<string, string> {
  const e: Record<string, string> = {};
  if (!p.paidNow) e.paidNow = `Chọn một: tiền đã ${payVerb(kind)} hay chưa.`;
  if (p.paidNow !== "yes") return e;
  if (!p.payDate) e.payDate = "Chọn ngày tiền thực sự đi hoặc về.";
  else if (p.payDate > today()) e.payDate = "Ngày tiền đi hoặc về không được sau hôm nay.";
  if (!p.payReference.trim()) e.payReference = "Ghi số phiếu hoặc mã giao dịch ngân hàng, để không ghi trùng một lần thu/chi.";
  if (p.payMethod === "BANK") {
    if (bank.state === "none") e.payMethod = `${NO_BANK_ACCOUNT} Chọn Tiền mặt, hoặc chọn “Chưa” rồi ghi sau.`;
    else if (bank.state === "loading") e.payMethod = "Đang tải danh sách tài khoản ngân hàng…";
    else if (bank.state === "many" && !p.payAccountId) e.payAccountId = "Chọn tài khoản tiền đi hoặc về.";
  }
  return e;
}

export type RecordStepId = "create" | "documents" | "post" | "ask" | "pay";
export type RecordStep = { id: RecordStepId; label: string };

/**
 * The steps "Ghi nhận" will run, in order. Payroll is never recorded directly (it keeps its separate approver).
 * ask: spending above the owner's limit (spendApproval.needsOwnerApproval) is sent as "Xin chi" instead of recorded, and no
 * money line is written before the owner approves (the server refuses both).
 */
export function recordSteps(kind: string, files: number, p: Pick<PayFields, "paidNow" | "payMethod">, ask = false): RecordStep[] {
  const steps: RecordStep[] = [{ id: "create", label: "Lưu hồ sơ" }];
  if (files > 0) steps.push({ id: "documents", label: `Đính kèm ${files} chứng từ` });
  if (ask) return [...steps, { id: "ask", label: "Gửi Xin chi cho chủ công ty duyệt" }];
  if (kind !== "PAYROLL") steps.push({ id: "post", label: "Ghi nhận vào sổ" });
  if (kind !== "PAYROLL" && p.paidNow === "yes") steps.push({ id: "pay", label: `Ghi lần ${payVerb(kind)} tiền (${p.payMethod === "BANK" ? "chuyển khoản" : "tiền mặt"})` });
  return steps;
}

/** The review step's "Sau khi bấm Ghi nhận" list, in plain words. */
export function whatHappens(kind: string, amount: string, files: number, p: PayFields, ask = false): string[] {
  const v = payVerb(kind);
  const saved = `Lưu hồ sơ${files ? ` và đính kèm ${files} chứng từ` : ""}.`;
  if (ask)
    return [
      saved,
      "Khoản chi này trên mức phải duyệt nên chưa vào sổ: hệ thống gửi Xin chi để chủ công ty duyệt.",
      `Khi chủ công ty duyệt, khoản này hiện ở “Việc cần làm hôm nay”. Lúc đó mở hồ sơ và bấm “Ghi đã ${v}”.`,
      "Hệ thống không chuyển tiền ngân hàng: chỉ ghi lại việc đã làm bên ngoài.",
    ];
  const lines = [
    saved,
    "Ghi nhận vào sổ ngay. Khoản thu, chi, tạm ứng, công nợ thường ngày không cần người khác duyệt.",
  ];
  if (p.paidNow === "yes")
    lines.push(`Ghi một lần ${v} ${/^[1-9]\d*$/.test(amount) ? money(amount) : ""} bằng ${p.payMethod === "BANK" ? "chuyển khoản" : "tiền mặt"}, ngày ${p.payDate.split("-").reverse().join("/")}, số phiếu/mã giao dịch “${p.payReference.trim()}”.`.replace("  ", " "));
  else lines.push(`Chưa ghi tiền. Khi tiền đã ${v}, mở lại hồ sơ và bấm “Ghi đã ${v}”.`);
  lines.push("Hệ thống không chuyển tiền ngân hàng: chỉ ghi lại việc đã làm bên ngoài.");
  return lines;
}
