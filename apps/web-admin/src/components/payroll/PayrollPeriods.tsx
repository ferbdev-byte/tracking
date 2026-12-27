'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';

import React, { useState, useEffect, useMemo, useSyncExternalStore, useRef, useId } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Filter, ChevronRight, ChevronDown, AlertCircle, X, FileSpreadsheet } from '@/icons';
import { getUserInfo } from '@/lib/auth';
import {
  getPayrollPeriods,
  payrollPeriodsUrl,
  createPayrollPeriod,
  PayrollPeriodSummary,
  PayrollStatus,
  formatPeriodName
} from '@/lib/payrollApi';
import { operationalFetch, peekOperationalCache } from '@/lib/operationalCache';
import { canViewPayroll, canManagePayroll, canPreparePayroll } from '@/lib/auth';
import { useToast } from '@/components/providers/ToastProvider';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip, type ChipTone } from '@/components/calm/Chip';
import TimesheetImportModal from '@/components/payroll/TimesheetImportModal';
import SalaryProfileImportModal from '@/components/payroll/SalaryProfileImportModal';
import { periodStage, STEPS, STEP_ORDER } from './workPayTabs';
import '@/components/calm/payroll/calm-payroll.css';

const colourStyle = (c: { color: string; tint: string }) => ({ '--step-color': c.color, '--step-tint': c.tint } as React.CSSProperties);

const emptySubscribe = () => () => {};

// B255: danh sách giữ 30 s, dùng chung với lượt đọc trước khi bấm menu (lib/routeData); lệnh ghi lương nào cũng làm nó thành cũ
const readKept = (url: string) => operationalFetch(url, undefined, 30_000);
/** Danh sách đã đọc lần trước với cùng bộ lọc (cũ cũng được), hiện ngay trong lúc đọc lại; chưa có thì undefined. */
function keptPeriods(filter: { year?: number; status?: PayrollStatus | 'ALL' }): PayrollPeriodSummary[] | undefined {
  const json = peekOperationalCache<{ data?: PayrollPeriodSummary[] } | PayrollPeriodSummary[]>(payrollPeriodsUrl(filter));
  return json === undefined ? undefined : Array.isArray(json) ? json : json.data;
}

const STATUS_BADGES: Record<PayrollStatus, { label: string; tone: ChipTone }> = {
  DRAFT: { label: 'Bản nháp', tone: 'warn' },
  PUBLISHED: { label: 'Đã phát hành', tone: 'ok' },
  REVOKED: { label: 'Đã thu hồi', tone: 'danger' }
};

