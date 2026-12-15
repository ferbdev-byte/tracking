/** Pure helpers for the bank-connection management panel. */
export type ConnectionForm = {
  accountId: string;
  provider: "SEPAY" | "SANDBOX";
  environment: "LIVE" | "SANDBOX";
  last4: string;
  authMode: "HMAC" | "APIKEY";
  shareScope: "ALL" | "HELD";
  /** SePay's own account id (UUID). Optional, but required when several accounts end with the same 4 digits. */
  providerAccountRef: string;
  /** POLLING (default): Tracking asks SePay's API every 30-60 s with the API token. WEBHOOK: SePay pushes to a public URL (fallback, off by default on the server). */
  ingestMode: "POLLING" | "WEBHOOK";
};
export const blankConnection = (): ConnectionForm => ({ accountId: "", provider: "SEPAY", environment: "SANDBOX", last4: "", authMode: "HMAC", shareScope: "HELD", providerAccountRef: "", ingestMode: "POLLING" });

export function validateConnection(f: ConnectionForm, liveEnabled: boolean, webhooksEnabled = false): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.provider === "SEPAY" && f.ingestMode === "WEBHOOK" && !webhooksEnabled) e.ingestMode = "Webhook đang tắt trên máy chủ (chỉ là phương án dự phòng). Dùng đồng bộ định kỳ, không cần webhook.";
  if (!f.accountId) e.accountId = "Chọn tài khoản trong danh mục.";
  if (!/^\d{4}$/.test(f.last4)) e.last4 = "Nhập đúng 4 chữ số cuối của tài khoản.";
  if (f.providerAccountRef && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(f.providerAccountRef.trim()))
    e.providerAccountRef = "Mã tài khoản của SePay phải là UUID (lấy ở API tài khoản ngân hàng), hoặc để trống.";
  if (f.provider === "SEPAY" && f.environment === "LIVE" && !liveEnabled) e.environment = "Kết nối thật đang tắt trên máy chủ. Chỉ tạo được kết nối thử nghiệm.";
  return e;
}

export type ActivateForm = { ownerConfirmed: boolean; evidence: string; webhookSecret: string; apiToken: string };
export function validateActivation(f: ActivateForm, environment: "LIVE" | "SANDBOX" = "SANDBOX", mode: "POLLING" | "WEBHOOK" = "WEBHOOK"): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.ownerConfirmed) e.ownerConfirmed = "Xác nhận rằng chính chủ tài khoản đã tự cấp quyền kết nối.";
  if (f.evidence.trim().length < 10) e.evidence = "Ghi rõ bằng chứng: ai cấp, ngày nào, qua kênh nào (ít nhất 10 ký tự).";
  if (mode === "POLLING" && !f.apiToken.trim()) e.apiToken = "Đồng bộ định kỳ bắt buộc có mã API: Tracking dùng chính mã này để hỏi SePay về giao dịch mới.";
  else if (environment === "LIVE" && !f.apiToken.trim()) e.apiToken = "Kết nối thật bắt buộc có mã API để Tracking xác minh tài khoản và từng giao dịch với nhà cung cấp.";
  // a polling connection has no webhook, so no signing secret exists to validate
  if (mode === "WEBHOOK" && f.webhookSecret && f.webhookSecret.trim().length < 16) e.webhookSecret = "Khóa bí mật tối thiểu 16 ký tự, hoặc để trống để hệ thống tự tạo.";
  return e;
}

/** Plain-language description of how a connection gets its data. */
export const syncModeText = (mode: "POLLING" | "WEBHOOK" | undefined, seconds: number | null | undefined) =>
  mode === "POLLING"
    ? `Đồng bộ định kỳ: Tracking tự hỏi SePay mỗi ${seconds ?? 45} giây (chỉ đọc). Không cần webhook, khóa HMAC hay địa chỉ công khai.`
    : "Webhook (phương án dự phòng): SePay gọi vào địa chỉ công khai của Tracking.";
export const POLLING_ACTIVATED = (seconds: number) => `Đã kích hoạt. Tracking sẽ tự cập nhật giao dịch mỗi khoảng ${seconds} giây; không cần cấu hình webhook.`;

/** What each connection pulls in, said plainly. */
export const SYNCED_DATA = "Tiền vào, tiền ra, mã tham chiếu, thời gian giao dịch, và số dư sau giao dịch nếu ngân hàng báo.";

export const shareScopeText = (scope: "ALL" | "HELD") =>
  scope === "ALL"
    ? "Chia sẻ toàn bộ giao dịch của tài khoản này với bộ phận kế toán."
    : "Giữ kín: không ai thấy giao dịch của tài khoản này, trừ khoản tiền nạp bạn tự xác nhận ghép. Không hiển thị cả số dư.";

export const environmentText = (provider: string, env: "LIVE" | "SANDBOX") =>
  env === "SANDBOX" ? `${provider} · Thử nghiệm (không phải dữ liệu thật)` : `${provider} · Kết nối thật`;

/** Public webhook address the account owner or SUPER_ADMIN pastes at the provider. Must be public HTTPS to work. */
export const webhookUrl = (apiBase: string, connectionId: string) => `${apiBase.replace(/\/$/, "")}/api/v1/bank-webhooks/${connectionId}`;

export const looksPublicHttps = (url: string) => /^https:\/\//i.test(url) && !/\/\/(localhost|127\.|10\.|192\.168\.)/i.test(url);

/** SePay API tokens cannot be restricted ("chưa hỗ trợ phân quyền"): never call them read-only. */
export const TOKEN_WARNING =
  "Mã API của SePay có toàn quyền với tài khoản SePay của bạn (SePay chưa hỗ trợ giới hạn quyền). Tracking chỉ gọi các lệnh đọc (GET), nhưng hãy coi mã này như mật khẩu: lưu mã hóa, không chia sẻ, thu hồi ngay ở SePay nếu nghi bị lộ.";

export const disconnectWarning =
  "Ngắt kết nối sẽ xóa khóa bí mật Tracking đang giữ và ngừng nhận giao dịch mới. Lịch sử đã nhận được giữ nguyên. Chủ tài khoản cũng nên thu hồi quyền ở nhà cung cấp hoặc ngân hàng.";
