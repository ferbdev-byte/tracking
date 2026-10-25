import axios from 'axios';
import { getAuthToken } from './TokenStorage';
import { applyDeveloperUser, getDeveloperAccess, getDeveloperGeneration, registerDeveloperRequest } from './DeveloperAccessState';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
export type DeveloperProbe = 'server' | 'database' | 'js' | 'gps' | 'network' | 'sync';
export interface ProbeResult { capturedAt: string; rows: [string, string][] }
interface Overview {
  uptimeSeconds?: number; memory?: { rssMB?: number; heapUsedMB?: number };
  socket?: { connectedSockets?: number }; metrics?: { total5xxErrors?: number };
  locationLatency?: { p95Ms?: number | null; sampleCount?: number };
  database?: { status?: string; avgLatencyMs?: number };
  cron?: { lastAutoCheckout?: { status?: string } | null };
}
const number = (value: unknown, unit = '') => typeof value === 'number' && Number.isFinite(value) ? `${value}${unit}` : 'Chưa có';

export async function runDeveloperProbe(kind: DeveloperProbe, controller: AbortController): Promise<ProbeResult> {
  const generation = getDeveloperGeneration();
  const ensureAccess = () => {
    if (!getDeveloperAccess() || generation !== getDeveloperGeneration() || controller.signal.aborted) throw new Error('ACCESS_REVOKED');
  };
  ensureAccess();
  const unregister = registerDeveloperRequest(controller);
  try {
    if (kind === 'js') {
      const started = performance.now();
      await new Promise<void>((resolve, reject) => {
        const abort = () => { clearTimeout(timer); reject(new Error('ACCESS_REVOKED')); };
        const timer = setTimeout(() => { controller.signal.removeEventListener('abort', abort); resolve(); }, 100);
        controller.signal.addEventListener('abort', abort, { once: true });
      });
      ensureAccess();
      return { capturedAt: new Date().toISOString(), rows: [['Trễ lịch JS (mẫu 100 ms)', `${Math.max(0, performance.now() - started - 100).toFixed(1)} ms`], ['Phạm vi đo', 'Một mẫu timer, không phải FPS']] };
    }
    const token = await getAuthToken(); ensureAccess();
    if (!token) throw new Error('ACCESS_REVOKED');
    const started = performance.now();
    const { data } = await axios.get<Overview>(`${API_URL}/api/v1/dev/overview${kind === 'database' ? '?probe=1' : ''}`, {
      headers: { Authorization: `Bearer ${token}` }, timeout: 8000, signal: controller.signal,
    });
    ensureAccess();
    if (kind === 'gps' || kind === 'network' || kind === 'sync') {
      const { readDeveloperDeviceProbe } = await import('./DeveloperDeviceProbe');
      ensureAccess();
      const rows = await readDeveloperDeviceProbe(kind);
      ensureAccess();
      return { capturedAt: new Date().toISOString(), rows };
    }
    return { capturedAt: new Date().toISOString(), rows: [
      ['Thời gian request API', `${Math.round(performance.now() - started)} ms`],
      ['Server uptime', number(data.uptimeSeconds, ' s')], ['RAM RSS', number(data.memory?.rssMB, ' MB')],
      ['Heap đang dùng', number(data.memory?.heapUsedMB, ' MB')], ['Kết nối Socket.IO', number(data.socket?.connectedSockets)],
      ['HTTP 5xx đã ghi nhận', number(data.metrics?.total5xxErrors)],
      ['Trễ nhận điểm p95', number(data.locationLatency?.p95Ms, ' ms')], ['Số mẫu độ trễ', number(data.locationLatency?.sampleCount)],
      ['Cron đóng ca gần nhất', data.cron?.lastAutoCheckout?.status === 'success' ? 'Thành công' : data.cron?.lastAutoCheckout?.status === 'error' ? 'Có lỗi' : 'Chưa có'],
      ...(kind === 'database' ? [['DB probe', data.database?.status || 'Chưa có'], ['DB trung bình (3 SELECT 1)', number(data.database?.avgLatencyMs, ' ms')]] as [string, string][] : []),
    ] };
  } catch (error) {
    if (axios.isAxiosError(error) && [401, 403, 404].includes(error.response?.status || 0)) applyDeveloperUser({}, generation);
    throw error;
  } finally { unregister(); }
}
