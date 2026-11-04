/** Pure helpers for the live cash-flow screen. The key rule lives here: never claim a live feed that was not verified. */
export type Alert = { code: string; level: "WARN" | "ERROR"; message: string };
/** How the connection gets its data and how its last pass went (facts from the server only). */
export type SyncInfo = {
  mode: "POLLING" | "WEBHOOK"; intervalSeconds: number | null; lastSuccessAt: string | null; lastAttemptAt: string | null;
  nextAttemptAt: string | null; status: "NEVER" | "OK" | "FAILED"; failuresInARow: number; lastFound: number;
};
export type Health = { state: string; live: boolean; sandbox: boolean; verified: boolean; alerts: Alert[]; sync?: SyncInfo };
export type Connection = {
  id: string; accountName: string; provider: string; environment: "LIVE" | "SANDBOX"; status: string; shareScope: "ALL" | "HELD";
  lastEventAt: string | null; lastSyncAt: string | null; unverifiedLines?: number; accountId?: string; ingestMode?: "POLLING" | "WEBHOOK"; health: Health;
};

/**
 * "Last updated" and "sync status" for the dashboard. For polling the last SUCCESSFUL pass is the freshness (a failed pass never
 * refreshes it); a failing connection says so and when it retries. Never claims freshness that the server did not report.
 */
export function syncSummary(c: Connection, now = Date.now()): { updated: string; status: string; tone: "ok" | "warn" | "error" | "muted" } {
  const s = c.health.sync;
  if (!s || s.mode !== "POLLING") return { updated: ago(c.lastEventAt, now), status: c.lastSyncAt ? `Đồng bộ bù gần nhất: ${ago(c.lastSyncAt, now)}` : "Webhook: chưa đồng bộ bù", tone: "muted" };
  if (c.status === "PAUSED") return { updated: ago(s.lastSuccessAt, now), status: "Tạm dừng, không cập nhật", tone: "warn" };
  if (c.status !== "ACTIVE") return { updated: "chưa có", status: "Chưa đồng bộ", tone: "muted" };
  if (s.status === "FAILED") {
    const wait = s.nextAttemptAt ? Math.max(0, Math.round((new Date(s.nextAttemptAt).getTime() - now) / 1000)) : null;
    const retry = wait === null ? "" : wait < 90 ? ` · tự thử lại sau ${wait} giây` : ` · tự thử lại sau ${Math.round(wait / 60)} phút`;
    return { updated: ago(s.lastSuccessAt, now), status: `Lỗi đồng bộ (${s.failuresInARow || 1} lần liên tiếp)${retry}`, tone: "error" };
  }
  if (s.status === "NEVER" || !s.lastSuccessAt) return { updated: "chưa có", status: "Đang chờ lần đồng bộ đầu tiên", tone: "muted" };
  const stale = c.health.alerts.some((a) => a.code === "POLL_STALE");
  return { updated: ago(s.lastSuccessAt, now), status: stale ? "Đồng bộ chậm trễ" : `Đang đồng bộ tự động mỗi ${s.intervalSeconds ?? 45} giây`, tone: stale ? "error" : "ok" };
}

/** The one place that decides what the UI may call a connection. "Đồng bộ trực tiếp" only when verified, granted, active and error-free. */
export function connectionLabel(c: Connection): { text: string; tone: "ok" | "warn" | "error" | "muted" } {
  if (c.status === "PENDING_OWNER_GRANT") return { text: "Chưa kết nối: chờ chủ tài khoản cấp quyền", tone: "muted" };
  if (c.status === "PAUSED") return { text: "Đang tạm dừng", tone: "warn" };
  if (c.status === "REVOKED") return { text: "Đã thu hồi", tone: "muted" };
  if (c.environment === "SANDBOX") return { text: "Thử nghiệm: không phải dữ liệu ngân hàng thật", tone: "warn" };
  if (!c.health.verified) return { text: "Chưa xác minh với ngân hàng: giao dịch nhận được chưa được coi là thật", tone: "warn" };
  if (c.health.state === "DEGRADED") return { text: "Kết nối gặp sự cố: dữ liệu có thể thiếu", tone: "error" };
  if (c.health.live) return { text: "Đồng bộ trực tiếp", tone: "ok" };
  return { text: "Chưa xác định tình trạng", tone: "muted" };
}

/** True when at least one connection may honestly be described as a live feed. */
export const anyLive = (list: Connection[]) => list.some((c) => connectionLabel(c).text === "Đồng bộ trực tiếp");

export const ago = (iso: string | null, now = Date.now()) => {
  if (!iso) return "chưa có";
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  if (m < 48 * 60) return `${Math.round(m / 60)} giờ trước`;
  return `${Math.round(m / 1440)} ngày trước`;
};

export const evidenceLabels: Record<string, string> = {
  SAME_BANK_REFERENCE: "Cùng mã tham chiếu của ngân hàng",
  SAME_AMOUNT: "Cùng số tiền",
  CLOSE_IN_TIME: "Gần nhau về thời gian",
  SAME_DAY: "Cùng ngày",
};
