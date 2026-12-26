/**
 * Leave requests and overtime on /cham-cong (B116 GĐ3), for staff without the app. Same API and payloads as the app
 * (apps/mobile LeaveScreen: POST /leaves, GET /leaves, POST /leaves/:id/cancel; TrackingScreen: POST /attendance/overtime/start),
 * so a request lands in the same LeaveRequest rows that managers approve on web /leaves and in the app.
 */
import { refusalText } from './chamCong';

/** Same names as the app (LeaveScreen LEAVE_TYPES), most used first. */
export const LEAVE_TYPES: Record<string, string> = { SICK: 'Nghỉ ốm', UNPAID: 'Nghỉ không lương', OTHER: 'Khác' };
/** B247b: the company has no annual leave. Old ANNUAL rows still read "Nghỉ"; the form offers only LEAVE_TYPES. */
export const leaveTypeName = (type: string) => (type === 'ANNUAL' ? 'Nghỉ' : LEAVE_TYPES[type] || type);
export const LEAVE_STATUS: Record<string, string> = { PENDING: 'Chờ duyệt', APPROVED: 'Đã ghi', REJECTED: 'Từ chối', CANCELLED: 'Đã hủy' };

export interface Leave {
  id: string; userId: string; type: string; startDate: string; endDate: string; reason: string; status: string; rejectReason?: string | null;
}

/** GET /leaves returns everyone a manager may see: "Đơn của tôi" keeps the viewer's own (as the app's myLeaves). */
export const myLeaves = (list: Leave[], userId: string) => list.filter(l => l.userId === userId);

const day = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })
    .formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}`;
};
export function leaveSpan(l: Pick<Leave, 'startDate' | 'endDate'>): string {
  const a = day(l.startDate), b = day(l.endDate);
  return a === b ? `Ngày ${a}` : `Từ ${a} đến ${b}`;
}

/** Checked before sending, in the words the app uses. Dates are the date input's YYYY-MM-DD. */
export function leaveFormError(f: { startDate: string; endDate: string; reason: string }): string | null {
  if (!f.startDate || !f.endDate || !f.reason.trim()) return 'Nhập đủ từ ngày, đến ngày và lý do.';
  if (f.endDate < f.startDate) return 'Đến ngày không được trước từ ngày.';
  return null;
}

export function leaveError(status: number | null, action: 'create' | 'cancel'): string {
  if (status === null) return 'Không kết nối được. Kiểm tra mạng rồi thử lại.';
  if (action === 'cancel') {
    if (status === 400) return 'Không hủy được: đơn không còn ở trạng thái Chờ duyệt.';
    if (status === 403) return 'Chỉ hủy được đơn của chính bạn.';
    return 'Chưa hủy được đơn. Thử lại sau ít phút.';
  }
  if (status === 409) return 'Trùng ngày với đơn đang chờ duyệt hoặc đã duyệt.';
  if (status === 400) return 'Kiểm tra lại ngày (đến ngày không trước từ ngày) và lý do.';
  if (status === 403) return 'Tài khoản của bạn chưa được xin nghỉ. Báo quản lý.';
  return 'Chưa gửi được đơn. Thử lại sau ít phút.';
}

/** Overtime refusals: the server's time window ("between 17:00:00 and 17:29:59", or the shift plan's times) in Vietnamese. */
export function overtimeRefusal(body: { error?: string; code?: string } | null): string {
  const error = body?.error || '';
  const window = error.match(/between (\d{1,2}:\d{2})(?::\d{2})? and (\d{1,2}:\d{2})(?::\d{2})?/);
  if (window) return `Chỉ đăng ký tăng ca được từ ${window[1]} đến ${window[2]}.`;
  if (/while shift status is ON_BREAK|end current break/i.test(error)) return 'Bạn đang nghỉ trưa. Bấm Làm tiếp buổi chiều trước.';
  return refusalText(body).replace('Chưa chấm công được', 'Chưa đăng ký tăng ca được');
}
