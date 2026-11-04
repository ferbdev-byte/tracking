'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getUserInfo } from '@/lib/auth';
import { devFetch as authFetch } from '@/components/providers/DeveloperAccessProvider';
import { useVisibilityInterval } from '@/hooks/useVisibilityInterval';
import { RotateCcw, CheckCircle2 } from 'lucide-react';
import SystemHealthCharts from '@/components/system-health/SystemHealthCharts';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip } from '@/components/calm/Chip';
import { SysHead } from '@/components/calm/sys/SysHead';
import {
  SYSTEM_HEALTH_FORBIDDEN_MESSAGE,
  buildCacheChartData,
  buildRouteChartData,
  commitLabel,
  dbCardTone,
  formatDateTimeVN,
  formatNumber,
  formatUptime,
  isHighDbLatency,
  isHighRam,
  latencyTone,
  memoryUsedMB,
  type SystemOverviewData,
} from '@/components/calm/sys/systemHealthLogic';
import '@/components/calm/sys/calm-sys.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

function KpiSkeleton() {
  return (
    <div className="sys-sk-stack" aria-hidden="true">
      <div className="sys-sk sys-sk--tall" style={{ width: '60%' }} />
      <div className="sys-sk" style={{ width: '80%' }} />
    </div>
  );
}

