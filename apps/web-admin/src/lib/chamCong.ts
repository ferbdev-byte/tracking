/**
 * Web punch clock for staff phones (B93, 13/12/2026): an iPhone has no app, so staff punch in and out at /cham-cong.
 * It calls the same attendance API as the mobile app with the same rules (the server checks the time window, dedups by
 * eventId and hides GPS outside work hours). A punch that could not reach the server is kept on the phone with its
 * eventId and press time, so "Gửi lại" sends the very same punch and the server never records it twice.
 */

/** Separate from the admin token (lib/auth TOKEN_KEY): a staff login here never opens the admin screens. */
export const PUNCH_TOKEN_KEY = 'cham_cong_jwt';
export const PENDING_KEY = 'cham_cong_pending';
/** Session name in "Thiết bị đăng nhập". ASCII only: fetch throws on a header value with Vietnamese letters. */
export const DEVICE_LABEL = 'Web cham cong';

export type PunchKind = 'start' | 'end' | 'resume';

export interface PendingPunch {
  kind: PunchKind;
  userId: string;
  eventId: string;
  deviceTime: string;
  latitude: number;
  longitude: number;
  accuracy: number;
}

export const PUNCH_PATH: Record<PunchKind, string> = {
  start: '/api/v1/attendance/start',
  end: '/api/v1/attendance/end',
  resume: '/api/v1/attendance/break/end',
};

export const PUNCH_LABEL: Record<PunchKind, string> = {
  start: 'Vào ca',
  end: 'Ra ca',
  resume: 'Làm tiếp buổi chiều',
};

/** No GPS fix (permission given but no signal): the app sends the same values, and the server shows the punch without a place. */
export const NO_FIX = { latitude: 0, longitude: 0, accuracy: 9999 };

export function punchBody(p: PendingPunch): Record<string, unknown> {
  if (p.kind === 'resume') return { deviceTime: p.deviceTime };
  return { eventId: p.eventId, userId: p.userId, deviceTime: p.deviceTime, latitude: p.latitude, longitude: p.longitude, accuracy: p.accuracy };
}

/** null status = the request never got an answer (no network, timeout). */
export type Outcome = 'done' | 'retry' | 'refused' | 'signed-out';
export function outcomeOf(status: number | null): Outcome {
  if (status === null || status >= 500 || status === 408 || status === 429) return 'retry';
  if (status === 401) return 'signed-out';
  if (status >= 200 && status < 300) return 'done';
  return 'refused';
}

/** The server's refusals in plain words; its Vietnamese messages (time window) are shown as they are. */
export function refusalText(body: { error?: string; code?: string } | null): string {
  const error = body?.error || '';
  if (body?.code === 'ATTENDANCE_START_WINDOW' || body?.code === 'PRIVACY_WINDOW') return error;
  if (/No active shift/i.test(error)) return 'Bạn chưa vào ca nên chưa làm được việc này.';
  if (/not currently on break|No active break/i.test(error)) return 'Ca của bạn không đang nghỉ trưa. Tải lại trang để xem trạng thái mới.';
  if (/expired|already ended/i.test(error)) return 'Ca đã tự đóng lúc hết giờ. Báo quản lý nếu cần sửa giờ.';
  return 'Chưa chấm công được. Báo quản lý kiểm tra giúp.';
}

export interface ShiftNow { status: string; startTime: string; isLate?: boolean }

/** The buttons for the shift as the server sees it: start when none, resume after the lunch pause, end while working. */
export function actionsFor(shift: ShiftNow | null): PunchKind[] {
  if (!shift) return ['start'];
  if (shift.status === 'ON_BREAK') return ['resume', 'end'];
  return ['end'];
}

/** A kept punch belongs to the person who pressed: someone else signing in on the same phone does not send it. */
export function pendingFor(raw: string | null, userId: string): PendingPunch | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as PendingPunch;
    return p && p.userId === userId && p.kind in PUNCH_PATH && typeof p.eventId === 'string' ? p : null;
  } catch {
    return null;
  }
}

/** B121: what the page adds when a shift starts outside the person's work site (the server answers `site`); same words as the
 *  app's outsideSiteMessage. The shift still starts. '' when inside or without a site. */
export function outsideSiteNote(site: { status?: string; name?: string | null; distanceMeters?: number | null } | null | undefined): string {
  if (site?.status !== 'OUTSIDE') return '';
  const name = site.name || 'công trình được giao';
  const m = site.distanceMeters;
  const far = typeof m === 'number' && m > 0
    ? `Bạn đang cách ${name} khoảng ${m >= 1000 ? `${String(Math.round(m / 100) / 10).replace('.', ',')} km` : `${m} m`}.`
    : `Bạn đang ở ngoài ${name}.`;
  return ` ${far} Quản lý sẽ xem lại, bạn cứ làm việc bình thường.`;
}

export function clockText(iso: string): string {
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
}
