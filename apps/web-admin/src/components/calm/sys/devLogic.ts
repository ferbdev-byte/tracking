/** Logic thuần của /dev (SYS-DEV) — di chuyển từ app/dev/page.tsx, không đổi hành vi. */

export interface DevSnapshot {
  deviceId: string;
  receivedAt: string;
  payload: {
    appVersion: string;
    runtimeVersion: string | null;
    updateId: string | null;
    pending: number;
    quarantined: number;
    lastSyncAt: string | null;
    lastErrorStatus: number | null;
    backgroundRunning: boolean;
    taskReceived?: number | null;
    dropped: Record<string, number>;
  };
}

export interface DevOverview {
  uptimeSeconds: number;
  socket: { connectedSockets: number };
  memory: { rssMB: number };
  cron: { lastAutoCheckout: { timestamp: string; status: string; updatedCount: number } | null };
  locationLatency: {
    p50Ms: number | null; p95Ms: number | null; sampleCount: number; clockSkewCount: number;
    byUser?: { userId: string; name: string | null; sampleCount: number; p50Ms: number; p95Ms: number }[];
  };
  metrics: { routes: { routePattern: string; totalRequests: number; errors4xx: number; errors5xx: number; p95: number }[] };
}

/** 4 ô số liệu (SY-134): số thô, "Chưa có mẫu" khi p95 null. */
export function devStats(overview: DevOverview): Array<{ label: string; value: string | number }> {
  return [
    { label: 'Uptime (giây)', value: overview.uptimeSeconds },
    { label: 'Socket', value: overview.socket.connectedSockets },
    { label: 'RAM RSS (MB)', value: overview.memory.rssMB },
    { label: 'GPS p95 (ms)', value: overview.locationLatency.p95Ms ?? 'Chưa có mẫu' },
  ];
}

/** Câu cron đóng ca (SY-135, SY-155): `{status} · {updatedCount} ca · {timestamp}` hoặc "Chưa có kết quả". */
export function cronText(overview: DevOverview): string {
  const c = overview.cron.lastAutoCheckout;
  return c ? `${c.status} · ${c.updatedCount} ca · ${c.timestamp}` : 'Chưa có kết quả';
}

export function gpsLatencyText(overview: DevOverview): string {
  return `Độ trễ GPS: tối đa 1.000 điểm trong 24 giờ; ${overview.locationLatency.sampleCount} mẫu, ${overview.locationLatency.clockSkewCount} mẫu lệch đồng hồ.`;
}

/** B250: một dòng mỗi người, trễ GPS p50/p95 (giây) từ mẫu 24 giờ; máy chủ đã xếp người trễ nhất lên đầu. */
export function userLagRows(overview: DevOverview | null): Array<{ key: string; text: string }> {
  const seconds = (ms: number) => `${Math.round(ms / 1000)} giây`;
  return (overview?.locationLatency.byUser || []).map((u) => ({
    key: u.userId,
    text: `${u.name || 'Chưa rõ tên'}: p50 ${seconds(u.p50Ms)} · p95 ${seconds(u.p95Ms)} (${u.sampleCount} điểm)`,
  }));
}

/** Các route khớp `/location/batch` (SY-136); rỗng → không in gì (giữ nguyên). */
export function locationBatchRows(overview: DevOverview | null): DevOverview['metrics']['routes'] {
  return (overview?.metrics.routes || []).filter((row) => row.routePattern.endsWith('/location/batch'));
}

/** Chuỗi điểm bỏ của một snapshot (SY-140): `REASON: count (xx.x%)` nối " · " hoặc "Không có điểm bỏ trong mẫu". */
export function dropEntries(row: DevSnapshot): Array<{ reason: string; count: number; pct: string | null }> {
  return Object.entries(row.payload.dropped).map(([reason, count]) => ({
    reason,
    count,
    pct: row.payload.taskReceived ? ((100 * count) / row.payload.taskReceived).toFixed(1) : null,
  }));
}

export function dropSummary(row: DevSnapshot): string {
  return (
    dropEntries(row)
      .map((e) => `${e.reason}: ${e.count}${e.pct !== null ? ` (${e.pct}%)` : ''}`)
      .join(' · ') || 'Không có điểm bỏ trong mẫu'
  );
}

export function snapshotLine(row: DevSnapshot): string {
  return `${row.receivedAt} · pending ${row.payload.pending} · cách ly ${row.payload.quarantined} · OTA ${row.payload.updateId || 'embedded'}`;
}

export const DEV_ERROR_LOAD = 'Không đọc được chẩn đoán. Kiểm tra quyền và migration snapshot.';
export const DEV_ERROR_GENERIC = 'Lỗi đọc dữ liệu';
export const DEV_ERROR_HISTORY = 'Không đọc được lịch sử thiết bị.';
