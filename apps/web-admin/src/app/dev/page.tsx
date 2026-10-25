'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { devFetch, useDeveloperAccess } from '@/components/providers/DeveloperAccessProvider';
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
interface Snapshot {
  deviceId: string; receivedAt: string;
  payload: { appVersion: string; runtimeVersion: string | null; updateId: string | null; pending: number; quarantined: number;
    lastSyncAt: string | null; lastErrorStatus: number | null; backgroundRunning: boolean; taskReceived?: number | null; dropped: Record<string, number> };
}
interface Overview {
  uptimeSeconds: number; socket: { connectedSockets: number };
  memory: { rssMB: number }; cron: { lastAutoCheckout: { timestamp: string; status: string; updatedCount: number } | null };
  locationLatency: { p50Ms: number | null; p95Ms: number | null; sampleCount: number; clockSkewCount: number };
  metrics: { routes: { routePattern: string; totalRequests: number; errors4xx: number; errors5xx: number; p95: number }[] };
}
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
  const load = useCallback(async (next?: string) => {
    setLoading(true); setError('');
    try {
      const [overviewResponse, devicesResponse] = await Promise.all([
        devFetch(`${API_URL}/api/v1/dev/overview`),
        devFetch(`${API_URL}/api/v1/dev/devices?limit=20${next ? `&cursor=${encodeURIComponent(next)}` : ''}`),
      ]);
      if (!overviewResponse.ok || !devicesResponse.ok) throw new Error('Không đọc được chẩn đoán. Kiểm tra quyền và migration snapshot.');
      const [info, list] = await Promise.all([overviewResponse.json(), devicesResponse.json()]);
      setOverview(info); setDevices(list.data); setCursor(list.nextCursor);
    } catch (err) { setError(err instanceof Error ? err.message : 'Lỗi đọc dữ liệu'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (allowed) void load(); }, [allowed, load]);
  const viewHistory = async (deviceId: string, next?: string) => {
    setError('');
    try {
      const response = await devFetch(`${API_URL}/api/v1/dev/devices/${deviceId}/snapshots?limit=20${next ? `&cursor=${encodeURIComponent(next)}` : ''}`);
      if (!response.ok) throw new Error('Không đọc được lịch sử thiết bị.');
      const body = await response.json(); setSelectedDevice(deviceId); setHistory(body.data); setHistoryCursor(body.nextCursor);
    } catch { setError('Không đọc được lịch sử thiết bị.'); }
  };
  if (!allowed) return null;
  return <section className="p-4 md:p-6 space-y-5 overflow-auto">
    <div className="flex items-center justify-between gap-4"><h1 className="text-xl font-semibold">Dev · Chẩn đoán hệ thống</h1>
      <button type="button" onClick={() => void load()} disabled={loading} className="rounded border px-3 py-2 disabled:opacity-50">{loading ? 'Đang tải…' : 'Làm mới'}</button></div>
    <p className="text-sm text-slate-400">Snapshot chỉ từ thiết bị dev, lưu 7 ngày. Socket và API metrics tính từ lúc process khởi động. Lượt xem được ghi audit.</p>
    <nav className="flex gap-4 text-sm"><Link href="/system-health" className="underline">Sức khỏe server</Link><Link href="/sessions" className="underline">Phiên hoạt động</Link></nav>
    {error && <p role="alert" className="text-red-400">{error}</p>}
    {overview && <>
      <dl className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {Object.entries({ 'Uptime (giây)': overview.uptimeSeconds, 'Socket': overview.socket.connectedSockets, 'RAM RSS (MB)': overview.memory.rssMB,
          'GPS p95 (ms)': overview.locationLatency.p95Ms ?? 'Chưa có mẫu' }).map(([label, value]) => <div key={label} className="border rounded p-3"><dt className="text-sm text-slate-400">{label}</dt><dd className="text-xl">{value}</dd></div>)}
      </dl>
      <p className="text-sm">Độ trễ GPS: tối đa 1.000 điểm trong 24 giờ; {overview.locationLatency.sampleCount} mẫu, {overview.locationLatency.clockSkewCount} mẫu lệch đồng hồ. Cron đóng ca: {overview.cron.lastAutoCheckout ? `${overview.cron.lastAutoCheckout.status} · ${overview.cron.lastAutoCheckout.updatedCount} ca · ${overview.cron.lastAutoCheckout.timestamp}` : 'Chưa có kết quả'}.</p>
      <h2 className="font-semibold">API /location/batch</h2>
      {overview.metrics.routes.filter(row => row.routePattern.endsWith('/location/batch')).map(row => <p key={row.routePattern} className="text-sm">{row.totalRequests} request · 4xx: {row.errors4xx} · 5xx: {row.errors5xx} · p95 xử lý: {row.p95} ms</p>)}
    </>}
    <h2 className="font-semibold">Thiết bị dev</h2>
    {!devices.length && <p className="text-sm text-slate-400">Chưa có snapshot. Mở modal chẩn đoán trên thiết bị dev để gửi.</p>}
    <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Snapshot mới nhất của thiết bị dev</caption><thead><tr>{['Thiết bị', 'Nhận lúc', 'Chờ / cách ly', 'App / runtime', 'Sync gần nhất', 'Task nền', 'Lỗi HTTP', 'Lịch sử'].map(title => <th scope="col" key={title} className="text-left p-2 border-b">{title}</th>)}</tr></thead>
      <tbody>{devices.map(row => <tr key={row.deviceId}><td className="p-2">{row.deviceId.slice(0, 8)}</td><td>{new Date(row.receivedAt).toLocaleString('vi-VN')}</td><td>{row.payload.pending} / {row.payload.quarantined}</td><td>{row.payload.appVersion} / {row.payload.runtimeVersion || '—'}</td><td>{row.payload.lastSyncAt || '—'}</td><td>{row.payload.backgroundRunning ? 'Đang chạy' : 'Đã dừng'}</td><td>{row.payload.lastErrorStatus || '—'}</td><td><button type="button" className="underline p-2" onClick={() => void viewHistory(row.deviceId)}>Xem</button></td></tr>)}</tbody></table></div>
    {cursor && <button type="button" disabled={loading} className="border rounded px-3 py-2" onClick={() => void load(cursor)}>Thiết bị tiếp theo</button>}
    {!!history.length && <div className="space-y-2"><h2 className="font-semibold">Lịch sử {selectedDevice?.slice(0, 8)}</h2>
      <p className="text-sm text-slate-400">Điểm bỏ và tỷ lệ tính theo task gần nhất; dữ liệu cũ có thể chỉ có mẫu 20 điểm.</p>
      {history.map(row => <div className="border rounded p-3 text-sm" key={row.receivedAt}><p>{row.receivedAt} · pending {row.payload.pending} · cách ly {row.payload.quarantined} · OTA {row.payload.updateId || 'embedded'}</p><p>{Object.entries(row.payload.dropped).map(([reason, count]) => `${reason}: ${count}${row.payload.taskReceived ? ` (${(100 * count / row.payload.taskReceived).toFixed(1)}%)` : ''}`).join(' · ') || 'Không có điểm bỏ trong mẫu'}</p></div>)}
      {historyCursor && selectedDevice && <button type="button" onClick={() => void viewHistory(selectedDevice, historyCursor)} className="underline">Trang lịch sử tiếp theo</button>}
    </div>}
  </section>;
}
