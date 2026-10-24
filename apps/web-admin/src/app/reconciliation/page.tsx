'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight, Calendar as CalendarIcon, FileText, Filter, ChevronRight as ArrowRight, Users, CheckSquare, AlertCircle, FileSpreadsheet } from 'lucide-react';
import { authFetch } from '../../lib/auth';
import { getTodayDateStringGMT7 } from '../../lib/dateUtils';
import TimesheetExportModal from '../../components/TimesheetExportModal';
import TiltCard from '../../components/ui/TiltCard';
import { useGSAP, animateTableRows } from '../../lib/motion';
import { useRef } from 'react';
import { EmptyState } from '../../components/ui/EmptyState3D';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface ReconciliationRow {
  id: string;
  username: string;
  shiftStart: string | null;
  shiftEnd: string | null;
  checkinCount: number;
  firstCheckin: string | null;
  lastCheckin: string | null;
}

function getHistoricalStatus(row: ReconciliationRow): string {
  if (!row.shiftStart && row.checkinCount === 0) return 'Chưa bắt đầu';
  if (row.shiftStart && row.shiftEnd) return 'Đã kết thúc';
  if (row.shiftStart && !row.shiftEnd) return 'Đang làm việc';
  return 'Chỉ Check-in';
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'Đang làm việc': return 'badge-live';
    case 'Đã kết thúc':   return 'badge-recent';
    case 'Chỉ Check-in':  return 'badge-stale';
    default:              return 'badge-nogps';
  }
}

// ─── Skeleton Row ────────────────────────────────────
function SkeletonRow() {
  return (
    <tr>
      {[1, 2, 3, 4, 5].map(i => (
        <td key={i} className="px-5 py-3 border-b border-[var(--fp-border)]">
          <div className="h-4 rounded animate-fp-shimmer bg-[var(--fp-bg-card)]" style={{ width: `${60 + i * 10}%` }} />
        </td>
      ))}
    </tr>
  );
}