export default function SystemHealthPage() {
  const router = useRouter();
  const [data, setData] = useState<SystemOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<{ username: string; role: string } | null>(null);

  // Verify IT role on mount (SY-100): không IT → màn "Quyền truy cập bị giới hạn" + tự chuyển sau 2 s
  useEffect(() => {
    const user = getUserInfo();
    setCurrentUser(user);
    if (!user) {
      router.push('/login');
      return;
    }
    if (user.role !== 'IT') {
      const timer = setTimeout(() => router.push('/'), 2000);
      return () => clearTimeout(timer);
    }
  }, [router]);

  // Fetch overview from backend (SY-102, SY-103, SY-EP-04)
  const fetchOverview = useCallback(async (isProbe = false) => {
    try {
      if (isProbe) setRefreshing(true);
      setError(null);

      const url = `${API_URL}/api/v1/admin/system/overview${isProbe ? '?probe=1' : ''}`;
      const res = await authFetch(url);

      if (!res.ok) {
        if (res.status === 403) {
          throw new Error(SYSTEM_HEALTH_FORBIDDEN_MESSAGE);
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

  // 30s Auto Refresh timer với Page Visibility (tạm dừng khi tab ẩn, chạy ngay khi quay lại)
  useVisibilityInterval(() => fetchOverview(false), 30000, { enabled: autoRefresh });

  // Compute Alert thresholds (SY-105, SY-106)
  const highRam = isHighRam(data);
  const highDb = isHighDbLatency(data);
  const dbTone = dbCardTone(data);
  const routeChartData = buildRouteChartData(data?.metrics?.routes);
  const cacheChartData = buildCacheChartData(data?.caches);
  const memPct = data?.memory?.systemUsagePercent ?? 0;

  if (currentUser && currentUser.role !== 'IT') {
    return (
      <div className="sys-page">
        <div className="sys-page-inner" style={{ maxWidth: 640 }}>
          <StateBlock
            kind="forbidden"
            title="Quyền truy cập bị giới hạn"
            message="Trang Giám sát Sức khỏe Hệ thống chuyên sâu chỉ dành cho tài khoản vai trò IT. Đang chuyển bạn về Bảng điều khiển..."
            actionLabel="Về Bảng điều khiển ngay"
            onAction={() => router.push('/')}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="sys-page">
      <div className="sys-page-inner">
        {/* SY-101…SY-103 */}
        <SysHead
          title="Giám sát hệ thống (System Health)"
          chips={<Chip tone="info">Chỉ dành cho IT</Chip>}
          subtitle="Theo dõi hiệu năng phần cứng, cơ sở dữ liệu, bộ nhớ đệm và lưu lượng thời gian thực"
          actions={
            <>
              <button
                type="button"
                className="calm-btn"
                onClick={() => setAutoRefresh(!autoRefresh)}
                aria-pressed={autoRefresh}
                aria-label={`Tự động làm mới mỗi 30 giây, hiện ${autoRefresh ? 'BẬT' : 'TẮT'}`}
              >
                <span className={`sys-ping${autoRefresh ? '' : ' sys-ping--mute'}`} aria-hidden="true" />
                <span>Tự động làm mới (30s): {autoRefresh ? 'BẬT' : 'TẮT'}</span>
              </button>
              <button
                type="button"
                className="calm-btn calm-btn--primary"
                onClick={() => fetchOverview(true)}
                disabled={refreshing}
                aria-label="Làm mới ngay, đo lại cơ sở dữ liệu"
              >
                <RotateCcw size={16} className={refreshing ? 'sys-spin' : ''} aria-hidden="true" />
                <span>Làm mới ngay</span>
              </button>
            </>
          }
        />

        {/* SY-104: ghi chú + "Cập nhật lúc" (hiện cả mobile) */}
        <div className="sys-note" role="note">
          <span>
            <strong className="sys-strong" style={{ color: 'var(--calm-ink)' }}>Ghi chú hệ thống:</strong> Số liệu đo lường trong RAM sẽ tự động thiết lập lại khi máy chủ khởi động lại; vui lòng đối chiếu cùng thông số Uptime.
          </span>
          <span className="sys-spacer" />
          {data && <span className="sys-mono sys-caption" style={{ fontSize: 13 }}>Cập nhật lúc: {formatDateTimeVN(data.serverTime)}</span>}
        </div>

        {/* SY-105, SY-106, SY-107 */}
        {highRam && (
          <div className="sys-alert" role="alert">
            <span><strong className="sys-alert-title">CẢNH BÁO TÀI NGUYÊN:</strong> Mức sử dụng bộ nhớ hệ thống đang vượt ngưỡng an toàn ({memPct}% &gt; 80%). Có thể cần dọn dẹp hoặc mở rộng tài nguyên máy chủ.</span>
          </div>
        )}
        {highDb && (
          <div className="sys-alert sys-alert--warn" role="alert">
            <span><strong className="sys-alert-title">CẢNH BÁO DATABASE:</strong> Độ trễ kết nối cơ sở dữ liệu đang ở mức cao ({data?.database?.avgLatencyMs}ms &gt; 800ms). Vui lòng kiểm tra kết nối mạng hoặc tải của cụm máy chủ DB.</span>
          </div>
        )}
        {error && (
          <div className="sys-alert" role="alert">
            <span className="sys-alert-title">Không thể tải chỉ số giám sát hệ thống</span>
            <span className="sys-alert-body">{error}</span>
            <button type="button" className="calm-btn calm-btn--sm" onClick={() => fetchOverview(true)} disabled={refreshing}>Thử lại</button>
          </div>
        )}

        {/* SY-108…SY-111: KPI */}
        <section className="sys-kpis" aria-label="Chỉ số chính">
          <div className={`sys-card sys-kpi${dbTone === 'danger' ? ' sys-kpi--danger' : dbTone === 'warn' ? ' sys-kpi--warn' : ''}`}>
            <span className="sys-lbl" style={{ margin: 0 }}>Cơ sở dữ liệu</span>
            {loading ? (
              <KpiSkeleton />
            ) : data?.database ? (
              <>
                <span className={`sys-kpi-n ${dbTone === 'danger' ? 'sys-danger' : dbTone === 'warn' ? 'sys-warn' : 'sys-ok'}`}>{data.database.avgLatencyMs} ms</span>
                <div><Chip tone={data.database.status === 'healthy' ? 'ok' : 'danger'}>{data.database.status}</Chip></div>
                <div className="sys-row sys-caption" style={{ gap: 6 }}>
                  <span>3 Pings:</span>
                  {data.database.pingsMs.map((p, idx) => (
                    <Chip key={idx} tone={latencyTone(p)}>{p}ms</Chip>
                  ))}
                </div>
              </>
            ) : (
              <>
                <span className="sys-kpi-n sys-muted">Chưa đo</span>
                <div className="sys-caption">3 Pings: bấm &quot;Làm mới&quot; để đo</div>
              </>
            )}
          </div>

          <div className={`sys-card sys-kpi${highRam ? ' sys-kpi--danger' : ''}`}>
            <span className="sys-lbl" style={{ margin: 0 }}>Bộ nhớ hệ thống</span>
            {loading ? (
              <KpiSkeleton />
            ) : (
              <>
                <span className={`sys-kpi-n${highRam ? ' sys-danger' : ''}`}>{memPct}%</span>
                <div className="sys-bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, Math.max(0, memPct))}%`, background: highRam ? 'var(--calm-danger-text)' : 'var(--calm-navy)' }} />
                </div>
                <div className="sys-muted">({memoryUsedMB(data)} / {data?.memory?.systemTotalMB ?? 0} MB)</div>
                <div className="sys-caption">Heap: <span className="sys-mono" style={{ fontSize: 12 }}>{data?.memory?.heapUsedMB ?? 0} MB</span> · RSS: <span className="sys-mono" style={{ fontSize: 12 }}>{data?.memory?.rssMB ?? 0} MB</span></div>
              </>
            )}
          </div>

          <div className="sys-card sys-kpi">
            <span className="sys-lbl" style={{ margin: 0 }}>Thời gian chạy (Uptime)</span>
            {loading ? (
              <KpiSkeleton />
            ) : (
              <>
                <span className="sys-kpi-n sys-kpi-n--sm">{formatUptime(data?.uptimeSeconds || 0)}</span>
                <div className="sys-muted">Node <span className="sys-mono">{data?.nodeVersion}</span></div>
                <div className="sys-caption">Commit <span className="sys-code">{commitLabel(data?.commitHash)}</span></div>
              </>
            )}
          </div>

          <div className="sys-card sys-kpi">
            <span className="sys-lbl" style={{ margin: 0 }}>Kết nối thời gian thực</span>
            {loading ? (
              <KpiSkeleton />
            ) : (
              <>
                <span className="sys-kpi-n">{data?.socket?.connectedSockets ?? 0}</span>
                <div className="sys-muted">sockets đang mở</div>
                <div className="sys-caption"><span className="sys-ping" aria-hidden="true" />{data?.socket?.activeLocationStreamingUsers ?? 0} nhân viên đang stream GPS (2m)</div>
              </>
            )}
          </div>
        </section>

        {/* SY-112, SY-113 */}
        <SystemHealthCharts loading={loading} totalRequests={data?.metrics?.totalRequests || 0} routeChartData={routeChartData} cacheChartData={cacheChartData} />

        {/* SY-114…SY-116 */}
        <section className="sys-kpis" aria-label="Ước lượng bảng">
          {[
            { name: 'Dữ liệu Location (Tọa độ)', value: data?.tableEstimates?.location ?? null },
            { name: 'Dữ liệu AuditLog (Nhật ký)', value: data?.tableEstimates?.auditLog ?? null },
            { name: 'Dữ liệu Checkin (Chấm công)', value: data?.tableEstimates?.checkin ?? null },
          ].map((e) => (
            <div key={e.name} className="sys-card sys-kpi" style={{ flex: '1 1 200px' }}>
              <span className="sys-lbl" style={{ margin: 0 }}>{e.name}</span>
              <span className="sys-kpi-n" style={{ fontSize: 20 }}>{loading ? '...' : formatNumber(e.value)}</span>
              <span className="sys-caption">Ước lượng pg_class (cache 5p)</span>
            </div>
          ))}
        </section>

        {/* SY-117: bảng route */}
        <section className="sys-card" aria-labelledby="health-routes-title">
          <div className="sys-card-head">
            <h2 id="health-routes-title" className="sys-card-title">Thống kê Hiệu năng API theo Route</h2>
            <Chip tone="mute">{data?.metrics?.routes?.length || 0} routes</Chip>
          </div>
          <div className="sys-card-note">Giới hạn tối đa 50 routes trong vòng đệm RAM, không lưu tham số nhạy cảm</div>
          <div className="sys-table-wrap">
            <table className="sys-table" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th scope="col">Route Pattern</th>
                  <th scope="col" className="num">Tổng Request</th>
                  <th scope="col" className="num">Lỗi 5xx</th>
                  <th scope="col" className="num">p50 (ms)</th>
                  <th scope="col" className="num">p95 (ms)</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="sys-sk-row">
                      <td><div className="sys-sk" style={{ width: 192 }} /></td>
                      <td className="num"><div className="sys-sk" style={{ width: 64, marginLeft: 'auto' }} /></td>
                      <td className="num"><div className="sys-sk" style={{ width: 48, marginLeft: 'auto' }} /></td>
                      <td className="num"><div className="sys-sk" style={{ width: 56, marginLeft: 'auto' }} /></td>
                      <td className="num"><div className="sys-sk" style={{ width: 56, marginLeft: 'auto' }} /></td>
                    </tr>
                  ))
                ) : (data?.metrics?.routes || []).length === 0 ? (
                  <tr><td colSpan={5} className="sys-cell-empty">Chưa có lưu lượng API nào được ghi nhận</td></tr>
                ) : (
                  data?.metrics?.routes?.map((r, idx) => (
                    <tr key={idx}>
                      <td className="sys-code" style={{ background: 'transparent' }}>{r.routePattern}</td>
                      <td className="num sys-mono">{r.totalRequests.toLocaleString()}</td>
                      <td className="num">{r.errors5xx > 0 ? <Chip tone="danger">{r.errors5xx}</Chip> : <span className="sys-muted">0</span>}</td>
                      <td className="num sys-mono sys-ok">{r.p50} ms</td>
                      <td className="num"><Chip tone={r.p95 > 800 ? 'danger' : r.p95 > 300 ? 'warn' : 'info'}>{r.p95} ms</Chip></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* SY-118: 20 lỗi 5xx gần nhất */}
        <section className="sys-card" aria-labelledby="health-5xx-title">
          <div className="sys-card-head">
            <h2 id="health-5xx-title" className="sys-card-title">20 Lỗi 5xx Gần Nhất (Vòng đệm RAM)</h2>
            <Chip tone={(data?.recent5xxErrors?.length || 0) > 0 ? 'danger' : 'mute'}>{data?.recent5xxErrors?.length || 0} sự kiện</Chip>
          </div>
          <div className="sys-card-note">Message đã được lọc bỏ thông tin nhạy cảm (token, mật khẩu, email, connection string)</div>
          <div className="sys-table-wrap">
            <table className="sys-table" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th scope="col">Thời gian (Giờ VN)</th>
                  <th scope="col">Method</th>
                  <th scope="col">Route Pattern</th>
                  <th scope="col">Mã lỗi</th>
                  <th scope="col">Thông điệp lỗi (Sanitized)</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 2 }).map((_, i) => (
                    <tr key={i} className="sys-sk-row">
                      <td><div className="sys-sk" style={{ width: 112 }} /></td>
                      <td><div className="sys-sk" style={{ width: 48 }} /></td>
                      <td><div className="sys-sk" style={{ width: 144 }} /></td>
                      <td><div className="sys-sk" style={{ width: 40 }} /></td>
                      <td><div className="sys-sk" style={{ width: 256 }} /></td>
                    </tr>
                  ))
                ) : (data?.recent5xxErrors || []).length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="sys-cell-ok">
                        <CheckCircle2 size={24} aria-hidden="true" />
                        <span>Hệ thống hoạt động ổn định, không ghi nhận lỗi 5xx nào trong vòng đệm</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  data?.recent5xxErrors?.map((err, idx) => (
                    <tr key={idx}>
                      <td className="sys-mono sys-nowrap sys-muted">{formatDateTimeVN(err.timestamp)}</td>
                      <td><Chip tone="mute">{err.method}</Chip></td>
                      <td className="sys-code" style={{ background: 'transparent' }}>{err.routePattern}</td>
                      <td><Chip tone="danger">{err.status}</Chip></td>
                      <td className="sys-muted" style={{ fontFamily: 'var(--calm-font-mono)', fontSize: 12, overflowWrap: 'anywhere' }}>{err.message}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
