'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RotateCcw } from '@/icons';
import { devFetch, useDeveloperAccess } from '@/components/providers/DeveloperAccessProvider';
import { Chip } from '@/components/calm/Chip';
import { Drawer } from '@/components/calm/Drawer';
import { SysHead } from '@/components/calm/sys/SysHead';
import {
  DEV_ERROR_GENERIC,
  DEV_ERROR_HISTORY,
  DEV_ERROR_LOAD,
  cronText,
  devStats,
  dropEntries,
  gpsLatencyText,
  locationBatchRows,
  userLagRows,
  snapshotLine,
  type DevOverview as Overview,
  type DevSnapshot as Snapshot,
} from '@/components/calm/sys/devLogic';
import '@/components/calm/sys/calm-sys.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function DevPage() {
  const allowed = useDeveloperAccess();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [devices, setDevices] = useState<Snapshot[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [snapshotsOff, setSnapshotsOff] = useState(false);

  // SY-130, SY-EP-06, SY-EP-07: /dev/overview + /dev/devices song song
  const load = useCallback(async (next?: string) => {
    setLoading(true); setError('');
    try {
      const [overviewResponse, devicesResponse] = await Promise.all([
        devFetch(`${API_URL}/api/v1/dev/overview`),
        devFetch(`${API_URL}/api/v1/dev/devices?limit=20${next ? `&cursor=${encodeURIComponent(next)}` : ''}`),
      ]);
      // /dev/devices answers 404 while snapshot storage is off on the server (DEV_SNAPSHOTS_ENABLED): show the overview anyway
      const snapshotsOff = overviewResponse.ok && devicesResponse.status === 404;
      if (!overviewResponse.ok || (!devicesResponse.ok && !snapshotsOff)) throw new Error(DEV_ERROR_LOAD);
      const [info, list] = await Promise.all([overviewResponse.json(), snapshotsOff ? { data: [], nextCursor: null } : devicesResponse.json()]);
      setOverview(info); setDevices(list.data); setCursor(list.nextCursor); setSnapshotsOff(snapshotsOff);
    } catch (err) { setError(err instanceof Error ? err.message : DEV_ERROR_GENERIC); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (allowed) void load(); }, [allowed, load]);

  // SY-138, SY-140, SY-EP-08: lịch sử thiết bị (drawer, thay trang)
  const viewHistory = async (deviceId: string, next?: string) => {
    setError('');
    try {
      const response = await devFetch(`${API_URL}/api/v1/dev/devices/${deviceId}/snapshots?limit=20${next ? `&cursor=${encodeURIComponent(next)}` : ''}`);
      if (!response.ok) throw new Error(DEV_ERROR_HISTORY);
      const body = await response.json(); setSelectedDevice(deviceId); setHistory(body.data); setHistoryCursor(body.nextCursor);
    } catch { setError(DEV_ERROR_HISTORY); }
  };
  const closeHistory = () => { setHistory([]); setHistoryCursor(null); setSelectedDevice(null); };

  // SY-129: trang trả null tới khi cờ developer đúng (không kiểm JWT role)
  if (!allowed) return null;

  const batchRows = locationBatchRows(overview);

  return (
    <div className="sys-page">
      <div className="sys-page-inner">
        {/* SY-130, SY-131 */}
        <SysHead
          title="Dev · Chẩn đoán hệ thống"
          subtitle="Snapshot chỉ từ thiết bị dev, lưu 7 ngày. Socket và API metrics tính từ lúc process khởi động. Lượt xem được ghi audit."
          actions={
            <button
              type="button"
              className="calm-btn calm-btn--primary"
              onClick={() => void load()}
              disabled={loading}
              aria-label="Làm mới: tải tổng quan và danh sách thiết bị song song"
            >
              <RotateCcw size={16} className={loading ? 'sys-spin' : ''} aria-hidden="true" />
              <span>{loading ? 'Đang tải…' : 'Làm mới'}</span>
            </button>
          }
        />

        {/* SY-132, SY-150, SY-151 */}
        <nav aria-label="Liên kết chéo developer" className="sys-row">
          <Link href="/system-health" className="calm-btn">Sức khỏe server</Link>
          <Link href="/sessions" className="calm-btn">Phiên hoạt động</Link>
          <span className="sys-spacer" />
          <Chip tone="mute">Rate limit 120 req/phút/IP · 2 snapshot/phút/user</Chip>
          <Chip tone="mute">Mỗi lượt đọc = 1 dòng audit DEV_VIEW</Chip>
        </nav>

        {/* SY-133 */}
        {error && (
          <div role="alert" className="sys-alert">
            <span className="sys-alert-body sys-alert-title">{error}</span>
            <button type="button" className="calm-btn calm-btn--sm" onClick={() => void load()} disabled={loading}>Thử lại</button>
          </div>
        )}

        {/* SY-134 */}
        {(overview || loading) && (
          <section className="sys-kpis" aria-label="Số liệu nhanh">
            {overview ? (
              devStats(overview).map((s) => (
                <div key={s.label} className="sys-card sys-kpi" style={{ flex: '1 1 180px' }}>
                  <span className="sys-lbl" style={{ margin: 0 }}>{s.label}</span>
                  <span className="sys-kpi-n">{s.value}</span>
                </div>
              ))
            ) : (
              ['Uptime (giây)', 'Socket', 'RAM RSS (MB)', 'GPS p95 (ms)'].map((label) => (
                <div key={label} className="sys-card sys-kpi" style={{ flex: '1 1 180px' }} aria-busy="true">
                  <span className="sys-lbl" style={{ margin: 0 }}>{label}</span>
                  <div className="sys-sk sys-sk--tall" style={{ width: '50%' }} aria-hidden="true" />
                </div>
              ))
            )}
          </section>
        )}

        {/* SY-135, SY-155 */}
        {overview && (
          <section className="sys-card sys-card--pad sys-stack" aria-labelledby="dev-sum-title">
            <h2 id="dev-sum-title" className="sys-card-title">Độ trễ GPS &amp; cron đóng ca</h2>
            <p className="sys-muted" style={{ margin: 0 }}>{gpsLatencyText(overview)} Cron đóng ca: {cronText(overview)}.</p>
            {userLagRows(overview).map((row) => <p key={row.key} className="sys-muted" style={{ margin: 0 }}>{row.text}</p>)}
          </section>
        )}

        {/* SY-136: không in gì khi chưa có lưu lượng (giữ nguyên) */}
        {overview && (
          <section className="sys-card sys-card--pad sys-stack" aria-labelledby="dev-api-title">
            <h2 id="dev-api-title" className="sys-card-title">API /location/batch</h2>
            {batchRows.length > 0 && (
              <ul className="sys-list">
                {batchRows.map((row) => (
                  <li key={row.routePattern}>
                    <span className="sys-code">{row.routePattern}</span>: <span className="sys-mono">{row.totalRequests}</span> request · 4xx: <span className="sys-mono">{row.errors4xx}</span> · 5xx: <span className="sys-mono">{row.errors5xx}</span> · p95 xử lý: <span className="sys-mono">{row.p95}</span> ms
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* SY-137…SY-139, SY-141 */}
        <section className="sys-card" aria-labelledby="dev-devices-title">
          <div className="sys-card-head">
            <h2 id="dev-devices-title" className="sys-card-title">Thiết bị dev</h2>
            <Chip tone="mute">snapshot mới nhất / thiết bị · 7 ngày · 20 / trang</Chip>
            <Chip tone="info">Nguồn: mobile POST /dev/snapshots (≤16 KB, ±15 phút)</Chip>
          </div>
          {!devices.length && (
            <div className="sys-cell-empty">
              {snapshotsOff
                ? 'Máy chủ đang tắt lưu snapshot (DEV_SNAPSHOTS_ENABLED trên Render), nên chưa có thiết bị nào. Các số liệu phía trên vẫn đúng.'
                : 'Chưa có snapshot. Mở modal chẩn đoán trên thiết bị dev để gửi.'}
            </div>
          )}
          <div className="sys-table-wrap">
            <table className="sys-table" style={{ minWidth: 1040 }}>
              <caption className="sys-sr-only">Snapshot mới nhất của thiết bị dev</caption>
              <thead>
                <tr>{['Thiết bị', 'Nhận lúc', 'Chờ / cách ly', 'App / runtime', 'Sync gần nhất', 'Task nền', 'Lỗi HTTP', 'Lịch sử'].map((title) => <th scope="col" key={title}>{title}</th>)}</tr>
              </thead>
              <tbody>
                {devices.map((row) => (
                  <tr key={row.deviceId}>
                    <td className="sys-code" style={{ background: 'transparent' }}>{row.deviceId.slice(0, 8)}</td>
                    <td className="sys-mono sys-nowrap" style={{ fontSize: 13 }}>{new Date(row.receivedAt).toLocaleString('vi-VN')}</td>
                    <td className="sys-mono">{row.payload.pending} / {row.payload.quarantined}</td>
                    <td>{row.payload.appVersion} / <span className="sys-code">{row.payload.runtimeVersion || '—'}</span></td>
                    <td className="sys-mono sys-nowrap" style={{ fontSize: 13 }}>{row.payload.lastSyncAt || '—'}</td>
                    <td><Chip tone={row.payload.backgroundRunning ? 'ok' : 'mute'}>{row.payload.backgroundRunning ? 'Đang chạy' : 'Đã dừng'}</Chip></td>
                    <td>{row.payload.lastErrorStatus ? <Chip tone="danger">{row.payload.lastErrorStatus}</Chip> : <span className="sys-muted">—</span>}</td>
                    <td>
                      <button type="button" className="calm-btn calm-btn--sm" onClick={() => void viewHistory(row.deviceId)} aria-label={`Xem lịch sử thiết bị ${row.deviceId.slice(0, 8)}`}>Xem</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(cursor || devices.length > 0) && (
            <div className="sys-card-foot">
              <span>Thứ tự deviceId tăng dần (con trỏ) · thay thế danh sách, không có &quot;trước&quot;</span>
              <span className="sys-spacer" />
              {cursor && (
                <button type="button" className="calm-btn" disabled={loading} onClick={() => void load(cursor)}>Thiết bị tiếp theo</button>
              )}
            </div>
          )}
        </section>

        {/* SY-140: drawer lịch sử (theo nguyên tắc 3) */}
        <Drawer
          open={!!history.length && !!selectedDevice}
          onClose={closeHistory}
          title={`Lịch sử ${selectedDevice?.slice(0, 8) ?? ''}`}
          closeLabel="Đóng lịch sử thiết bị"
          width={560}
          footer={
            <>
              <span className="sys-caption">% = 100 × count / taskReceived · mới nhất trước · 20 / trang</span>
              <span className="sys-spacer" />
              {historyCursor && selectedDevice && (
                <button type="button" className="calm-btn calm-btn--sm" onClick={() => void viewHistory(selectedDevice, historyCursor)}>Trang lịch sử tiếp theo</button>
              )}
            </>
          }
        >
          <div className="sys-stack">
            <p className="sys-caption" style={{ margin: 0 }}>Điểm bỏ và tỷ lệ tính theo task gần nhất; dữ liệu cũ có thể chỉ có mẫu 20 điểm.</p>
            <ol className="sys-stack" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {history.map((row) => {
                const drops = dropEntries(row);
                return (
                  <li className="sys-kv" key={row.receivedAt}>
                    <span className="sys-mono" style={{ fontSize: 13 }}>{snapshotLine(row)}</span>
                    {drops.length ? (
                      <div className="sys-row" style={{ gap: 6 }}>
                        {drops.map((d) => (
                          <Chip key={d.reason} tone="warn">{d.reason}: {d.count}{d.pct !== null ? ` (${d.pct}%)` : ''}</Chip>
                        ))}
                      </div>
                    ) : (
                      <span className="sys-ok">Không có điểm bỏ trong mẫu</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </Drawer>
      </div>
    </div>
  );
}
