/**
 * One state word per record in a list (làm lại Kế toán, đợt 2). The owner's words for how far a record has got —
 * Đã lưu hồ sơ · Đã ghi nhận · Đã ghi tiền · Đã đối soát ngân hàng — or the one thing that stops it, most urgent first.
 * Lists show this single word; the record itself still shows every dimension separately (FourStatusBar), so nothing is
 * merged where the detail matters: "Đã ghi nhận" never claims the money moved, "Đã ghi tiền" never claims a bank match.
 */
import type { Entry } from "./types";
import type { StateWord } from "./overviewLogic";
import { needsDocumentToPost, payVerb } from "./recordPlan";

type Facts = Pick<Entry, "status" | "kind" | "paid" | "remaining" | "advanceBalance" | "pendingAdjustments" | "dueDate" | "documents" | "missingDocumentReason"> & { bankMatched?: number };

const isDebt = (kind: string) => kind === "PAYABLE" || kind === "RECEIVABLE";
const dmy = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export function listState(e: Facts, today: string): StateWord {
  const v = payVerb(e.kind);
  if (e.status === "CANCELLED") return { label: "Đã hủy", tone: "neutral", help: "Hồ sơ đã hủy, không tính vào sổ." };
  if (e.status === "REJECTED") return { label: "Bị trả lại", tone: "bad", help: "Người duyệt đã trả lại: mở hồ sơ để sửa và gửi lại." };
  if (e.status === "DRAFT") return { label: "Đã lưu hồ sơ", tone: "neutral", help: "Mới lưu, chưa ghi nhận vào sổ." };
  if (e.status === "SUBMITTED") return { label: "Chờ duyệt", tone: "wait", help: "Đang chờ người duyệt." };
  if (e.pendingAdjustments > 0) return { label: "Điều chỉnh chờ duyệt", tone: "wait", help: "Có yêu cầu sửa sai sót đang chờ duyệt." };
  const remaining = BigInt(e.remaining || "0"), paid = BigInt(e.paid || "0");
  if (remaining > BigInt(0)) {
    if (isDebt(e.kind) && e.dueDate && e.dueDate.slice(0, 10) < today) return { label: "Quá hạn", tone: "bad", help: `Hạn ${dmy(e.dueDate)} đã qua, còn tiền chưa ${v}.` };
    if (paid > BigInt(0)) return { label: `Đã ghi nhận · đã ${v} một phần`, tone: "wait", help: "Còn một phần tiền chưa ghi." };
    return { label: "Đã ghi nhận", tone: "wait", help: `Chưa ghi tiền: khi tiền đã thực sự ${v}, ghi ở hồ sơ.` };
  }
  if (e.kind === "ADVANCE" && BigInt(e.advanceBalance || "0") > BigInt(0)) return { label: "Đã ghi tiền · chưa quyết toán", tone: "wait", help: "Tiền ứng chưa có chứng từ chi hoặc chưa trả lại." };
  if (needsDocumentToPost(e.kind) && !e.documents) return { label: "Đã ghi tiền · thiếu chứng từ", tone: "wait", help: e.missingDocumentReason || "Chưa có chứng từ: bổ sung ở tab Chứng từ của hồ sơ." };
  if ((e.bankMatched ?? 0) > 0) return { label: "Đã đối soát ngân hàng", tone: "ok", help: "Lần thu/chi này đã khớp với dòng sao kê ngân hàng." };
  return { label: "Đã ghi tiền", tone: "ok", help: "Đã ghi đủ tiền. Chưa thấy khớp với dòng sao kê ngân hàng nào." };
}