export default function PayrollPeriods({ month }: { month: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const createTitleId = useId();

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const userInfo = isHydrated ? getUserInfo() : null;
  const isSuperAdmin = canManagePayroll(userInfo?.role);
  const canPrepare = canPreparePayroll(userInfo?.role);
  const isAccountantOrAdmin = isHydrated ? canViewPayroll(userInfo?.role) : false;

  const currentYear = new Date().getFullYear();
  const requestGeneration = useRef(0);
  const [periods, setPeriods] = useState<PayrollPeriodSummary[]>(() => keptPeriods({ year: Number(month.slice(0, 4)) }) ?? []);
  const [loading, setLoading] = useState(() => keptPeriods({ year: Number(month.slice(0, 4)) }) === undefined);
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !loading, month);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const filterYear = month.slice(0, 4);
  const [filterStatus, setFilterStatus] = useState<PayrollStatus | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal tạo kỳ lương
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createMonth, setCreateMonth] = useState<number>(Number(month.slice(5)));
  const [createYear, setCreateYear] = useState<number>(Number(month.slice(0, 4)));
  const [createName, setCreateName] = useState<string>(`Bảng công Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`);
  const [createNote, setCreateNote] = useState<string>('');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Modal Nhập bảng chấm công
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Modal Import hồ sơ lương (ACCOUNTANT / SUPER_ADMIN)
  const [isSalaryProfileModalOpen, setIsSalaryProfileModalOpen] = useState(false);

  // Cập nhật tên kỳ công tự động khi đổi tháng/năm trong modal
  const handleMonthYearChange = (m: number, y: number) => {
    setCreateMonth(m);
    setCreateYear(y);
    setCreateName(`Bảng công Tháng ${m}/${y}`);
  };

  const fetchPeriods = async () => {
    if (!isAccountantOrAdmin) {
      setLoading(false);
      return;
    }
    const generation = ++requestGeneration.current;
    const yearParam = filterYear !== 'ALL' ? parseInt(filterYear, 10) : undefined;
    // B255: danh sách lần trước của cùng bộ lọc hiện ngay rồi đọc lại ngầm; chưa có thì hiện khung đang tải như cũ
    const kept = keptPeriods({ year: yearParam, status: filterStatus });
    if (kept) setPeriods(kept); else setLoading(true);
    setError(null);
    try {
      const data = await getPayrollPeriods({
        year: yearParam,
        status: filterStatus
      }, readKept);
      if (generation === requestGeneration.current) setPeriods(data);
    } catch (err: any) {
      if (generation === requestGeneration.current) setError(err.message || 'Lỗi khi tải danh sách kỳ lương');
    } finally {
      if (generation === requestGeneration.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (isHydrated && isAccountantOrAdmin) {
      fetchPeriods();
    } else if (isHydrated && !isAccountantOrAdmin) {
      setLoading(false);
    }
    return () => { requestGeneration.current += 1; };
  }, [isHydrated, isAccountantOrAdmin, filterYear, filterStatus]);

  const filteredPeriods = useMemo(() => {
    return periods.filter((p) => {
      if (p.year !== Number(month.slice(0, 4)) || p.month !== Number(month.slice(5))) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchNote = p.note?.toLowerCase().includes(q);
        if (!matchName && !matchNote) return false;
      }
      return true;
    });
  }, [periods, searchQuery, month]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    if (!createName.trim()) {
      setCreateError('Tên kỳ công không được để trống');
      return;
    }
    if (createMonth < 1 || createMonth > 12) {
      setCreateError('Tháng phải nằm trong khoảng từ 1 đến 12');
      return;
    }
    if (createYear < 2000 || createYear > 2100) {
      setCreateError('Năm không hợp lệ');
      return;
    }

    setCreateSubmitting(true);
    try {
      const created = await createPayrollPeriod({
        name: createName.trim(),
        month: createMonth,
        year: createYear,
        note: createNote.trim() || undefined
      });
      showToast(`Đã tạo kỳ công "${formatPeriodName(created.name)}" thành công`, 'success');
      setIsCreateModalOpen(false);
      setCreateNote('');
      fetchPeriods();
      router.push(`/payroll/${created.id}`);
    } catch (err: any) {
      setCreateError(err.message || 'Không thể tạo kỳ công');
    } finally {
      setCreateSubmitting(false);
    }
  };

  const hasFilter = !!searchQuery || filterStatus !== 'ALL';

  // 1. Chặn người dùng nếu không phải ACCOUNTANT hoặc SUPER_ADMIN
  if (isHydrated && !isAccountantOrAdmin) {
    return (
      <section className="py-stack">
        <StateBlock
          kind="forbidden"
          title="Quyền truy cập bị từ chối"
          role={userInfo?.role}
          message={<>Hệ thống Bảng công chứa các thông tin bảo mật và chỉ dành riêng cho tài khoản <strong>Kế toán (ACCOUNTANT), Quản trị cấp cao (SUPER_ADMIN) hoặc IT được cấp quyền</strong>.</>}
          actionLabel="Quay lại Bảng điều khiển"
          actionHref="/"
        />
      </section>
    );
  }

  return (
    <section ref={motionScope} data-fp-motion-scope className="py-stack" style={{ gap: 16 }}>
      {/* Header */}
      <div className="py-head" style={{ alignItems: 'center' }}>
        <div className="py-head-text" style={{ flex: '1 1 320px' }}>
          <h2 data-fp-motion="heading" className="py-h2" style={{ fontSize: 20, lineHeight: '28px' }}>Lập & gửi lương</h2>
          <p className="py-muted" style={{ margin: '2px 0 0' }}>
            Kỳ công đã nhập từ Excel và phiếu lương. Không tự lấy số giờ từ app để ghi đè công đã duyệt.
          </p>
        </div>

        <div className="py-row">
          {canPrepare && <button type="button" onClick={() => setIsImportModalOpen(true)} className="calm-btn calm-btn--primary"><FileSpreadsheet size={16} aria-hidden="true" />Bắt đầu · Tải Excel chấm công</button>}
          <details className="py-menu">
            <summary aria-haspopup="menu">Thêm <ChevronDown size={14} aria-hidden="true" /></summary>
            <div className="py-menu-list" role="menu" aria-label="Thiết lập & thao tác khác">
              <button type="button" role="menuitem" onClick={() => setIsSalaryProfileModalOpen(true)}>Hồ sơ lương nhân viên</button>
              {isSuperAdmin && <button type="button" role="menuitem" onClick={() => { handleMonthYearChange(Number(month.slice(5)), Number(month.slice(0,4))); setIsCreateModalOpen(true); }}>Tạo kỳ trống thủ công</button>}
            </div>
          </details>
        </div>
      </div>
      <div className="py-card py-card--pad py-muted py-start">
        <ol className="py-steps-mini" aria-label="Bốn bước trả lương mỗi tháng">
          {STEP_ORDER.map(id => <li key={id} style={colourStyle(STEPS[id])}><span className="py-steps-mini-n" aria-hidden="true">{STEPS[id].n}</span>{STEPS[id].label}</li>)}
        </ol>
        <p style={{ margin: 0 }}><strong style={{ color: 'var(--calm-ink)' }}>Bắt đầu ở đâu?</strong> Chưa có kỳ: nhập Excel. Đã có kỳ: bấm <strong style={{ color: 'var(--calm-ink)' }}>Tiếp tục lập lương</strong> bên dưới để kiểm tra và lập phiếu. Không cần tạo kỳ trước khi nhập Excel.</p>
      </div>

      {/* Lỗi nếu có */}
      {error && <StateBlock kind="error" title="Lỗi khi tải danh sách kỳ lương" message={error} actionLabel="Thử lại" onAction={fetchPeriods} />}

      {/* Toolbar & Filters */}
      <div className="py-card py-card--pad py-row">
        {/* Ô tìm kiếm */}
        <label className="py-row" style={{ flex: '1 1 260px', gap: 6, flexWrap: 'nowrap' }}>
          <Search size={16} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)', flex: 'none' }} />
          <input
            type="text"
            className="py-inp"
            placeholder="Tìm theo tên kỳ công hoặc ghi chú..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Tìm kỳ công"
          />
        </label>

        {/* Lọc Trạng thái */}
        <label className="py-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <Filter size={16} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)', flex: 'none' }} />
          <select
            className="py-inp"
            style={{ width: 'auto' }}
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            aria-label="Lọc theo trạng thái bảng công"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="DRAFT">Đang chuẩn bị</option>
            <option value="PUBLISHED">Đã gửi cho nhân viên</option>
            <option value="REVOKED">Đã thu hồi</option>
          </select>
        </label>
      </div>

      {/* Bảng danh sách kỳ lương */}
      {loading ? (
        <StateBlock kind="loading" title="Đang tải danh sách kỳ lương" lines={5} />
      ) : filteredPeriods.length === 0 ? (
        <StateBlock
          kind="empty"
          title="Chưa có kỳ công nào"
          message={hasFilter
            ? 'Không có kỳ công nào phù hợp với bộ lọc tìm kiếm hiện tại.'
            : 'Nhập Excel chấm công đã kiểm tra. Hệ thống sẽ tạo kỳ nháp cho tháng trong file; hãy kiểm tra lại tháng trước khi xác nhận.'}
          actionLabel={hasFilter ? 'Xóa tất cả bộ lọc' : canPrepare ? 'Nhập Excel để bắt đầu' : 'Chờ người có quyền lập kỳ'}
          onAction={hasFilter
            ? () => { setSearchQuery(''); setFilterStatus('ALL'); }
            : () => { if (canPrepare) setIsImportModalOpen(true); }}
        />
      ) : (
        <section className="py-card" aria-label="Danh sách kỳ công">
          <div className="py-table-wrap">
            <table className="py-table" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th scope="col">Tên kỳ công</th>
                  <th scope="col">Thời gian</th>
                  <th scope="col">Đang ở bước</th>
                  <th scope="col" className="py-c">Số phiếu</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Người tạo</th>
                  <th scope="col" className="py-r">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredPeriods.map((period) => {
                  const badgeInfo = STATUS_BADGES[period.status] || STATUS_BADGES.DRAFT;
                  const stage = periodStage(period);
                  return (
                    <tr
                      key={period.id}
                      onClick={() => router.push(`/payroll/${period.id}`)}
                      className="py-rowclick"
                    >
                      <td>
                        <div className="py-strong" style={{ color: 'var(--calm-navy)' }}>{formatPeriodName(period.name)}</div>
                        {period.note && (
                          <div className="py-sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 320 }}>
                            {period.note}
                          </div>
                        )}
                      </td>

                      <td>Tháng {period.month} / {period.year}</td>

                      <td><span className="py-stage" style={colourStyle(stage)}>{stage.step && <span className="py-stage-n">{stage.step}</span>}{stage.label}</span></td>

                      <td className="py-c"><Chip tone="mute">{period.slipCount} phiếu</Chip></td>

                      <td>
                        <Chip tone={badgeInfo.tone}>Công: {badgeInfo.label}</Chip>
                        <small className="py-sub" style={{ marginTop: 4 }}>Phiếu lương: {period.salaryStatus === 'PUBLISHED' ? 'Đã gửi' : period.salaryStatus === 'REVOKED' ? 'Đã thu hồi' : period.salaryStatus === 'DRAFT' ? 'Chưa gửi' : 'Chưa có thông tin'}</small>
                      </td>

                      <td className="py-muted">
                        {period.creator?.fullName || period.creator?.username || 'Hệ thống'}
                      </td>

                      <td className="py-r">
                        <button type="button" onClick={event => { event.stopPropagation(); router.push(`/payroll/${period.id}`); }} className={`calm-btn calm-btn--sm${period.status === 'DRAFT' ? ' calm-btn--primary' : ''}`}>
                          {period.status === 'DRAFT' ? 'Tiếp tục lập lương' : 'Xem kỳ đã xử lý'}
                          <ChevronRight size={14} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal Tạo kỳ lương mới */}
      {isCreateModalOpen && (
        <div className="py-modal-bg">
          <div className="py-modal py-modal--md" role="dialog" aria-modal="true" aria-labelledby={createTitleId}>
            <div className="py-modal-head">
              <div className="py-row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                <span className="py-avatar" aria-hidden="true" style={{ background: 'var(--calm-navy-tint)', color: 'var(--calm-navy)' }}><Plus size={18} /></span>
                <h3 id={createTitleId} className="py-modal-title">Tạo kỳ công mới</h3>
              </div>
              <button type="button" onClick={() => setIsCreateModalOpen(false)} className="py-iconbtn" aria-label="Đóng tạo kỳ công">
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {createError && (
              <div className="py-alert py-row" role="alert" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <AlertCircle size={16} aria-hidden="true" style={{ flex: 'none' }} />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="py-stack">
              <div className="py-row">
                <label className="py-field" style={{ flex: '1 1 140px' }}>
                  <span className="py-lbl">Tháng <span style={{ color: 'var(--calm-danger-text)' }}>*</span></span>
                  <select className="py-inp" value={createMonth} onChange={(e) => handleMonthYearChange(parseInt(e.target.value, 10), createYear)}>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>Tháng {m}</option>
                    ))}
                  </select>
                </label>

                <label className="py-field" style={{ flex: '1 1 140px' }}>
                  <span className="py-lbl">Năm <span style={{ color: 'var(--calm-danger-text)' }}>*</span></span>
                  <input
                    type="number"
                    className="py-inp"
                    value={createYear}
                    onChange={(e) => handleMonthYearChange(createMonth, parseInt(e.target.value, 10) || currentYear)}
                    min={2020}
                    max={2050}
                    required
                  />
                </label>
              </div>

              <label className="py-field">
                <span className="py-lbl">Tên kỳ công <span style={{ color: 'var(--calm-danger-text)' }}>*</span></span>
                <input
                  type="text"
                  className="py-inp"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="VD: Bảng công Tháng 10/2026"
                  required
                />
              </label>

              <label className="py-field">
                <span className="py-lbl">Ghi chú bổ sung</span>
                <textarea
                  className="py-inp"
                  value={createNote}
                  onChange={(e) => setCreateNote(e.target.value)}
                  rows={3}
                  placeholder="Ghi chú về kỳ công (nếu có)..."
                />
              </label>

              <div className="py-modal-foot">
                <button type="button" onClick={() => setIsCreateModalOpen(false)} disabled={createSubmitting} className="calm-btn">
                  Hủy bỏ
                </button>
                <button type="submit" disabled={createSubmitting} className="calm-btn calm-btn--primary" aria-busy={createSubmitting}>
                  {createSubmitting ? 'Đang khởi tạo...' : 'Tạo kỳ công'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nhập bảng chấm công từ Excel */}
      <TimesheetImportModal
        initialMonth={Number(month.slice(5))}
        initialYear={Number(month.slice(0, 4))}
        open={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={(periodId) => {
          fetchPeriods();
          router.push(`/payroll/${periodId}?prepare=1`);
        }}
      />

      {/* Modal Nhập hồ sơ lương từ Excel / Dán bảng */}
      {isSalaryProfileModalOpen && (
        <SalaryProfileImportModal
          onClose={() => setIsSalaryProfileModalOpen(false)}
          onSuccess={() => {
            setIsSalaryProfileModalOpen(false);
            fetchPeriods();
          }}
        />
      )}
    </section>
  );
}
