/** Pure rules of the one-screen entry form (owner master plan §III.2–4). No fetching, no React. */
import type { Draft } from "./entryForm";
import { payOf, validAmount, KINDS_WITHOUT_PARTY, goodsProblem } from "./entryForm";
import { today } from "./types";
import type { AccountChoice } from "./paymentAccount";
import { NO_BANK_ACCOUNT } from "./paymentAccount";
import { needsDocumentToPost } from "./recordPlan";

export type QuickMode = "money" | "debt" | "advance";
type KindChoice = { kind: string; label: string; verb: string; help: string; example: string; paidByDefault: boolean };

/** The kinds each job screen offers, in the words of the job (the kind is chosen by the button, switchable on the form). */
export const QUICK_KIND: Record<QuickMode, KindChoice[]> = {
  money: [
    { kind: "EXPENSE", label: "Khoản chi", verb: "Ghi khoản chi", help: "Tiền công ty trả ra: xăng dầu, sửa xe, mua vật tư trả ngay…", example: "Ví dụ: Mua dầu máy cắt sắt", paidByDefault: true },
    { kind: "INCOME", label: "Khoản thu", verb: "Ghi khoản thu", help: "Tiền công ty nhận về: bán phế liệu, khách trả tiền…", example: "Ví dụ: Bán sắt phế liệu cho Cty Hòa Phát", paidByDefault: true },
  ],
  debt: [
    { kind: "PAYABLE", label: "Phải trả (công ty nợ)", verb: "Ghi khoản phải trả", help: "Công ty mua chịu, sẽ trả sau. Khi trả, mở khoản này và bấm “Ghi đã trả”.", example: "Ví dụ: Mua thép chưa trả tiền, hóa đơn 0012", paidByDefault: false },
    { kind: "RECEIVABLE", label: "Phải thu (khách nợ)", verb: "Ghi khoản phải thu", help: "Khách mua chịu, sẽ trả sau. Khi khách trả, mở khoản này và bấm “Ghi đã thu”.", example: "Ví dụ: Bán hàng cho khách, hẹn trả cuối tháng", paidByDefault: false },
  ],
  advance: [
    { kind: "ADVANCE", label: "Ứng tiền công việc", verb: "Ghi ứng tiền", help: "Tiền đưa trước cho nhân viên đi mua hoặc đi công tác. Sau đó nhân viên nộp biên nhận hoặc trả lại tiền thừa (Quyết toán). Không trừ vào lương.", example: "Ví dụ: Mua vật tư công trình B", paidByDefault: true },
  ],
};

/** Which form a kind opens: every everyday kind has its one-screen form; payroll and internal transfers keep the step form. */
export function quickModeOf(kind: string): QuickMode | null {
  if (kind === "EXPENSE" || kind === "INCOME") return "money";
  if (kind === "PAYABLE" || kind === "RECEIVABLE") return "debt";
  if (kind === "ADVANCE") return "advance";
  return null;
}

export type Problem = { field: string; text: string };
/** What still blocks "Ghi" ([] = ready). The server checks all of it again. `typedParty`: text left in the party search box. */
export function quickProblems(mode: QuickMode, d: Draft, bank: AccountChoice, typedParty = ""): Problem[] {
  const p: Problem[] = [];
  const pay = payOf(d);
  if (!validAmount(d.amount)) p.push({ field: "amount", text: "Nhập số tiền lớn hơn 0." });
  const goods = goodsProblem(d);
  if (goods) p.push({ field: "goods", text: goods });
  if (!d.title.trim()) p.push({ field: "title", text: mode === "advance" ? "Ghi ngắn gọn ứng để làm gì." : "Ghi ngắn gọn khoản này là gì." });
  const hasParty = d.noParty || !!d.partyId || !!d.party.trim();
  // A name typed but not chosen is never dropped silently (it would be saved as "no party").
  if (!hasParty && typedParty.trim()) p.push({ field: "party", text: `Đã gõ “${typedParty.trim()}” nhưng chưa chọn: bấm vào tên trong danh sách hoặc “+ Thêm mới”. Không có người cụ thể thì xóa chữ đã gõ.` });
  else if (!hasParty && !KINDS_WITHOUT_PARTY.includes(d.kind)) p.push({ field: "party", text: mode === "advance" ? "Chọn nhân viên nhận tiền ứng." : "Chọn hoặc thêm người/đơn vị liên quan." });
  if (mode === "debt" && !d.dueDate) p.push({ field: "dueDate", text: "Công nợ cần hạn thanh toán." });
  if (mode === "debt" && d.dueDate && d.date && d.dueDate < d.date) p.push({ field: "dueDate", text: "Hạn không được trước ngày ghi." });
  if (!d.date) p.push({ field: "date", text: "Chọn ngày." });
  if (!pay.paidNow) p.push({ field: "paidNow", text: "Chọn đã trả hay chưa." });
  if (pay.paidNow === "yes") {
    if (d.date > today()) p.push({ field: "date", text: "Tiền đã đi/về thì ngày không được sau hôm nay." });
    if (pay.payMethod === "BANK" && bank.state === "none") p.push({ field: "payMethod", text: NO_BANK_ACCOUNT });
    if (pay.payMethod === "BANK" && bank.state === "many" && !pay.payAccountId) p.push({ field: "payMethod", text: "Chọn tài khoản tiền đi hoặc về." });
  }
  return p;
}

/** The record's "thiếu chứng từ" reason when an expense is saved without a file (owner: save it, add the document later). */
export const MISSING_DOCUMENT_LATER = "Chưa có chứng từ khi ghi; bổ sung sau.";
/** The draft as sent when `files` documents go up with it: same rule for "Ghi" and "Lưu nháp", so "Ghi nhận" is never refused later. */
export const withMissingDocumentReason = (d: Draft, files: number): Draft =>
  needsDocumentToPost(d.kind) && !files && !d.missingDocumentReason.trim() ? { ...d, missingDocumentReason: MISSING_DOCUMENT_LATER } : d;

/**
 * Which way a money line goes, for its slip number: cash handed back on an advance ("hoàn ứng") comes IN, so it is a receipt (PT)
 * although the record itself pays money out; every other line follows the record's kind.
 */
export const moneyLineKind = (entryKind: string, settlementKind: unknown) => (settlementKind === "CASH_RETURN" ? "INCOME" : entryKind);

/** A payment reference when none is typed: the server needs one per payment; it is a slip number, never a fake bank code. */
export const autoPaymentReference = (kind: string, entryId: string, date: string) =>
  `${["INCOME", "RECEIVABLE", "TRANSFER_IN"].includes(kind) ? "PT" : "PC"}-${date.replace(/-/g, "")}-${entryId.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
