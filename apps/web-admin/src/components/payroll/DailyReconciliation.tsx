'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Search, ChevronLeft, ChevronRight, Calendar as CalendarIcon, Filter, ChevronRight as ArrowRight, FileSpreadsheet } from 'lucide-react';
import { authFetch } from '@/lib/auth';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import TimesheetExportModal from '@/components/TimesheetExportModal';
import { useGSAP, animateTableRows } from '@/lib/motion';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip, type ChipTone } from '@/components/calm/Chip';
import '@/components/calm/payroll/calm-payroll.css';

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

function getStatusTone(status: string): ChipTone {
  switch (status) {
    case 'Đang làm việc': return 'ok';
    case 'Đã kết thúc':   return 'info';
    case 'Chỉ Check-in':  return 'warn';
    default:              return 'mute';
  }
}

const formatTime = (value: string) => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

// ─── Skeleton Row ────────────────────────────────────
function SkeletonRow() {
  return (
    <tr>
      {[1, 2, 3, 4, 5].map(i => (
        <td key={i}><div className="py-skel" style={{ width: `${60 + i * 10}%` }} /></td>
      ))}
    </tr>
  );
}

export default function DailyReconciliation({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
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
  const hasFilter = !!searchQuery || statusFilter !== 'ALL';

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
    <div className="py-stack" style={{ gap: 16 }}>
      {/* Tiêu đề vùng — dùng chung heading của khung Công & Lương, không còn H1 thứ hai (PY-041 GỘP) */}
      <header className="py-row py-row--between" style={{ alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <h2 className="py-h2">Đối soát &amp; Chấm công</h2>
          <p className="py-note" style={{ margin: '2px 0 0', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Reconciliation Report</p>
        </div>

        {/* Date Navigator & Actions */}
        <div className="py-row">
          <button type="button" className="calm-btn" onClick={() => setIsExportModalOpen(true)} aria-haspopup="dialog">
            <FileSpreadsheet size={15} aria-hidden="true" />
            <span>Xuất bảng công</span>
          </button>

          <div className="py-row" style={{ gap: 4 }}>
            <button type="button" className="py-iconbtn" onClick={() => handleDateChange(-1)} aria-label="Ngày trước" style={{ width: 36, height: 36 }}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <label className="py-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <CalendarIcon size={14} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)' }} />
              <input type="date" className="py-inp" style={{ width: 160 }} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Chọn ngày" />
            </label>
            <button type="button" className="calm-btn" onClick={() => setDate(getTodayDateStringGMT7())}>Hôm nay</button>
            <button type="button" className="py-iconbtn" onClick={() => handleDateChange(1)} aria-label="Ngày tiếp theo" style={{ width: 36, height: 36 }}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Error State ── */}
      {error && <StateBlock kind="error" title="Lỗi tải dữ liệu" message={<pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'var(--calm-font-mono)', fontSize: 12 }}>{error}</pre>} actionLabel="Thử lại" onAction={() => fetchReconciliation(date)} />}

      {/* ── KPI (tính trên cả ngày, không theo bộ lọc) ── */}
      <div className="py-kpis">
        <div className="py-kpi"><span className="py-kpi-k">Tổng nhân sự</span>{loading ? <div className="py-skel" style={{ width: 48, height: 24 }} /> : <div className="py-kpi-v">{totalEmployees}</div>}</div>
        <div className="py-kpi py-kpi--ok"><span className="py-kpi-k">Hoạt động</span>{loading ? <div className="py-skel" style={{ width: 48, height: 24 }} /> : <div className="py-kpi-v">{worked}</div>}</div>
        <div className={`py-kpi${noActivity > 0 ? ' py-kpi--danger' : ''}`}><span className="py-kpi-k">Không HĐ</span>{loading ? <div className="py-skel" style={{ width: 48, height: 24 }} /> : <div className="py-kpi-v">{noActivity}</div>}</div>
        <div className="py-kpi py-kpi--navy"><span className="py-kpi-k">Lượt Check-in</span>{loading ? <div className="py-skel" style={{ width: 48, height: 24 }} /> : <div className="py-kpi-v">{totalCheckins}</div>}</div>
      </div>

      {/* ── Data Table ── */}
      <section className="py-card">
        <div className="py-card-head py-card-head--top" style={{ alignItems: 'center' }}>
          <div className="py-row" style={{ flex: '1 1 320px', maxWidth: 560 }}>
            <label className="py-row" style={{ flex: '1 1 180px', gap: 6, flexWrap: 'nowrap' }}>
              <Search size={16} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)', flex: 'none' }} />
              <input type="text" className="py-inp" placeholder="Tìm nhân viên..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} aria-label="Tìm kiếm nhân viên" />
            </label>
            <label className="py-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <Filter size={14} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)', flex: 'none' }} />
              <select className="py-inp" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Lọc theo trạng thái">
                <option value="ALL">Tất cả trạng thái</option>
                <option value="Đang làm việc">Đang làm việc</option>
                <option value="Đã kết thúc">Đã kết thúc</option>
                <option value="Chưa bắt đầu">Chưa bắt đầu</option>
                <option value="Chỉ Check-in">Chỉ Check-in</option>
              </select>
            </label>
          </div>
          <span className="py-grow" />
          <span className="py-note" role="status">{loading ? '—' : filteredData.length} bản ghi</span>
        </div>

        <div className="py-table-wrap" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          <table className="py-table py-table--sticky">
            <thead>
              <tr>
                {['Nhân sự', 'Trạng thái', 'Ca làm việc', 'Check-in', 'Hành động'].map((col, i) => (
                  <th key={col} scope="col" className={i === 3 ? 'py-c' : i === 4 ? 'py-r' : undefined}>{col}</th>
                ))}
              </tr>
            </thead>

            <tbody ref={tbodyRef}>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)
              ) : filteredData.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: 16 }}>
                    <StateBlock
                      kind="empty"
                      title="Không có dữ liệu đối soát"
                      message={hasFilter
                        ? 'Không tìm thấy nhân viên nào khớp với bộ lọc hiện tại.'
                        : 'Chưa có dữ liệu hoạt động làm việc hoặc check-in trong ngày đã chọn.'}
                      actionLabel={hasFilter ? 'Xóa bộ lọc' : undefined}
                      onAction={hasFilter ? () => { setSearchQuery(''); setStatusFilter('ALL'); } : undefined}
                    />
                  </td>
                </tr>
              ) : filteredData.map((row) => {
                const statusStr = getHistoricalStatus(row);
                const live = !!row.shiftStart && !row.shiftEnd;
                return (
                  <tr key={row.id}>
                    {/* Employee */}
                    <td>
                      <div className="py-row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                        <span className="py-avatar" aria-hidden="true">{row.username.substring(0, 2).toUpperCase()}</span>
                        <div style={{ minWidth: 0 }}>
                          <div className="py-strong" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.username}</div>
                          <div className="py-sub py-mono">{row.id.substring(0, 8)}</div>
                        </div>
                      </div>
                    </td>

                    {/* Status */}
                    <td><Chip tone={getStatusTone(statusStr)}>{statusStr}</Chip></td>

                    {/* Shift */}
                    <td className="py-mono" style={{ whiteSpace: 'nowrap' }}>
                      <span>{row.shiftStart ? formatTime(row.shiftStart) : '—'}</span>
                      <span aria-hidden="true" style={{ color: 'var(--calm-border-control)', margin: '0 6px' }}>→</span>
                      <span style={{ color: live ? 'var(--calm-success-text)' : undefined, fontWeight: live ? 600 : undefined }}>
                        {row.shiftEnd ? formatTime(row.shiftEnd) : row.shiftStart ? 'ĐANG LÀM' : '—'}
                      </span>
                    </td>

                    {/* Check-ins */}
                    <td className="py-c">
                      <div className="py-row" style={{ justifyContent: 'center', gap: 8, flexWrap: 'nowrap' }}>
                        <Chip tone={row.checkinCount > 0 ? 'info' : 'mute'}>{row.checkinCount} lượt</Chip>
                        {row.firstCheckin && (
                          <span className="py-note py-mono">
                            <span>{formatTime(row.firstCheckin)}</span>
                            {row.lastCheckin && row.lastCheckin !== row.firstCheckin ? (
                              <>
                                <span aria-hidden="true" style={{ margin: '0 4px' }}>→</span>
                                <span>{formatTime(row.lastCheckin)}</span>
                              </>
                            ) : ''}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Action */}
                    <td className="py-r">
                      <Link href={`/employees/${row.id}?date=${date}`} className="calm-btn calm-btn--sm">
                        Chi tiết <ArrowRight size={12} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <TimesheetExportModal
        open={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
      />
    </div>
  );
}
