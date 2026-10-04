export const STATUS_THRESHOLDS = {
  GPS_ONLINE_THRESHOLD_SECONDS: 5 * 60, // 5 minutes
  GPS_IDLE_THRESHOLD_SECONDS: 15 * 60,  // 15 minutes
};

export type EmployeeStatus = "WORKING" | "IDLE" | "OFFLINE";

export type StatusReason = 
  | "ACTIVE_WITH_RECENT_GPS"
  | "ACTIVE_BUT_NO_RECENT_GPS"
  | "NOT_WORKING"
  | "ENDED_SHIFT"
  | "NO_ACTIVITY";

export interface StatusResult {
  status: EmployeeStatus;
  reason: StatusReason;
  secondsSinceLastGps: number | null;
}

export function calculateEmployeeStatus(
  currentTimeMs: number,
  latestGpsTimeMs: number | null,
  attendanceStartTimeMs: number | null,
  attendanceEndTimeMs: number | null,
  latestServerReceiptTimeMs: number | null = null
): StatusResult {
  if (!attendanceStartTimeMs) {
    return { status: "OFFLINE", reason: "NOT_WORKING", secondsSinceLastGps: null };
  }
  
  if (attendanceEndTimeMs) {
    return { status: "OFFLINE", reason: "ENDED_SHIFT", secondsSinceLastGps: null };
  }
  
  if (!latestGpsTimeMs && !latestServerReceiptTimeMs) {
    return { status: "OFFLINE", reason: "NO_ACTIVITY", secondsSinceLastGps: null };
  }

  // Handle case where GPS timestamp is in the future (e.g. slight clock skew)
  const effectiveTimeMs = latestServerReceiptTimeMs || latestGpsTimeMs!;
  const diffMs = Math.max(0, currentTimeMs - effectiveTimeMs);
  const secondsSinceLastGps = diffMs / 1000;

  if (secondsSinceLastGps <= STATUS_THRESHOLDS.GPS_ONLINE_THRESHOLD_SECONDS) {
    return { status: "WORKING", reason: "ACTIVE_WITH_RECENT_GPS", secondsSinceLastGps };
  }
  
  if (secondsSinceLastGps <= STATUS_THRESHOLDS.GPS_IDLE_THRESHOLD_SECONDS) {
    return { status: "IDLE", reason: "ACTIVE_BUT_NO_RECENT_GPS", secondsSinceLastGps };
  }

  return { status: "OFFLINE", reason: "NO_ACTIVITY", secondsSinceLastGps };
}

export type TrackingStatus = 
  | "LIVE"
  | "RECENT"
  | "STALE"
  | "GPS_STALE_HEARTBEAT_RECENT"
  | "OFFLINE"
  | "NOT_TRACKING"
  | "NOT_STARTED";

export interface DetailedTrackingResult {
  trackingStatus: TrackingStatus;
  statusLabel: string;
  secondsSinceLastGps: number | null;
  isStale: boolean;
}

export function calculateDetailedTrackingStatus(
  currentTimeMs: number,
  latestGpsTimeMs: number | null,
  attendanceStartTimeMs: number | null,
  attendanceEndTimeMs: number | null,
  latestHeartbeatTimeMs: number | null = null,
  latestServerReceiptTimeMs: number | null = null
): DetailedTrackingResult {
  if (!attendanceStartTimeMs) {
    return {
      trackingStatus: "NOT_STARTED",
      statusLabel: "Chưa bắt đầu ca",
      secondsSinceLastGps: null,
      isStale: false,
    };
  }

  if (attendanceEndTimeMs) {
    return {
      trackingStatus: "OFFLINE",
      statusLabel: "Đã kết thúc ca",
      secondsSinceLastGps: null,
      isStale: false,
    };
  }

  if (!latestGpsTimeMs && !latestServerReceiptTimeMs) {
    return {
      trackingStatus: "NOT_TRACKING",
      statusLabel: "Chưa có tín hiệu GPS",
      secondsSinceLastGps: null,
      isStale: true,
    };
  }

  const effectiveTimeMs = latestServerReceiptTimeMs || latestGpsTimeMs!;
  const diffMs = Math.max(0, currentTimeMs - effectiveTimeMs);
  const secondsSinceLastGps = Math.floor(diffMs / 1000);

  let isHeartbeatRecent = false;
  if (latestHeartbeatTimeMs) {
    const hbDiffMs = Math.max(0, currentTimeMs - latestHeartbeatTimeMs);
    isHeartbeatRecent = (hbDiffMs / 1000) <= 180; // 3 minutes threshold to account for network/timer variance
  }

  if (secondsSinceLastGps <= 60) {
    return {
      trackingStatus: "LIVE",
      statusLabel: "Trực tuyến",
      secondsSinceLastGps,
      isStale: false,
    };
  }

  if (secondsSinceLastGps <= 300) {
    return {
      trackingStatus: "RECENT",
      statusLabel: "Vừa cập nhật",
      secondsSinceLastGps,
      isStale: false,
    };
  }

  if (isHeartbeatRecent) {
    return {
      trackingStatus: "GPS_STALE_HEARTBEAT_RECENT",
      statusLabel: "Thiết bị vẫn gửi tín hiệu",
      secondsSinceLastGps,
      isStale: true,
    };
  }

  if (secondsSinceLastGps <= 900) {
    return {
      trackingStatus: "STALE",
      statusLabel: "Tín hiệu cũ",
      secondsSinceLastGps,
      isStale: true,
    };
  }

  return {
    trackingStatus: "OFFLINE",
    statusLabel: "Mất tín hiệu",
    secondsSinceLastGps,
    isStale: true,
  };
}
