/**
 * Thiết lập › Lưu trữ chứng từ (09/11/2026): the words of the Google Drive section, kept apart from the component so they are
 * tested. The server decides everything; the page only shows its answer.
 */
export type StorageStatus = {
  configured: boolean;
  /** names of the server settings still missing (never their values) */
  missing?: string[];
  connection: {
    status: "ACTIVE" | "REVOKED";
    accountEmail: string | null;
    connectedAt: string;
    connectedByName: string;
    lastError: string | null;
    lastErrorAt: string | null;
  } | null;
  counts: { drive: number; database: number };
};

export const ROOT_FOLDER = "FieldPulse - Chứng từ kế toán";

/** The answer Google's return left in the address (?drive=ok or ?drive=error&code=…), as a message; null when there is none. */
export function callbackMessage(search: string): { ok: boolean; text: string } | null {
  const q = new URLSearchParams(search);
  const drive = q.get("drive");
  if (drive === "ok") return { ok: true, text: `Đã kết nối Google Drive. Từ giờ chứng từ mới tự lưu vào thư mục “${ROOT_FOLDER}” trên Drive của công ty.` };
  if (drive !== "error") return null;
  return { ok: false, text: connectErrorText(q.get("code")) };
}

export function connectErrorText(code: string | null | undefined) {
  switch (code) {
    case "DRIVE_STATE": return "Phiên kết nối đã quá 10 phút hoặc không hợp lệ. Bấm Kết nối Google Drive lại.";
    case "DRIVE_DENIED": return "Bạn chưa bấm Cho phép trên trang Google. Bấm Kết nối Google Drive lại và chọn Cho phép.";
    case "OWNER_ONLY": return "Chỉ chủ công ty đang hoạt động mới kết nối được Google Drive.";
    case "DRIVE_OTHER_ACCOUNT": return "Tài khoản Google vừa chọn khác tài khoản đang giữ chứng từ trên Drive, nên chưa kết nối. Bấm Kết nối Google Drive lại và chọn đúng tài khoản cũ (ghi bên dưới).";
    case "DRIVE_NOT_CONFIGURED": return "Máy chủ chưa bật kết nối Google Drive. Nhờ IT thêm cấu hình Google trên Render.";
    default: return "Chưa kết nối được với Google. Thử lại sau ít phút; nếu vẫn lỗi, nhờ IT kiểm tra cấu hình Google trên máy chủ.";
  }
}

/** The address without the ?drive=… answer (kept: the path and the #luu-tru anchor), so a reload does not show it again. */
export function withoutCallback(pathname: string, search: string, hash: string) {
  const q = new URLSearchParams(search);
  q.delete("drive");
  q.delete("code");
  const rest = q.toString();
  return `${pathname}${rest ? `?${rest}` : ""}${hash}`;
}

/** What IT still has to add on Render before the button works. */
export function setupText(s: StorageStatus) {
  const names = s.missing?.length ? s.missing.join(", ") : "cấu hình Google";
  return `Máy chủ chưa bật kết nối Google Drive. IT cần thêm trên Render: ${names} (xem docs/storage-drive/HUONG-DAN-GOOGLE.md). Trong lúc chờ, chứng từ vẫn lưu an toàn trong database.`;
}

/** One line on where documents are now. */
export function whereText(s: StorageStatus) {
  const c = s.connection;
  if (c?.status === "ACTIVE") return `Chứng từ mới được lưu trên Google Drive${c.accountEmail ? ` (${c.accountEmail})` : ""}, thư mục “${ROOT_FOLDER}”, chia theo năm và tháng.`;
  return "Chứng từ đang lưu trong database của hệ thống. Dung lượng database có hạn: nên kết nối Google Drive của công ty.";
}

export function countsText(s: StorageStatus) {
  const { drive, database } = s.counts;
  return `Trên Google Drive: ${drive.toLocaleString("vi-VN")} tệp · Trong database: ${database.toLocaleString("vi-VN")} tệp`;
}

export const dateTimeLabel = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

/** "Chuyển tệp cũ": the server moves 20 at a time; the page repeats until none are left or nothing moved. */
export function migrateDone(r: { moved: number; left: number }) {
  return r.left === 0 || r.moved === 0;
}
export function migrateText(moved: number, left: number) {
  if (left === 0) return `Đã chuyển ${moved.toLocaleString("vi-VN")} tệp lên Google Drive. Không còn tệp nào trong database.`;
  return `Đã chuyển ${moved.toLocaleString("vi-VN")} tệp. Còn ${left.toLocaleString("vi-VN")} tệp chưa chuyển được: xem lỗi bên dưới rồi bấm lại.`;
}
