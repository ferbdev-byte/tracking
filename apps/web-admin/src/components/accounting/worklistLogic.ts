/** Pure helpers for the bank work list: what a label means, what each button does, and the checks before anything is sent. */
import { classLabels } from "./statementImport";

/** Labels that can become an income/expense/advance record. FUNDING and INTERNAL_TRANSFER cannot: they are neither income nor expense. */
export const POSTABLE_LABELS = ["REVENUE", "EXPENSE", "PURCHASE", "ADVANCE"] as const;
export const canPost = (label: string) => (POSTABLE_LABELS as readonly string[]).includes(label);

/** One plain sentence per label, shown next to the choice so nobody has to guess what it does to the books. */
export const labelMeaning: Record<string, string> = {
  UNCLASSIFIED: "Chưa biết khoản này là gì. Chưa tính vào đâu.",
  FUNDING: "Tiền người cấp tiền chuyển cho kế toán để chi cho công ty. Không phải doanh thu, không phải chi phí.",
  REVENUE: "Tiền khách trả. Có thể tạo hồ sơ thu.",
  EXPENSE: "Chi phí hoạt động. Có thể tạo hồ sơ chi.",
  PURCHASE: "Mua hàng, vật tư. Có thể tạo hồ sơ chi (mục đích Mua hàng).",
  ADVANCE: "Tiền đã đưa cho người khác giữ để chi hộ. Chưa là chi phí cho đến khi người đó quyết toán.",
  INTERNAL_TRANSFER: "Chuyển giữa các nơi giữ tiền của công ty. Không phải thu hay chi.",
  ADVANCE_RETURN: "Nhân viên trả lại phần tạm ứng chưa dùng. Không phải doanh thu: chỉ khớp với khoản thu hồi tạm ứng đã ghi (Quyết toán → Đã nhận hoàn tiền).",
  PERSONAL: "Tiền riêng của chủ tài khoản, không liên quan công ty. Không tính vào thu chi công ty; người khác chỉ thấy số tiền, không thấy nội dung.",
};

/** Labels allowed for a direction (same rule as the server). */
export const labelsFor = (direction: "IN" | "OUT") =>
  Object.keys(classLabels).filter((k) => (direction === "IN" ? !["EXPENSE", "PURCHASE", "ADVANCE"].includes(k) : !["FUNDING", "REVENUE", "ADVANCE_RETURN"].includes(k)));

/** A refund line is only matched to the recorded refund; a personal line is matched to nothing (Đợt 1). */
export const matchOnly = (label: string) => label === "ADVANCE_RETURN";
/** Server answers that need a second step from the person, in plain words. */
export const classifyHelp: Record<string, string> = {
  CONFIRM_PERSONAL: "Tick “Khoản này không liên quan công ty” trước khi chọn Khoản riêng.",
  PERSONAL_NEEDS_REASON: "Có khoản công ty đã ghi cùng số tiền, gần ngày, chưa ghép sao kê. Ghi lý do vì sao đây là khoản riêng, hoặc khớp với khoản công ty đó.",
  PRIVATE_LINE_ACCOUNTANT_ONLY: "Giao dịch này nằm trên tài khoản cá nhân của kế toán và đang được giữ kín, nên chỉ kế toán phân loại. Bạn vẫn xem được số tiền, ngày và các tổng ở Tiền & đối soát.",
};

/** What the button on a line does, so the person knows whether it creates a record. */
export function actionFor(line: { classification: string; direction: "IN" | "OUT" }): { kind: "CLASSIFY" | "POST" | "NONE"; text: string } {
  if (line.classification === "UNCLASSIFIED") return { kind: "CLASSIFY", text: "Chọn loại giao dịch" };
  if (canPost(line.classification)) return { kind: "POST", text: "Tạo hồ sơ từ giao dịch này, hoặc khớp với hồ sơ có sẵn" };
  if (line.classification === "ADVANCE_RETURN") return { kind: "POST", text: "Thu hồi tạm ứng: khớp với khoản đã ghi ở hồ sơ tạm ứng (không tạo khoản thu mới)" };
  if (line.classification === "PERSONAL") return { kind: "NONE", text: "Khoản riêng: không ghép với hồ sơ công ty" };
  return { kind: "NONE", text: "Không tạo hồ sơ thu/chi cho loại này" };
}

