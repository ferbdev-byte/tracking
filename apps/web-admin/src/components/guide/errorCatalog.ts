/**
 * Maps server error messages (already Vietnamese) to "what to do next". Server text stays the
 * source of truth for WHAT happened; this adds HOW to fix it. Unknown messages are shown as-is
 * (never replaced by a vague text). Add an entry only for messages that exist in the code.
 */
export interface ExplainedError {
  message: string;
  fix?: string;
  kind: "generic" | "unauthorized" | "stale" | "session";
}

const RULES: Array<{ test: RegExp; fix: string; kind?: ExplainedError["kind"] }> = [
  { test: /Có người vừa cập nhật hồ sơ|Hồ sơ vừa thay đổi/i, fix: "Bấm “Tải lại” để xem bản mới nhất rồi thực hiện lại.", kind: "stale" },
  { test: /Bổ sung chứng từ hoặc ghi lý do/i, fix: "Mở tab Chứng từ để thêm tệp, hoặc ghi lý do chưa có chứng từ, rồi gửi lại." },
  { test: /Cần (lý do|ghi lý do)/i, fix: "Nhập lý do rồi thử lại." },
  { test: /Người lập không được tự duyệt/i, fix: "Nhờ một người khác có quyền duyệt xử lý hồ sơ này." },
  { test: /Chỉ người lập/i, fix: "Thao tác này chỉ người lập hồ sơ thực hiện được. Hãy nhờ người lập." },
  { test: /Mã giao dịch\/yêu cầu hoặc hồ sơ nguồn đã tồn tại/i, fix: "Tải lại danh sách và kiểm tra: khoản này có thể đã được ghi. Không ghi thêm lần nữa." },
  { test: /Chưa xác nhận xử lý/i, fix: "Tải lại hồ sơ để biết thao tác đã được ghi chưa, rồi mới thử lại." },
  { test: /Phiên hoặc tài khoản đã thay đổi|Unauthorized/i, fix: "Đăng nhập lại để tiếp tục.", kind: "session" },
  { test: /Chọn tháng hợp lệ/i, fix: "Chọn lại kỳ tra cứu ở đầu trang." },
  { test: /Số tiền phải là VND nguyên dương/i, fix: "Chỉ nhập số nguyên dương, không dùng dấu thập phân hoặc chữ." },
  { test: /Chỉ Kế toán|không có quyền|Forbidden/i, fix: "Tài khoản của bạn không có quyền thao tác này. Liên hệ SUPER_ADMIN nếu bạn cần quyền.", kind: "unauthorized" },
];

export function explainError(error: unknown, fallback = "Chưa xử lý được. Tải lại để kiểm tra."): ExplainedError {
  const message = error instanceof Error && error.message ? error.message : fallback;
  for (const rule of RULES) if (rule.test.test(message)) return { message, fix: rule.fix, kind: rule.kind ?? "generic" };
  return { message, kind: "generic" };
}

/** Single string for places that only have room for text. */
export function errorWithFix(error: unknown, fallback?: string): string {
  const e = explainError(error, fallback);
  return e.fix ? `${e.message} ${e.fix}` : e.message;
}