export default function ReconciliationPage() {
  const [date, setDate] = useState(() => getTodayDateStringGMT7());
  const [data, setData] = useState<ReconciliationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const fetchReconciliation = async (targetDate: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`${API_URL}/api/v1/admin/reconciliation?date=${targetDate}`);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`[${res.status}] ${text || res.statusText}`);
      }
      setData(await res.json());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lỗi không xác định');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchReconciliation(date); }, [date]);

  const handleDateChange = (daysOffset: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + daysOffset);
    setDate(d.toISOString().split('T')[0]);
  };

  const filteredData = data.filter(row => {
    const q = searchQuery.toLowerCase();
    if (q && !row.username.toLowerCase().includes(q) && !row.id.toLowerCase().includes(q)) return false;
    if (statusFilter !== 'ALL' && getHistoricalStatus(row) !== statusFilter) return false;
    return true;
  });

  const totalEmployees = data.length;
  const worked = data.filter(r => r.shiftStart || r.checkinCount > 0).length;
  const noActivity = totalEmployees - worked;
  const totalCheckins = data.reduce((sum, r) => sum + r.checkinCount, 0);

  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const hasAnimatedRowsRef = useRef(false);

  useGSAP(() => {
    if (!loading && filteredData.length > 0 && !hasAnimatedRowsRef.current && tbodyRef.current) {
      hasAnimatedRowsRef.current = true;
      const rows = tbodyRef.current.querySelectorAll('tr:nth-child(-n+12)');
      if (rows.length > 0) {
        animateTableRows(rows);
      }
    }
  }, { scope: tbodyRef, dependencies: [loading, filteredData.length > 0] });

  return (
    <div className="flex flex-col h-full bg-[var(--fp-bg-base)] overflow-hidden relative">
      {/* ── Background Glow ── */}
      <div className="absolute top-[-100px] right-[-100px] w-[300px] h-[300px] rounded-full bg-[var(--fp-accent)]/10 blur-[120px] pointer-events-none" />

      {/* ── Page Header ── */}
      <header className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 border-b border-[var(--fp-border)] bg-[var(--fp-bg-panel)]/80 backdrop-blur-md relative z-10">
        <div>
          <h1 className="text-base font-black tracking-tight text-[var(--fp-text-primary)]">
            Đối soát &amp; Chấm công
          </h1>
          <p className="text-[10px] font-bold uppercase tracking-widest mt-0.5 text-[var(--fp-text-muted)]">
            Reconciliation Report
          </p>
        </div>

        {/* Date Navigator & Actions */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all"
          >
            <FileSpreadsheet size={15} />
            <span>Xuất bảng công</span>
          </button>

          <div className="flex items-center rounded-lg overflow-hidden border border-[var(--fp-border)] bg-[var(--fp-bg-card)]">
            <button
              onClick={() => handleDateChange(-1)}
              aria-label="Ngày trước"
              className="p-2.5 text-[var(--fp-text-muted)] hover:bg-[var(--fp-bg-elevated)] transition-colors"
            >
              <ChevronLeft size={16} strokeWidth={2.5} aria-hidden="true" />
            </button>

            <div className="flex items-center px-3 gap-2 border-x border-[var(--fp-border)] min-w-[150px]">
              <CalendarIcon size={14} className="text-[var(--fp-text-muted)]" aria-hidden="true" />
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="bg-transparent text-[13px] font-bold outline-none cursor-pointer text-[var(--fp-text-primary)] w-full"
                style={{ colorScheme: 'dark' }}
                aria-label="Chọn ngày"
              />
            </div>

            <button
              onClick={() => setDate(getTodayDateStringGMT7())}
              className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--fp-accent)] hover:bg-[var(--fp-accent-subtle)] transition-colors"
            >
              Hôm nay
            </button>

            <button
              onClick={() => handleDateChange(1)}
              aria-label="Ngày tiếp theo"
              className="p-2.5 text-[var(--fp-text-muted)] border-l border-[var(--fp-border)] hover:bg-[var(--fp-bg-elevated)] transition-colors"
            >
              <ChevronRight size={16} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Content Area ── */}
      <div className="flex-1 overflow-auto p-5 flex flex-col gap-4">
        {/* ── Error State ── */}
        {error && (
          <div
            className="flex items-start gap-3 p-4 rounded-lg animate-fp-fade-up bg-[var(--fp-offline-bg)] border border-[rgba(239,68,68,0.2)]"
            role="alert"
          >
            <AlertCircle size={18} className="text-[var(--fp-offline)] flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-red-400">Lỗi tải dữ liệu</p>
              <p className="text-xs mt-1 text-[var(--fp-text-muted)]">{error}</p>
            </div>
            <button
              onClick={() => fetchReconciliation(date)}
              className="text-[11px] font-bold uppercase tracking-wide px-3 py-1.5 rounded bg-[var(--fp-offline-bg)] text-[var(--fp-offline)] border border-[rgba(239,68,68,0.3)] hover:bg-[rgba(239,68,68,0.15)] transition-colors"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* ── KPI Cards (Bento) with 3D Tilt ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0 relative z-10 animate-fp-fade-up">
          <TiltCard maxTilt={5} className="rounded-2xl">
            <div className="bg-[var(--fp-bg-panel)]/80 backdrop-blur-md border border-[var(--fp-border)] p-5 rounded-2xl flex flex-col gap-3 shadow-[var(--fp-shadow-float)] transition hover:bg-[var(--fp-bg-hover)] cursor-pointer group h-full">
              <div className="flex items-center justify-between text-[var(--fp-text-muted)]">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--fp-text-secondary)]">Tổng nhân sự</span>
                <div className="p-1.5 rounded-lg bg-[var(--fp-bg-elevated)] text-[var(--fp-text-muted)] group-hover:text-[var(--fp-text-primary)] transition-colors">
                  <Users size={16} aria-hidden="true" />
                </div>
              </div>
              {loading ? <div className="h-8 w-12 rounded animate-fp-shimmer bg-[var(--fp-bg-card)]" /> : (
                <p className="text-3xl font-black tabular-nums text-[var(--fp-text-primary)]">{totalEmployees}</p>
              )}
            </div>
          </TiltCard>

          <TiltCard maxTilt={5} className="rounded-2xl">
            <div className="bg-[var(--fp-bg-panel)]/80 backdrop-blur-md border border-[var(--fp-border)] p-5 rounded-2xl flex flex-col gap-3 shadow-[var(--fp-shadow-float)] transition hover:bg-[var(--fp-bg-hover)] cursor-pointer group h-full">
              <div className="flex items-center justify-between text-[var(--fp-live)]">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--fp-text-secondary)]">Hoạt động</span>
                <div className="p-1.5 rounded-lg bg-[var(--fp-live)]/10 text-[var(--fp-live)] ring-1 ring-[var(--fp-live)]/20 group-hover:bg-[var(--fp-live)]/20 transition-colors">
                  <CheckSquare size={16} aria-hidden="true" />
                </div>
              </div>
              {loading ? <div className="h-8 w-12 rounded animate-fp-shimmer bg-[var(--fp-bg-card)]" /> : (
                <p className="text-3xl font-black tabular-nums text-[var(--fp-live)]">{worked}</p>
              )}
            </div>
          </TiltCard>

          <TiltCard maxTilt={5} glowColor={noActivity > 0 ? 'rgba(239,68,68,0.18)' : undefined} className="rounded-2xl">
            <div className="bg-[var(--fp-bg-panel)]/80 backdrop-blur-md border border-[var(--fp-border)] p-5 rounded-2xl flex flex-col gap-3 shadow-[var(--fp-shadow-float)] transition hover:bg-[var(--fp-bg-hover)] cursor-pointer group h-full">
              <div className="flex items-center justify-between text-[var(--fp-offline)]">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--fp-text-secondary)]">Không HĐ</span>
                <div className="p-1.5 rounded-lg bg-[var(--fp-offline)]/10 text-[var(--fp-offline)] ring-1 ring-[var(--fp-offline)]/20 group-hover:bg-[var(--fp-offline)]/20 transition-colors">
                  <AlertCircle size={16} aria-hidden="true" />
                </div>
              </div>
              {loading ? <div className="h-8 w-12 rounded animate-fp-shimmer bg-[var(--fp-bg-card)]" /> : (
                <p className="text-3xl font-black tabular-nums text-[var(--fp-offline)]">{noActivity}</p>
              )}
            </div>
          </TiltCard>

          <TiltCard maxTilt={5} className="rounded-2xl">
            <div className="bg-[var(--fp-bg-panel)]/80 backdrop-blur-md border border-[var(--fp-border)] p-5 rounded-2xl flex flex-col gap-3 shadow-[var(--fp-shadow-float)] transition hover:bg-[var(--fp-bg-hover)] cursor-pointer group h-full">
              <div className="flex items-center justify-between text-[var(--fp-accent)]">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--fp-text-secondary)]">Lượt Check-in</span>
                <div className="p-1.5 rounded-lg bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] ring-1 ring-[var(--fp-accent)]/20 group-hover:bg-[var(--fp-accent)]/20 transition-colors">
                  <FileText size={16} aria-hidden="true" />
                </div>
              </div>
              {loading ? <div className="h-8 w-12 rounded animate-fp-shimmer bg-[var(--fp-bg-card)]" /> : (
                <p className="text-3xl font-black tabular-nums text-[var(--fp-accent)]">{totalCheckins}</p>
              )}
            </div>
          </TiltCard>
        </div>

        {/* ── Data Table ── */}
        <div className="flex-1 flex flex-col min-h-0 rounded-2xl overflow-hidden bg-[var(--fp-bg-panel)]/90 backdrop-blur-md border border-[var(--fp-border)] shadow-[var(--fp-shadow-float)] relative z-10 animate-fp-fade-up" style={{ animationDelay: '0.1s' }}>
          {/* Table Toolbar */}
          <div className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0 border-b border-[var(--fp-border)] bg-[var(--fp-bg-panel)]/50">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--fp-text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  placeholder="Tìm nhân viên..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="fp-input w-full !pl-8"
                  aria-label="Tìm kiếm nhân viên"
                />
              </div>

              <div className="relative">
                <Filter
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--fp-text-muted)] pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="fp-input !pl-8 !pr-3"
                  aria-label="Lọc theo trạng thái"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="Đang làm việc">Đang làm việc</option>
                  <option value="Đã kết thúc">Đã kết thúc</option>
                  <option value="Chưa bắt đầu">Chưa bắt đầu</option>
                  <option value="Chỉ Check-in">Chỉ Check-in</option>
                </select>
              </div>
            </div>

            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--fp-text-muted)]">
              {loading ? '—' : filteredData.length} bản ghi
            </span>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[var(--fp-bg-card)] shadow-[0_1px_4px_rgba(0,0,0,0.5)]">
                <tr>
                  {['Nhân sự', 'Trạng thái', 'Ca làm việc', 'Check-in', 'Hành động'].map((col, i) => (
                    <th
                      key={col}
                      className={`px-5 py-3 text-[10px] uppercase tracking-widest font-bold whitespace-nowrap text-[var(--fp-text-muted)] border-b border-[var(--fp-border)] ${i === 3 ? 'text-center' : i === 4 ? 'text-right' : ''}`}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody ref={tbodyRef}>
                {loading ? (
                  Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)
                ) : filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center border-b border-[var(--fp-border)]">
                      <EmptyState
                        illustration="/illustrations/SpaceCrate-Metal-H-L-Stone100.svg"
                        illustrationHeight={140}
                        title="Không có dữ liệu đối soát"
                        description={searchQuery || statusFilter !== 'ALL' 
                          ? "Không tìm thấy nhân viên nào khớp với bộ lọc hiện tại."
                          : "Chưa có dữ liệu hoạt động làm việc hoặc check-in trong ngày đã chọn."}
                        action={
                          (searchQuery || statusFilter !== 'ALL') ? (
                            <button
                              type="button"
                              onClick={() => { setSearchQuery(''); setStatusFilter('ALL'); }}
                              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--fp-accent-orange,#fa5d19)] text-white hover:opacity-90 transition-opacity"
                            >
                              Xóa bộ lọc
                            </button>
                          ) : undefined
                        }
                      />
                    </td>
                  </tr>
                ) : filteredData.map((row) => {
                  const statusStr = getHistoricalStatus(row);
                  const badgeClass = getStatusBadgeClass(statusStr);
                  return (
                    <tr
                      key={row.id}
                      className="group border-b border-[var(--fp-border)] hover:bg-[rgba(255,255,255,0.03)] transition-all border-l-2 border-l-transparent hover:border-l-[var(--fp-accent)]"
                    >
                      {/* Employee */}
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-bold shrink-0 shadow-sm border border-[rgba(255,255,255,0.1)]"
                            style={{ background: 'linear-gradient(135deg, var(--fp-bg-elevated) 0%, var(--fp-accent) 100%)' }}
                          >
                            {row.username.substring(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold truncate text-[var(--fp-text-primary)]">{row.username}</p>
                            <p className="text-[10px] font-mono mt-0.5 text-[var(--fp-text-muted)]">{row.id.substring(0, 8)}</p>
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-5 py-3">
                        <span className={`${badgeClass} inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider`}>
                          {statusStr}
                        </span>
                      </td>

                      {/* Shift */}
                      <td className="px-5 py-3">
                        <span className="text-xs font-mono text-[var(--fp-text-secondary)] flex gap-1.5 items-center">
                          <span>{row.shiftStart ? new Date(row.shiftStart).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '—'}</span>
                          <span className="text-[var(--fp-border-strong)]">→</span>
                          <span style={{ color: row.shiftStart && !row.shiftEnd ? 'var(--fp-live)' : undefined }}>
                            {row.shiftEnd
                              ? new Date(row.shiftEnd).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                              : row.shiftStart ? 'ĐANG LÀM' : '—'}
                          </span>
                        </span>
                      </td>

                      {/* Check-ins */}
                      <td className="px-5 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <span
                            className="inline-flex items-center justify-center text-[11px] font-bold px-2 py-0.5 rounded min-w-[24px]"
                            style={{
                              background: row.checkinCount > 0 ? 'var(--fp-accent-subtle)' : 'var(--fp-bg-elevated)',
                              color: row.checkinCount > 0 ? 'var(--fp-accent)' : 'var(--fp-text-muted)',
                            }}
                          >
                            {row.checkinCount}
                          </span>
                          {row.firstCheckin && (
                            <span className="text-[10px] font-mono text-[var(--fp-text-muted)] flex items-center gap-1">
                              <span>{new Date(row.firstCheckin).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                              {row.lastCheckin && row.lastCheckin !== row.firstCheckin ? (
                                <>
                                  <span className="text-[var(--fp-border-strong)]">→</span>
                                  <span>{new Date(row.lastCheckin).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                                </>
                              ) : ''}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Action */}
                      <td className="px-5 py-3 text-right">
                        <Link
                          href={`/employees/${row.id}?date=${date}`}
                          className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1.5 rounded transition-colors border border-[var(--fp-border)] text-[var(--fp-text-muted)] hover:bg-[var(--fp-accent-subtle)] hover:text-[var(--fp-accent)] hover:border-[var(--fp-accent-border)]"
                        >
                          Chi tiết <ArrowRight size={12} aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <TimesheetExportModal
        open={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
      />
    </div>
  );
}