export type PostForm = { title: string; category: string; partyId: string; party: string; noParty: boolean; note: string; missingDocumentReason: string };
export const blankPost = (description = ""): PostForm => ({ title: description.slice(0, 200), category: "", partyId: "", party: "", noParty: true, note: "", missingDocumentReason: "" });

export function validatePost(label: string, f: PostForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (!canPost(label)) e.label = "Loại giao dịch này không tạo hồ sơ thu/chi. Phân loại lại nếu cần.";
  if (!f.title.trim()) e.title = "Nhập nội dung hồ sơ.";
  if (f.title.length > 200) e.title = "Nội dung tối đa 200 ký tự.";
  const hasWho = Boolean(f.partyId) || (!f.noParty && f.party.trim().length > 0);
  // an advance must name who holds the money; a revenue/expense may be recorded without a counterparty
  if (label === "ADVANCE" && !hasWho) e.party = "Tạm ứng cần chọn người nhận ứng.";
  if (!f.noParty && !f.partyId && !f.party.trim()) e.party = "Chọn đối tượng, nhập tên, hoặc chọn “không có đối tượng”.";
  return e;
}

/** Body sent to the server. The request id is the record id: sending it twice can never create two records. */
export function postBody(id: string, f: PostForm) {
  return {
    id,
    title: f.title.trim(),
    ...(f.category.trim() ? { category: f.category.trim() } : {}),
    ...(f.partyId ? { partyId: f.partyId } : f.noParty ? { noParty: true } : { party: f.party.trim() }),
    ...(f.note.trim() ? { note: f.note.trim() } : {}),
    ...(f.missingDocumentReason.trim() ? { missingDocumentReason: f.missingDocumentReason.trim() } : {}),
  };
}

export const reasonLabels: Record<string, string> = {
  SAME_AMOUNT: "Cùng số tiền",
  SAME_DIRECTION: "Cùng chiều tiền",
  CLOSE_IN_TIME: "Gần nhau về thời gian (≤ 3 ngày)",
  SAME_ACCOUNT: "Cùng tài khoản",
  SAME_BANK_REFERENCE: "Cùng mã tham chiếu của ngân hàng",
};

/** Plain explanations of the server's refusal codes, with what to do next. */
export const postErrors: Record<string, string> = {
  ALREADY_RECONCILED: "Giao dịch này đã có hồ sơ (có thể người khác vừa tạo). Tải lại để xem.",
  NOT_POSTABLE: "Loại hiện tại không tạo hồ sơ thu/chi. Phân loại lại hoặc dùng phần tiền cấp / chuyển nội bộ.",
  BOOK_TREATMENT_REQUIRED: "Tài khoản này chưa được SUPER_ADMIN xác định là tính vào sổ công ty nên chưa ghi thu/chi.",
  ACCOUNT_REQUIRED: "Giao dịch chưa gắn với tài khoản trong danh mục.",
  REQUEST_ID_USED: "Yêu cầu trùng mã với một hồ sơ khác. Mở lại hộp thoại rồi thử lại.",
  ACCOUNT_MISMATCH: "Hồ sơ đã gắn với tài khoản khác với tài khoản của giao dịch này.",
};
export const explainPostError = (code: string | undefined, fallback: string) => (code && postErrors[code]) || fallback;

/** The four-part state of a bank line, kept apart on purpose: verified, labelled, reconciled and booked are different things. */
export function lineStages(l: { verification?: string; classification: string; movementId?: string | null; booked?: boolean }) {
  return {
    verified: l.verification === "VERIFIED" ? "Đã xác minh với nhà cung cấp" : l.verification === "MANUAL" ? "Nhập từ sao kê" : "Chưa xác minh",
    classified: l.classification === "UNCLASSIFIED" ? "Chưa phân loại" : classLabels[l.classification] ?? l.classification,
    reconciled: l.movementId ? "Đã đối soát với hồ sơ" : "Chưa đối soát",
    booked: l.movementId ? (l.booked === false ? "Hồ sơ đã bị đảo" : "Đã ghi sổ") : "Chưa ghi sổ",
  };
}

/** A payroll-adjustment task opens its payroll period (the adjustment UI lives there); without a period id, the payroll list. */
export const payrollHref = (t: { periodId?: string | null }) => (t.periodId ? `/payroll/${encodeURIComponent(t.periodId)}` : "/payroll");
