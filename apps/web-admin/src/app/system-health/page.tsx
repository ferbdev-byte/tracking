'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { authFetch, getUserInfo } from '@/lib/auth';
import {
  Activity,
  Database,
  Cpu,
  Clock,
  Radio,
  Server,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  HardDrive,
  Layers,
  ShieldAlert,
  Flame,
  Info
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Cell
} from 'recharts';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface SystemOverviewData {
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

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / (24 * 3600));
  const h = Math.floor((seconds % (24 * 3600)) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const parts = [];
  if (d > 0) parts.push(`${d} ngày`);
  if (h > 0 || d > 0) parts.push(`${h} giờ`);
  if (m > 0 || h > 0 || d > 0) parts.push(`${m} phút`);
  parts.push(`${s} giây`);
  return parts.join(' ');
}

function formatDateTimeVN(iso: string): string {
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
      second: '2-digit'
    }).format(d);
  } catch {
    return iso;
  }
}

function formatNumber(num: number | null): string {
  if (num === null || num === undefined || num < 0) return 'chưa có ước lượng';
  return new Intl.NumberFormat('vi-VN').format(num);
}

export default function SystemHealthPage() {
  const router = useRouter();
  const [data, setData] = useState<SystemOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const autoRefreshRef = useRef(autoRefresh);
  autoRefreshRef.current = autoRefresh;

  // Verify IT role on mount
  useEffect(() => {
    const user = getUserInfo();
    if (!user) {
      router.push('/login');
      return;
    }
    if (user.role !== 'IT') {
      router.push('/');
    }
  }, [router]);

  // Fetch overview from backend
  const fetchOverview = useCallback(async (isProbe = false) => {
    try {
      if (isProbe) setRefreshing(true);
      setError(null);

      const url = `${API_URL}/api/v1/admin/system/overview${isProbe ? '?probe=1' : ''}`;
      const res = await authFetch(url);

      if (!res.ok) {
        if (res.status === 403) {
          throw new Error('Bạn không có quyền truy cập trang này (Chỉ dành cho vai trò IT).');
        }
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Yêu cầu thất bại (${res.status})`);
      }

      const json = await res.json();
      setData(json);
    } catch (err: any) {
      console.error('[SystemHealth] Fetch error:', err);
      setError(err.message || 'Không thể tải chỉ số giám sát hệ thống');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial fetch with DB probe=1
  useEffect(() => {
    fetchOverview(true);
  }, [fetchOverview]);

  // 30s Auto Refresh timer (only when enabled and page visible)
  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      if (document.hidden) return; // Pause when tab is hidden
      fetchOverview(false); // Quick update without heavy db ping
    }, 30000);

    return () => clearInterval(interval);
  }, [autoRefresh, fetchOverview]);

  // Compute Alert thresholds
  const isHighRam = (data?.memory.systemUsagePercent || 0) > 80;
  const isHighDbLatency = (data?.database?.avgLatencyMs || 0) > 800;
  const hasServerErrors = (data?.metrics.total5xxErrors || 0) > 0;

  // Chart data 1: Route Latency p50 vs p95 (Top 6 routes)
  const routeChartData = (data?.metrics.routes || []).slice(0, 6).map((r) => ({
    name: r.routePattern.length > 20 ? r.routePattern.slice(-18) : r.routePattern,
    fullName: r.routePattern,
    p50: r.p50,
    p95: r.p95,
    requests: r.totalRequests
  }));

  // Chart data 2: In-Memory Caches Hits vs Misses
  const cacheChartData = data?.caches
    ? [
        {
          name: 'Auth User',
          hits: data.caches.authUserCache.hits,
          misses: data.caches.authUserCache.misses,
          ratio: `${(data.caches.authUserCache.hitRatio * 100).toFixed(1)}%`
        },
        {
          name: 'Permissions',
          hits: data.caches.permissionCache.hits,
          misses: data.caches.permissionCache.misses,
          ratio: `${(data.caches.permissionCache.hitRatio * 100).toFixed(1)}%`
        },
        {
          name: 'Reports',
          hits: data.caches.reportSummaryCache.hits,
          misses: data.caches.reportSummaryCache.misses,
          ratio: `${(data.caches.reportSummaryCache.hitRatio * 100).toFixed(1)}%`
        }
      ]
    : [];

  // Chart data 3: Database 3 Pings
  const dbPingsData = data?.database?.pingsMs
    ? data.database.pingsMs.map((ms, idx) => ({
        ping: `Lần ${idx + 1}`,
        ms: ms >= 0 ? ms : 0
      }))
    : [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 shadow-sm">
              <Activity size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-[var(--fp-text-primary)] tracking-tight">
                  Giám sát hệ thống (System Health)
                </h1>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20 uppercase tracking-wider">
                  Chỉ dành cho IT
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--fp-text-muted)]">
                Theo dõi hiệu năng phần cứng, cơ sở dữ liệu, bộ nhớ đệm và lưu lượng thời gian thực
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          {/* Auto Refresh Toggle */}
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
              autoRefresh
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                : 'bg-[var(--fp-bg-panel)] text-[var(--fp-text-muted)] border-[var(--fp-border)] hover:text-[var(--fp-text-primary)]'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-500'}`} />
            <span>Tự động làm mới (30s): {autoRefresh ? 'BẬT' : 'TẮT'}</span>
          </button>

          {/* Manual Refresh Button (Sends probe=1) */}
          <button
            onClick={() => fetchOverview(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--fp-accent)] text-white hover:opacity-90 transition-all shadow-sm disabled:opacity-50"
          >
            <RotateCcw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>Làm mới ngay</span>
          </button>
        </div>
      </div>

      {/* Info Notice Banner */}
      <div className="p-3.5 rounded-2xl border border-blue-500/20 bg-blue-500/5 flex items-center justify-between gap-3 text-xs text-[var(--fp-text-primary)]">
        <div className="flex items-center gap-2.5">
          <Info size={16} className="text-blue-400 shrink-0" />
          <span>
            <strong className="font-semibold text-blue-400">Ghi chú hệ thống:</strong> Số liệu đo lường trong RAM sẽ tự động thiết lập lại khi máy chủ khởi động lại; vui lòng đối chiếu cùng thông số Uptime.
          </span>
        </div>
        {data && (
          <span className="font-mono text-[11px] text-[var(--fp-text-muted)] shrink-0 hidden md:inline">
            Cập nhật lúc: {formatDateTimeVN(data.serverTime)}
          </span>
        )}
      </div>

      {/* Active Threshold Alert Banners */}
      {isHighRam && (
        <div className="p-4 rounded-2xl border border-red-500/30 bg-red-500/10 flex items-start gap-3 animate-pulse">
          <Flame size={20} className="text-red-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-red-200">
            <strong className="font-bold">CẢNH BÁO TÀI NGUYÊN:</strong> Mức sử dụng bộ nhớ hệ thống đang vượt ngưỡng an toàn ({data?.memory.systemUsagePercent}% &gt; 80%). Có thể cần dọn dẹp hoặc mở rộng tài nguyên máy chủ.
          </div>
        </div>
      )}

      {isHighDbLatency && (
        <div className="p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3">
          <AlertTriangle size={20} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-200">
            <strong className="font-bold">CẢNH BÁO DATABASE:</strong> Độ trễ kết nối cơ sở dữ liệu đang ở mức cao ({data?.database?.avgLatencyMs}ms &gt; 800ms). Vui lòng kiểm tra kết nối mạng hoặc tải của cụm máy chủ DB.
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl border border-red-500/30 bg-red-500/10 flex items-center gap-3 text-red-400 text-xs sm:text-sm">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Database Latency */}
        <div
          className={`p-4 sm:p-5 rounded-2xl border bg-[var(--fp-bg-panel)] shadow-sm transition-all ${
            isHighDbLatency
              ? 'border-red-500/40 bg-red-500/5'
              : (data?.database?.avgLatencyMs || 0) > 300
              ? 'border-amber-500/30'
              : 'border-[var(--fp-border)]'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">
              Cơ sở dữ liệu
            </span>
            <div
              className={`p-2 rounded-xl ${
                data?.database?.status === 'healthy'
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'bg-red-500/10 text-red-400'
              }`}
            >
              <Database size={18} />
            </div>
          </div>
          {loading ? (
            <div className="h-10 bg-[var(--fp-border)]/50 rounded-xl animate-pulse" />
          ) : (
            <div>
              <div className="flex items-baseline gap-2">
                <span
                  className={`text-2xl font-bold font-mono ${
                    isHighDbLatency
                      ? 'text-red-400'
                      : (data?.database?.avgLatencyMs || 0) > 300
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {data?.database ? `${data.database.avgLatencyMs} ms` : 'Chưa đo'}
                </span>
                <span className="text-xs text-[var(--fp-text-muted)]">
                  {data?.database ? `(${data.database.status})` : ''}
                </span>
              </div>
              <div className="mt-2 text-[11px] text-[var(--fp-text-muted)] flex items-center gap-1.5 font-mono">
                <span>3 Pings:</span>
                {data?.database?.pingsMs ? (
                  data.database.pingsMs.map((p, idx) => (
                    <span
                      key={idx}
                      className={`px-1 rounded ${
                        p > 800 ? 'bg-red-500/20 text-red-400' : p > 300 ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/10 text-emerald-400'
                      }`}
                    >
                      {p}ms
                    </span>
                  ))
                ) : (
                  <span>bấm &quot;Làm mới&quot; để đo</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Card 2: Memory Usage */}
        <div
          className={`p-4 sm:p-5 rounded-2xl border bg-[var(--fp-bg-panel)] shadow-sm transition-all ${
            isHighRam ? 'border-red-500/40 bg-red-500/5' : 'border-[var(--fp-border)]'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">
              Bộ nhớ hệ thống
            </span>
            <div className={`p-2 rounded-xl ${isHighRam ? 'bg-red-500/10 text-red-400' : 'bg-blue-500/10 text-blue-400'}`}>
              <Cpu size={18} />
            </div>
          </div>
          {loading ? (
            <div className="h-10 bg-[var(--fp-border)]/50 rounded-xl animate-pulse" />
          ) : (
            <div>
              <div className="flex items-baseline gap-2">
                <span className={`text-2xl font-bold font-mono ${isHighRam ? 'text-red-400' : 'text-[var(--fp-text-primary)]'}`}>
                  {data?.memory.systemUsagePercent}%
                </span>
                <span className="text-xs text-[var(--fp-text-muted)]">
                  ({Math.round((data?.memory.systemTotalMB || 0) - (data?.memory.systemFreeMB || 0))} / {data?.memory.systemTotalMB} MB)
                </span>
              </div>
              <div className="mt-2 text-[11px] text-[var(--fp-text-muted)] flex items-center justify-between font-mono">
                <span>Heap: {data?.memory.heapUsedMB} MB</span>
                <span>RSS: {data?.memory.rssMB} MB</span>
              </div>
            </div>
          )}
        </div>

        {/* Card 3: Uptime & Version */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">
              Thời gian chạy (Uptime)
            </span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
              <Clock size={18} />
            </div>
          </div>
          {loading ? (
            <div className="h-10 bg-[var(--fp-border)]/50 rounded-xl animate-pulse" />
          ) : (
            <div>
              <div className="text-sm sm:text-base font-bold text-[var(--fp-text-primary)] truncate">
                {formatUptime(data?.uptimeSeconds || 0)}
              </div>
              <div className="mt-2 text-[11px] text-[var(--fp-text-muted)] flex items-center justify-between font-mono">
                <span>Node {data?.nodeVersion}</span>
                <span className="px-1.5 py-0.2 rounded bg-[var(--fp-bg-base)] border border-[var(--fp-border)]">
                  {data?.commitHash ? data.commitHash.slice(0, 7) : 'dev'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Card 4: Sockets & Active Users */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">
              Kết nối thời gian thực
            </span>
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
              <Radio size={18} />
            </div>
          </div>
          {loading ? (
            <div className="h-10 bg-[var(--fp-border)]/50 rounded-xl animate-pulse" />
          ) : (
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-[var(--fp-text-primary)]">
                  {data?.socket.connectedSockets}
                </span>
                <span className="text-xs text-[var(--fp-text-muted)]">sockets đang mở</span>
              </div>
              <div className="mt-2 text-[11px] text-[var(--fp-text-muted)] flex items-center gap-1.5 font-mono">
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-ping" />
                <span>{data?.socket.activeLocationStreamingUsers} nhân viên đang stream GPS (2m)</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Visual Charts Section (Recharts) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Chart 1: Latency p50 / p95 for Top Routes */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm flex flex-col lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-sm text-[var(--fp-text-primary)]">
                Độ trễ API Routes (p50 / p95 ms)
              </h3>
              <p className="text-xs text-[var(--fp-text-muted)]">
                So sánh thời gian phản hồi trung vị và phân vị thứ 95 của các route phổ biến
              </p>
            </div>
            <span className="text-xs font-mono text-[var(--fp-text-muted)]">
              Tổng requests: {data?.metrics.totalRequests || 0}
            </span>
          </div>

          <div className="h-64 w-full">
            {loading ? (
              <div className="h-full bg-[var(--fp-border)]/30 rounded-xl animate-pulse" />
            ) : routeChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--fp-text-muted)]">
                Chưa có dữ liệu gọi API để vẽ biểu đồ
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={routeChartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <XAxis
                    dataKey="name"
                    stroke="#888888"
                    fontSize={11}
                    tickLine={false}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                  />
                  <YAxis stroke="#888888" fontSize={11} tickLine={false} unit="ms" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--fp-bg-panel)',
                      borderColor: 'var(--fp-border)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                  <Bar dataKey="p50" name="p50 (Trung vị)" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="p95" name="p95 (95th%)" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 2: In-Memory Caches Hits vs Misses */}
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-sm text-[var(--fp-text-primary)]">
                Hiệu suất Bộ nhớ đệm (Cache)
              </h3>
              <p className="text-xs text-[var(--fp-text-muted)]">
                Số lần trúng (Hits) và trượt (Misses) trong RAM
              </p>
            </div>
            <HardDrive size={18} className="text-[var(--fp-text-muted)]" />
          </div>

          <div className="h-64 w-full">
            {loading ? (
              <div className="h-full bg-[var(--fp-border)]/30 rounded-xl animate-pulse" />
            ) : cacheChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--fp-text-muted)]">
                Chưa có dữ liệu cache
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cacheChartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <XAxis dataKey="name" stroke="#888888" fontSize={11} tickLine={false} />
                  <YAxis stroke="#888888" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--fp-bg-panel)',
                      borderColor: 'var(--fp-border)',
                      borderRadius: '12px',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                  <Bar dataKey="hits" name="Trúng (Hits)" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="misses" name="Trượt (Misses)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Row Estimates and Cron Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Location Row Count */}
        <div className="p-4 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex items-center justify-between">
          <div>
            <span className="text-xs text-[var(--fp-text-muted)] block mb-1">
              Dữ liệu Location (Tọa độ)
            </span>
            <div className="text-lg font-bold font-mono text-[var(--fp-text-primary)]">
              {loading ? '...' : formatNumber(data?.tableEstimates.location ?? null)}
            </div>
            <span className="text-[10px] text-[var(--fp-text-muted)]">Ước lượng pg_class (cache 5p)</span>
          </div>
          <div className="p-3 rounded-xl bg-cyan-500/10 text-cyan-400">
            <Radio size={20} />
          </div>
        </div>

        {/* AuditLog Row Count */}
        <div className="p-4 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex items-center justify-between">
          <div>
            <span className="text-xs text-[var(--fp-text-muted)] block mb-1">
              Dữ liệu AuditLog (Nhật ký)
            </span>
            <div className="text-lg font-bold font-mono text-[var(--fp-text-primary)]">
              {loading ? '...' : formatNumber(data?.tableEstimates.auditLog ?? null)}
            </div>
            <span className="text-[10px] text-[var(--fp-text-muted)]">Ước lượng pg_class (cache 5p)</span>
          </div>
          <div className="p-3 rounded-xl bg-indigo-500/10 text-indigo-400">
            <Layers size={20} />
          </div>
        </div>

        {/* Checkin Row Count */}
        <div className="p-4 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex items-center justify-between">
          <div>
            <span className="text-xs text-[var(--fp-text-muted)] block mb-1">
              Dữ liệu Checkin (Chấm công)
            </span>
            <div className="text-lg font-bold font-mono text-[var(--fp-text-primary)]">
              {loading ? '...' : formatNumber(data?.tableEstimates.checkin ?? null)}
            </div>
            <span className="text-[10px] text-[var(--fp-text-muted)]">Ước lượng pg_class (cache 5p)</span>
          </div>
          <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400">
            <CheckCircle2 size={20} />
          </div>
        </div>
      </div>

      {/* Routes Performance Metrics Table */}
      <div className="rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--fp-border)] flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-[var(--fp-text-primary)]">
              Thống kê Hiệu năng API theo Route
            </h3>
            <p className="text-xs text-[var(--fp-text-muted)]">
              Giới hạn tối đa 50 routes trong vòng đệm RAM, không lưu tham số nhạy cảm
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-[var(--fp-bg-base)] border border-[var(--fp-border)] text-[var(--fp-text-muted)] font-mono">
            {data?.metrics.routes.length || 0} routes
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--fp-bg-base)] text-[var(--fp-text-muted)] uppercase tracking-wider font-semibold border-b border-[var(--fp-border)]">
              <tr>
                <th className="py-3 px-4">Route Pattern</th>
                <th className="py-3 px-4 w-32 text-right">Tổng Request</th>
                <th className="py-3 px-4 w-28 text-right">Lỗi 5xx</th>
                <th className="py-3 px-4 w-28 text-right">p50 (ms)</th>
                <th className="py-3 px-4 w-28 text-right">p95 (ms)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fp-border)]">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3.5 px-4"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-48" /></td>
                    <td className="py-3.5 px-4 text-right"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-16 ml-auto" /></td>
                    <td className="py-3.5 px-4 text-right"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-12 ml-auto" /></td>
                    <td className="py-3.5 px-4 text-right"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-14 ml-auto" /></td>
                    <td className="py-3.5 px-4 text-right"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-14 ml-auto" /></td>
                  </tr>
                ))
              ) : (data?.metrics.routes || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[var(--fp-text-muted)]">
                    Chưa có lưu lượng API nào được ghi nhận
                  </td>
                </tr>
              ) : (
                data?.metrics.routes.map((r, idx) => (
                  <tr key={idx} className="hover:bg-[var(--fp-bg-hover)] transition-colors font-mono">
                    <td className="py-3 px-4 font-semibold text-[var(--fp-text-primary)]">
                      {r.routePattern}
                    </td>
                    <td className="py-3 px-4 text-right text-[var(--fp-text-muted)]">
                      {r.totalRequests.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.errors5xx > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 font-bold border border-red-500/20">
                          {r.errors5xx}
                        </span>
                      ) : (
                        <span className="text-[var(--fp-text-muted)]">0</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right text-emerald-400 font-medium">
                      {r.p50} ms
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-medium ${
                        r.p95 > 800 ? 'text-red-400 font-bold' : r.p95 > 300 ? 'text-amber-400' : 'text-indigo-400'
                      }`}
                    >
                      {r.p95} ms
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 20 Recent 5xx Server Errors */}
      <div className="rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--fp-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert size={18} className="text-red-400" />
            <div>
              <h3 className="font-bold text-sm text-[var(--fp-text-primary)]">
                20 Lỗi 5xx Gần Nhất (Vòng đệm RAM)
              </h3>
              <p className="text-xs text-[var(--fp-text-muted)]">
                Message đã được lọc bỏ thông tin nhạy cảm (token, mật khẩu, email, connection string)
              </p>
            </div>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-red-500/10 text-red-400 font-bold border border-red-500/20">
            {data?.recent5xxErrors.length || 0} sự kiện
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--fp-bg-base)] text-[var(--fp-text-muted)] uppercase tracking-wider font-semibold border-b border-[var(--fp-border)]">
              <tr>
                <th className="py-3 px-4 w-44">Thời gian (Giờ VN)</th>
                <th className="py-3 px-4 w-24">Method</th>
                <th className="py-3 px-4 w-48">Route Pattern</th>
                <th className="py-3 px-4 w-20">Mã lỗi</th>
                <th className="py-3 px-4">Thông điệp lỗi (Sanitized)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--fp-border)]">
              {loading ? (
                Array.from({ length: 2 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="py-3.5 px-4"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-28" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-12" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-36" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-10" /></td>
                    <td className="py-3.5 px-4"><div className="h-4 bg-[var(--fp-border)]/50 rounded w-64" /></td>
                  </tr>
                ))
              ) : (data?.recent5xxErrors || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-emerald-400 font-medium">
                    <div className="flex flex-col items-center gap-1.5">
                      <CheckCircle2 size={24} className="text-emerald-400" />
                      <span>Hệ thống hoạt động ổn định, không ghi nhận lỗi 5xx nào trong vòng đệm</span>
                    </div>
                  </td>
                </tr>
              ) : (
                data?.recent5xxErrors.map((err, idx) => (
                  <tr key={idx} className="hover:bg-[var(--fp-bg-hover)] transition-colors font-mono">
                    <td className="py-3 px-4 text-[var(--fp-text-muted)] whitespace-nowrap">
                      {formatDateTimeVN(err.timestamp)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-[var(--fp-bg-base)] border border-[var(--fp-border)] font-bold text-[var(--fp-text-primary)]">
                        {err.method}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[var(--fp-text-primary)]">
                      {err.routePattern}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 font-bold border border-red-500/20">
                        {err.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-red-400/90 font-mono text-[11px] break-all">
                      {err.message}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
