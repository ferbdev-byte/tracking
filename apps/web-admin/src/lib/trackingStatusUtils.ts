/**
 * Unified Tracking & Attendance Status Utilities
 * Đảm bảo tính nhất quán 100% giữa KPI Strip, danh sách nhân viên,
 * bộ lọc "Cần chú ý", bản đồ và Cảnh báo Trợ lý AI.
 */

export type TrackingCategory = 'CHECKED_IN' | 'LIVE' | 'STALE' | 'OFFLINE';

export interface UnifiedStatusResult {
  category: TrackingCategory;
  trackingStatus: string;
  statusLabel: string;
  badgeClass: string;
  dotColor: string;
  isWorking: boolean;
  isAttention: boolean;
}

/**
 * Kiểm tra xem tài khoản có thuộc nhóm quản trị (ADMIN / SUPER_ADMIN) hay không.
 * Quản trị viên được miễn trừ chấm công và cảnh báo đi trễ/chưa vào ca.
 */
export function isAdminRole(role?: string | null, roleName?: string | null): boolean {
  const r = (role || '').trim().toUpperCase();
  const rn = (roleName || '').trim().toUpperCase();
  return (
    r === 'ADMIN' ||
    r === 'SUPER_ADMIN' ||
    r === 'SUPERADMIN' ||
    rn === 'ADMIN' ||
    rn === 'SUPER ADMIN' ||
    rn === 'SUPERADMIN' ||
    rn.includes('QUẢN TRỊ') ||
    rn.includes('ADMINISTRATOR')
  );
}

/**
 * Tính toán trạng thái đồng bộ cho một nhân viên/marker.
 */
