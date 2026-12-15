/**
 * "Bước tiếp theo" of a record, derived ONLY from the rules that exist today (docs/financial-audit/15
 * §2–§4). It never invents a rule and never performs anything; it explains. When D-01…D-04 are
 * approved this is the single place to extend (e.g. a check step).
 */
export interface NextStepInput {
  status: string;
  kind: string;
  createdBy: string;
  actor: string;
  documents: number;
  missingDocumentReason: string;
  /** BigInt-safe strings as delivered by the API */
  amount: string;
  paid: string;
  advanceBalance: string;
  pendingAdjustments: number;
  /** How many of those waiting corrections the viewer asked for (they cannot decide their own). Not given: none. */
  pendingAdjustmentsMine?: number;
  version: number;
  reconciledVersion: number | null;
  /** B116 GĐ1 duyệt chi (spendApproval.spendStep): spending above the owner's limit. Not given: the ordinary rules. */
  spend?: "ASK" | "WAIT_OWNER" | "OWNER_DECIDES" | null;
}
export interface NextStep {
  text: string;
  /** who is expected to act: the viewer, somebody else, or nobody */
  who: "YOU" | "OTHER" | "NONE";
}

const needsDocument = (kind: string) => kind === "EXPENSE" || kind === "PAYABLE";
const direction = (kind: string) => (["INCOME", "RECEIVABLE", "TRANSFER_IN"].includes(kind) ? "thu" : "chi");

export function nextStep(i: NextStepInput): NextStep {
  const mine = i.createdBy === i.actor;
  switch (i.status) {
    case "CANCELLED":
      return mine
        ? { text: "Hồ sơ đã hủy. Bạn có thể khôi phục thành bản nháp nếu cần.", who: "YOU" }
        : { text: "Hồ sơ đã hủy.", who: "NONE" };
    case "DRAFT":
      if (!mine) return { text: "Đang chờ người lập hoàn thiện và gửi duyệt.", who: "OTHER" };
      if (i.spend === "ASK")
        return needsDocument(i.kind) && i.documents === 0 && !i.missingDocumentReason
          ? { text: "Thêm chứng từ hoặc ghi lý do chưa có chứng từ, rồi bấm Xin chi.", who: "YOU" }
          : { text: "Khoản chi trên mức phải duyệt: kiểm tra lại rồi bấm Xin chi. Chủ công ty duyệt trước khi chi.", who: "YOU" };
      if (i.kind !== "PAYROLL")
        return needsDocument(i.kind) && i.documents === 0 && !i.missingDocumentReason
          ? { text: "Thêm chứng từ hoặc ghi lý do chưa có chứng từ, rồi ghi nhận.", who: "YOU" }
          : { text: "Kiểm tra lại thông tin rồi bấm Ghi nhận. Không cần người khác duyệt.", who: "YOU" };
      return needsDocument(i.kind) && i.documents === 0 && !i.missingDocumentReason
        ? { text: "Thêm chứng từ hoặc ghi lý do chưa có chứng từ, rồi gửi duyệt.", who: "YOU" }
        : { text: "Kiểm tra lại thông tin rồi gửi duyệt.", who: "YOU" };
    case "SUBMITTED":
      if (i.spend === "WAIT_OWNER") return { text: "Đang chờ chủ công ty duyệt hoặc từ chối khoản xin chi này.", who: "OTHER" };
      if (i.spend === "OWNER_DECIDES") return { text: "Xem số tiền, việc chi và chứng từ, rồi bấm Duyệt chi hoặc Từ chối (từ chối cần ghi lý do).", who: "YOU" };
      return mine
        ? { text: "Đang chờ người khác duyệt hoặc trả lại. Bạn không tự duyệt được hồ sơ của mình.", who: "OTHER" }
        : { text: "Xem thông tin và chứng từ, rồi Duyệt hoặc Trả lại (trả lại cần ghi lý do).", who: "YOU" };
    case "REJECTED":
      return mine
        ? { text: "Đọc lý do bị trả lại, sửa hồ sơ rồi gửi lại.", who: "YOU" }
        : { text: "Đang chờ người lập sửa và gửi lại.", who: "OTHER" };
    case "APPROVED": {
      // the person who asked for a correction waits for somebody else to decide: not "their task"
      if (i.pendingAdjustments > 0 && (i.pendingAdjustmentsMine ?? 0) >= i.pendingAdjustments)
        return { text: "Yêu cầu điều chỉnh bạn gửi đang chờ người khác duyệt. Xem tab Điều chỉnh.", who: "OTHER" };
      if (i.pendingAdjustments > 0) return { text: "Có yêu cầu điều chỉnh đang chờ duyệt. Xem tab Điều chỉnh.", who: "YOU" };
      const paid = BigInt(i.paid || "0");
      const amount = BigInt(i.amount || "0");
      const reconciled = i.reconciledVersion !== null && i.reconciledVersion === i.version;
      if (i.kind === "ADVANCE") {
        if (paid < amount) return { text: "Ghi nhận khoản chi ứng khi tiền đã được chi ngoài hệ thống.", who: "YOU" };
        if (BigInt(i.advanceBalance || "0") > BigInt(0)) return { text: "Quyết toán chi phí hoặc ghi nhận phần hoàn lại cho số còn phải giải trình.", who: "YOU" };
      } else if (paid < amount) {
        return { text: `Ghi nhận khoản đã ${direction(i.kind)} khi tiền đã ${direction(i.kind)} ngoài hệ thống. Hệ thống không chuyển tiền.`, who: "YOU" };
      }
      // Owner: no "đối chiếu" after every transaction. Recorded + paid = done; a check stays available under "Thao tác khác".
      return reconciled
        ? { text: "Hồ sơ đã hoàn tất. Không còn việc tiếp theo.", who: "NONE" }
        : { text: "Đã xong: đã ghi nhận và đã ghi tiền. Cần kiểm tra lại số còn lại thì dùng “Đối chiếu” ở Thao tác khác.", who: "NONE" };
    }
    default:
      return { text: "Xem tab Lịch sử để biết hồ sơ đang ở bước nào.", who: "NONE" };
  }
}

/**
 * The note under an action form. It names only what that form really pre-fills: a payment or a settlement starts with today's
 * date and the amount still open, approving a correction with today's date, and the other forms (asking for a correction,
 * refusing one, checking a balance) have neither.
 */
export function prefilledHint(type: string, decision?: unknown): string {
  const once = "Bấm hai lần cũng không ghi trùng.";
  if (type === "payment" || type === "settlement") return `Đã điền sẵn: ngày hôm nay và số tiền còn lại. Sửa nếu thực tế khác. ${once}`;
  if (type === "decision" && decision === "APPROVE") return `Đã điền sẵn ngày hôm nay. Sửa nếu thực tế khác. ${once}`;
  return once;
}
