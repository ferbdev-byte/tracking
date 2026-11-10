/**
 * Logic thuần cho khung Bảng điều khiển Calm (test được, không phụ thuộc React).
 * Không chứa nghiệp vụ theo dõi — nghiệp vụ nằm ở lib/trackingStatusUtils, hooks/useRealtimeTracking.
 */

export type DashboardTab = 'LIST' | 'LOCATION' | 'FEED';

/** Khóa localStorage cũ của panel Hoạt động (DB-012) — vẫn được ghi khi chuyển tab Hoạt động. */
export const ACTIVITY_PANEL_STORAGE_KEY = 'fp.dashboard.activityPanel.v2';

/**
 * `useRealtimeTracking` không lộ mã HTTP; thông điệp lỗi có dạng
 * "Employees fetch failed: 403 Forbidden - …" / "Dashboard fetch failed: 403 …".
 * Chỉ coi là "không có quyền" khi máy chủ thực sự trả 403 (DB-C11); 200 rỗng vẫn là trạng thái rỗng.
 */
export function isForbiddenTrackingError(error: string | null | undefined): boolean {
  if (!error) return false;
  return /fetch failed:\s*403\b/i.test(error);
}

/** Tab kế tiếp khi nhận sự kiện window `toggle-activity-feed` (DB-013: listener giữ, không có nơi phát). */
export function toggleActivityTab(current: DashboardTab): DashboardTab {
  return current === 'FEED' ? 'LIST' : 'FEED';
}

/** Nhãn hiển thị của bộ lọc trạng thái (DB-095, 5 tùy chọn giữ nguyên nhãn). */
export const STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'WORKING', label: 'Đang hoạt động / Trong ca' },
  { value: 'ENDED', label: 'Đã kết thúc ca' },
  { value: 'OFFLINE', label: 'Mất kết nối' },
  { value: 'ATTENTION', label: 'Cần chú ý' },
];

/** Tông màu chip theo trạng thái theo dõi (DB-113, DB-116). */
export type TrackingTone = 'ok' | 'info' | 'warn' | 'danger' | 'mute';
export function trackingTone(status?: string | null): TrackingTone {
  switch (status) {
    case 'LIVE': return 'ok';
    case 'RECENT':
    case 'BACKGROUND':
    case 'OVERTIME': return 'info';
    case 'STALE':
    case 'GPS_STALE_HEARTBEAT_RECENT': return 'warn';
    case 'OFFLINE': return 'danger';
    default: return 'mute';
  }
}

/** Ca đang mở: ACTIVE / ON_BREAK / OVERTIME là trạng thái bảng Attendance mà REST gửi; WORKING đến từ socket START_SHIFT. */
export function isOpenShift(shiftStatus?: string | null): boolean {
  return ['WORKING', 'ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(shiftStatus || '');
}

/**
 * Điều kiện của lựa chọn "Đang hoạt động / Trong ca" ở tab Danh sách (DB-095), dùng chung cho danh sách và cho số
 * "(+N kết quả)" của gợi ý bỏ lọc: điểm GPS còn hoạt động, hoặc ca đang mở, hoặc người được theo dõi không cần ca.
 */
export function matchesWorkingFilter(markerStatus?: string | null, shiftStatus?: string | null, allowTrackingWithoutShift?: boolean | null): boolean {
  return markerStatus === 'WORKING' || markerStatus === 'BACKGROUND' || markerStatus === 'ONLINE' || isOpenShift(shiftStatus) || Boolean(allowTrackingWithoutShift);
}

/**
 * Nhãn khi trạng thái theo dõi không phải một mức tín hiệu (DB-113 dòng danh sách, DB-222 banner ngăn chi tiết):
 * nói đúng lý do theo ca của người đó thay vì luôn ghi "Chưa vào ca". Chữ lấy từ lib/trackingStatusUtils.
 */
export function idleTrackingLabel(trackingStatus?: string | null, shiftStatus?: string | null): string {
  if (trackingStatus === 'ON_BREAK' || shiftStatus === 'ON_BREAK') return 'Tạm rời ca';
  if (shiftStatus === 'ENDED') return 'Đã kết thúc ca';
  if (trackingStatus === 'GPS_PENDING') return 'Chờ điểm GPS mới';
  if (trackingStatus === 'AFTERNOON_PENDING') return 'Chưa xác nhận làm việc';
  if (trackingStatus === 'PRIVACY_PAUSED' && ['ACTIVE', 'WORKING', 'OVERTIME'].includes(shiftStatus || '')) return 'Tạm dừng để bảo vệ riêng tư';
  return 'Chưa vào ca';
}

/**
 * Chip trạng thái ca ở thẻ "Ca làm việc hôm nay" (DB-230). REST gửi trạng thái của bảng Attendance
 * (ACTIVE / ON_BREAK / OVERTIME / ENDED); WORKING đến từ socket START_SHIFT và từ người được theo dõi không cần ca.
 */
export function shiftStatusChip(status?: string | null): { label: string; tone: TrackingTone } {
  switch (status) {
    case 'ACTIVE':
    case 'WORKING': return { label: 'ĐANG LÀM', tone: 'ok' };
    case 'OVERTIME': return { label: 'TĂNG CA', tone: 'info' };
    case 'ON_BREAK': return { label: 'TẠM RỜI CA', tone: 'warn' };
    case 'ENDED': return { label: 'KẾT THÚC', tone: 'mute' };
    default: return { label: 'CHƯA VÀO CA', tone: 'warn' };
  }
}

/** Màu chấm trạng thái: LIVE / RECENT (gồm app chạy nền và tăng ca còn GPS mới) / STALE / còn lại = ngoại tuyến. */
export function trackingDotColor(status?: string | null): string {
  switch (status) {
    case 'LIVE': return 'var(--calm-success-text)';
    case 'RECENT':
    case 'BACKGROUND':
    case 'OVERTIME': return 'var(--calm-navy)';
    case 'STALE': return 'var(--calm-warning-text)';
    default: return 'var(--calm-danger-text)';
  }
}