export function getUnifiedEmployeeStatus(
  emp: {
    status?: string;
    role?: string;
    roleName?: string;
    shift?: {
      status?: 'WORKING' | 'ENDED' | 'NOT_STARTED' | string;
      startTime?: string | null;
      endTime?: string | null;
      lastHeartbeatAt?: string | null;
    };
    trackingStatus?: string;
    trackingStatusLabel?: string;
    isLocationStale?: boolean;
    secondsSinceLastGps?: number | null;
    deviceTime?: string | null;
    lastSeen?: string | null;
    lastKnownLocation?: { timestamp?: string; isStale?: boolean } | null;
    allowTrackingWithoutShift?: boolean;
  },
  nowMs: number = Date.now()
): UnifiedStatusResult {
  if (['PRIVACY_PAUSED', 'AFTERNOON_PENDING', 'GPS_PENDING'].includes(emp.trackingStatus || '')) {
    const start = Date.parse(emp.shift?.startTime || '');
    const working = ['WORKING', 'ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(emp.shift?.status || '') && !emp.shift?.endTime && Math.floor((start + 25200000) / 86400000) === Math.floor((nowMs + 25200000) / 86400000);
    return { category: working ? 'CHECKED_IN' : 'OFFLINE', trackingStatus: emp.trackingStatus!, statusLabel: emp.trackingStatus === 'AFTERNOON_PENDING' ? 'Chưa xác nhận làm việc' : emp.trackingStatus === 'GPS_PENDING' ? 'Chờ điểm GPS mới' : 'Tạm dừng để bảo vệ riêng tư', badgeClass: 'badge-offline', dotColor: 'var(--fp-offline)', isWorking: working, isAttention: false };
  }

  const shiftStatus = emp.shift?.status || (emp.status === 'WORKING' ? 'WORKING' : 'NOT_STARTED');
  const isWorking =
    shiftStatus === 'WORKING' ||
    shiftStatus === 'ACTIVE' ||
    shiftStatus === 'ON_BREAK' ||
    shiftStatus === 'OVERTIME' ||
    Boolean(emp.allowTrackingWithoutShift);

  // Phân loại trạng thái khi chưa vào ca / đã kết thúc ca
  if (!isWorking) {
    return {
      category: 'OFFLINE',
      trackingStatus: shiftStatus === 'ENDED' ? 'OFFLINE' : 'NOT_STARTED',
      statusLabel: shiftStatus === 'ENDED' ? 'Đã kết thúc ca' : 'Chưa vào ca',
      badgeClass: 'badge-offline',
      dotColor: 'var(--fp-offline)',
      isWorking: false,
      isAttention: false,
    };
  }

  // Tạm rời ca: không ghi GPS, hiển thị nhãn Tạm rời ca
  if (shiftStatus === 'ON_BREAK') {
    return {
      category: 'LIVE',
      trackingStatus: 'ON_BREAK',
      statusLabel: 'Tạm rời ca',
      badgeClass: 'badge-warning',
      dotColor: '#f59e0b',
      isWorking: true,
      isAttention: false,
    };
  }

  // Xác định thời gian GPS cuối cùng
  const gpsTimeStr =
    emp.lastKnownLocation?.timestamp ||
    emp.deviceTime ||
    emp.lastSeen ||
    null;
  const gpsTimeMs = gpsTimeStr ? new Date(gpsTimeStr).getTime() : null;
  const secondsSinceGps = gpsTimeMs != null && Number.isFinite(gpsTimeMs)
    ? Math.max(0, Math.floor((nowMs - gpsTimeMs) / 1000))
    : emp.secondsSinceLastGps != null && Number.isFinite(emp.secondsSinceLastGps)
      ? Math.max(0, emp.secondsSinceLastGps)
      : null;

  // Kiểm tra heartbeat gần đây (trong 3 phút)
  let isHeartbeatRecent = false;
  if (emp.shift?.lastHeartbeatAt) {
    const hbMs = new Date(emp.shift.lastHeartbeatAt).getTime();
    if (!isNaN(hbMs)) {
      isHeartbeatRecent = Math.max(0, nowMs - hbMs) <= 180 * 1000;
    }
  }

  // Đang vào ca (isWorking === true)
  if (secondsSinceGps == null && !gpsTimeMs) {
    return {
      category: 'STALE',
      trackingStatus: 'NOT_TRACKING',
      statusLabel: 'Chưa có tín hiệu GPS',
      badgeClass: 'badge-nogps',
      dotColor: 'var(--fp-stale)',
      isWorking: true,
      isAttention: true,
    };
  }

  const effectiveSec = secondsSinceGps ?? 999999;

  // Tăng ca: hiển thị nhãn Tăng ca
  if (shiftStatus === 'OVERTIME' && effectiveSec <= 300) {
    return {
      category: 'LIVE',
      trackingStatus: 'OVERTIME',
      statusLabel: 'Tăng ca',
      badgeClass: 'badge-overtime',
      dotColor: '#c084fc',
      isWorking: true,
      isAttention: false,
    };
  }

  // Nếu app đang chạy nền và có tín hiệu trong vòng 5 phút
  if ((emp.status === 'BACKGROUND' || emp.trackingStatus === 'BACKGROUND') && effectiveSec <= 300) {
    return {
      category: 'LIVE',
      trackingStatus: 'BACKGROUND',
      statusLabel: 'Điểm GPS gần nhất',
      badgeClass: 'badge-recent',
      dotColor: '#eab308',
      isWorking: true,
      isAttention: false,
    };
  }

  if (effectiveSec <= 60) {
    return {
      category: 'LIVE',
      trackingStatus: 'LIVE',
      statusLabel: 'GPS mới cập nhật',
      badgeClass: 'badge-live',
      dotColor: 'var(--fp-live)',
      isWorking: true,
      isAttention: false,
    };
  }

  if (effectiveSec <= 300) {
    return {
      category: 'LIVE',
      trackingStatus: 'RECENT',
      statusLabel: 'GPS trong 5 phút gần đây',
      badgeClass: 'badge-recent',
      dotColor: 'var(--fp-recent)',
      isWorking: true,
      isAttention: false,
    };
  }

  if (isHeartbeatRecent) {
    return {
      category: 'STALE',
      trackingStatus: 'GPS_STALE_HEARTBEAT_RECENT',
      statusLabel: 'App còn tín hiệu · GPS cũ',
      badgeClass: 'badge-stale',
      dotColor: 'var(--fp-stale)',
      isWorking: true,
      isAttention: true,
    };
  }

  if (effectiveSec <= 900) {
    return {
      category: 'STALE',
      trackingStatus: 'STALE',
      statusLabel: 'Điểm GPS cũ · chờ cập nhật',
      badgeClass: 'badge-stale',
      dotColor: 'var(--fp-stale)',
      isWorking: true,
      isAttention: true,
    };
  }

  // Quá 15 phút hoặc mất tín hiệu
  return {
    category: 'OFFLINE',
    trackingStatus: 'OFFLINE',
    statusLabel: 'Chưa có cập nhật mới',
    badgeClass: 'badge-offline',
    dotColor: 'var(--fp-offline)',
    isWorking: true,
    isAttention: true,
  };
}

/**
 * Kiểm tra xem nhân viên có thuộc diện "Cần chú ý" (Attention) trên dashboard không:
 * - Đang trong ca mà trễ tín hiệu GPS hoặc mất kết nối
 * - Hoặc có cờ isLocationStale
 */
export function isEmployeeNeedsAttention(emp: any, nowMs: number = Date.now()): boolean {
  const result = getUnifiedEmployeeStatus(emp, nowMs);
  return result.isAttention || emp.isLocationStale === true;
}

/**
 * Lọc nhân viên theo tab filter KPI Strip:
 * - ALL: Tất cả
 * - CHECKED_IN: Đang vào ca (isWorking === true)
 * - LIVE: Đang online (LIVE hoặc RECENT)
 * - STALE: Trễ tín hiệu (STALE hoặc GPS_STALE_HEARTBEAT_RECENT)
 * - OFFLINE: Ngoại tuyến
 */
export function matchesUnifiedFilter(emp: any, filter: string, nowMs: number = Date.now()): boolean {
  if (!filter || filter === 'ALL') return true;
  const status = getUnifiedEmployeeStatus(emp, nowMs);
  if (filter === 'CHECKED_IN') return status.isWorking;
  if (filter === 'LIVE') return status.category === 'LIVE';
  if (filter === 'STALE') return status.category === 'STALE';
  if (filter === 'OFFLINE') return status.category === 'OFFLINE';
  return true;
}
