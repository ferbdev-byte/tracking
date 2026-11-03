import type { ChipTone } from '../Chip';

/** Logic thuần của /system-health (SYS-HLT) — di chuyển từ app/system-health/page.tsx, không đổi ngưỡng / định dạng. */

export interface SystemOverviewData {
  serverTime: string;
  uptimeSeconds: number;
  nodeVersion: string;
  platform: string;
  nodeEnv: string;
  commitHash: string;
  memory: {
    heapUsedMB: number;
    heapTotalMB: number;
    rssMB: number;
    externalMB: number;
    systemTotalMB: number;
    systemFreeMB: number;
    systemUsagePercent: number;
  };
  database: {
    probed: boolean;
    status: 'healthy' | 'degraded' | 'unhealthy';
    pingsMs: number[];
    avgLatencyMs: number;
    error?: string | null;
  } | null;
  tableEstimates: {
    location: number | null;
    auditLog: number | null;
    checkin: number | null;
  };
  socket: {
    connectedSockets: number;
    activeLocationStreamingUsers: number;
  };
  caches: {
    authUserCache: { size: number; maxItems: number; hits: number; misses: number; hitRatio: number };
    permissionCache: { size: number; maxItems: number; hits: number; misses: number; hitRatio: number };
    reportSummaryCache: { size: number; maxItems: number; hits: number; misses: number; hitRatio: number };
  };
  metrics: {
    totalRequests: number;
    total5xxErrors: number;
    routes: Array<{
      routePattern: string;
      totalRequests: number;
      errors5xx: number;
      p50: number;
      p95: number;
    }>;
  };
  recent5xxErrors: Array<{
    timestamp: string;
    method: string;
    routePattern: string;
    status: number;
    message: string;
  }>;
  cron: {
    lastAutoCheckout: {
      timestamp: string;
      updatedCount: number;
      status: string;
      error?: string;
    } | null;
    scheduledTime: string;
  };
}

export const RAM_ALERT_THRESHOLD = 80;
export const DB_ALERT_THRESHOLD_MS = 800;
export const DB_WARN_THRESHOLD_MS = 300;

/** `X ngày Y giờ Z phút S giây` (SY-110). */
export function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / (24 * 3600));
  const h = Math.floor((seconds % (24 * 3600)) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const parts: string[] = [];
  if (d > 0) parts.push(`${d} ngày`);
  if (h > 0 || d > 0) parts.push(`${h} giờ`);
  if (m > 0 || h > 0 || d > 0) parts.push(`${m} phút`);
  parts.push(`${s} giây`);
  return parts.join(' ');
}

export function formatDateTimeVN(iso: string): string {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

/** `Intl.NumberFormat('vi-VN')` hoặc "chưa có ước lượng" (SY-114…116). */
export function formatNumber(num: number | null | undefined): string {
  if (num === null || num === undefined || num < 0) return 'chưa có ước lượng';
  return new Intl.NumberFormat('vi-VN').format(num);
}

export function isHighRam(data: SystemOverviewData | null): boolean {
  return (data?.memory?.systemUsagePercent || 0) > RAM_ALERT_THRESHOLD;
}

export function isHighDbLatency(data: SystemOverviewData | null): boolean {
  return (data?.database?.avgLatencyMs || 0) > DB_ALERT_THRESHOLD_MS;
}

/** Tông theo ngưỡng độ trễ: > 800 đỏ, > 300 hổ phách, còn lại xanh (SY-108, SY-117). */
export function latencyTone(ms: number): ChipTone {
  if (ms > DB_ALERT_THRESHOLD_MS) return 'danger';
  if (ms > DB_WARN_THRESHOLD_MS) return 'warn';
  return 'ok';
}

/** Lớp viền thẻ "Cơ sở dữ liệu" theo ngưỡng. */
export function dbCardTone(data: SystemOverviewData | null): 'danger' | 'warn' | 'none' {
  const ms = data?.database?.avgLatencyMs || 0;
  if (ms > DB_ALERT_THRESHOLD_MS) return 'danger';
  if (ms > DB_WARN_THRESHOLD_MS) return 'warn';
  return 'none';
}

export interface RouteChartDatum { name: string; fullName: string; p50: number; p95: number; requests: number }
export interface CacheChartDatum { name: string; hits: number; misses: number; ratio: string }

/** Top 6 route; nhãn = 18 ký tự cuối nếu dài hơn 20 (SY-112). */
export function buildRouteChartData(routes: SystemOverviewData['metrics']['routes'] | undefined): RouteChartDatum[] {
  return (routes || []).slice(0, 6).map((r) => ({
    name: r.routePattern.length > 20 ? r.routePattern.slice(-18) : r.routePattern,
    fullName: r.routePattern,
    p50: r.p50,
    p95: r.p95,
    requests: r.totalRequests,
  }));
}

/** Hits / Misses cho Auth User · Permissions · Reports (SY-113). */
export function buildCacheChartData(caches: SystemOverviewData['caches'] | undefined): CacheChartDatum[] {
  if (!caches) return [];
  const row = (name: string, c?: { hits: number; misses: number; hitRatio: number }) => ({
    name,
    hits: c?.hits ?? 0,
    misses: c?.misses ?? 0,
    ratio: `${((c?.hitRatio ?? 0) * 100).toFixed(1)}%`,
  });
  return [row('Auth User', caches.authUserCache), row('Permissions', caches.permissionCache), row('Reports', caches.reportSummaryCache)];
}

/** Độ rộng % thanh so với giá trị lớn nhất (tối thiểu 2% để thấy thanh khi > 0). */
export function barWidth(value: number, max: number): string {
  if (!max || value <= 0) return '0%';
  return `${Math.max(2, Math.min(100, (value / max) * 100))}%`;
}

export function memoryUsedMB(data: SystemOverviewData | null): number {
  return Math.round((data?.memory?.systemTotalMB || 0) - (data?.memory?.systemFreeMB || 0));
}

export function commitLabel(commitHash?: string | null): string {
  return commitHash ? commitHash.slice(0, 7) : 'dev';
}

export const SYSTEM_HEALTH_FORBIDDEN_MESSAGE = 'Bạn không có quyền truy cập trang này (Chỉ dành cho vai trò IT).';
