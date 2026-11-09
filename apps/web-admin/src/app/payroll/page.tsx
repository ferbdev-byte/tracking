'use client';

import React, { useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Banknote,
  Plus,
  Search,
  Filter,
  Calendar,
  ChevronRight,
  ShieldAlert,
  AlertCircle,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  X,
  FileSpreadsheet
} from 'lucide-react';
import { getUserInfo } from '@/lib/auth';
import {
  getPayrollPeriods,
  createPayrollPeriod,
  PayrollPeriodSummary,
  PayrollStatus,
  formatVND,
  PayrollApiError,
  formatPeriodName
} from '@/lib/payrollApi';
import { canViewPayroll, canManagePayroll } from '@/lib/auth';
import { useToast } from '@/components/providers/ToastProvider';
import EmptyState3D from '@/components/ui/EmptyState3D';
import TimesheetImportModal from '@/components/payroll/TimesheetImportModal';
import PayrollWorkflow from '@/components/payroll/PayrollWorkflow';
import PayrollGuide from '@/components/payroll/PayrollGuide';
import SalaryProfileImportModal from '@/components/payroll/SalaryProfileImportModal';

const emptySubscribe = () => () => {};

const STATUS_BADGES: Record<PayrollStatus, { label: string; class: string; icon: React.ElementType }> = {
  DRAFT: {
    label: 'Bản nháp',
    class: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
    icon: Clock
  },
  PUBLISHED: {
    label: 'Đã phát hành',
    class: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
    icon: CheckCircle2
  },
  REVOKED: {
    label: 'Đã thu hồi',
    class: 'bg-red-500/10 text-red-500 border border-red-500/20',
    icon: XCircle
  }
};

export default function PayrollPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const userInfo = isHydrated ? getUserInfo() : null;
  const isSuperAdmin = canManagePayroll(userInfo?.role);
  const isAccountantOrAdmin = isHydrated ? canViewPayroll(userInfo?.role) : false;

  const currentYear = new Date().getFullYear();
  const [periods, setPeriods] = useState<PayrollPeriodSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [filterYear, setFilterYear] = useState<string>(String(currentYear));
  const [filterStatus, setFilterStatus] = useState<PayrollStatus | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal tạo kỳ lương
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createMonth, setCreateMonth] = useState<number>(new Date().getMonth() + 1);
  const [createYear, setCreateYear] = useState<number>(currentYear);
  const [createName, setCreateName] = useState<string>(`Bảng công Tháng ${new Date().getMonth() + 1}/${currentYear}`);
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
    setLoading(true);
    setError(null);
    try {
      const yearParam = filterYear !== 'ALL' ? parseInt(filterYear, 10) : undefined;
      const data = await getPayrollPeriods({
        year: yearParam,
        status: filterStatus
      });
      setPeriods(data);
    } catch (err: any) {
      setError(err.message || 'Lỗi khi tải danh sách kỳ lương');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isHydrated && isAccountantOrAdmin) {
      fetchPeriods();
    } else if (isHydrated && !isAccountantOrAdmin) {
      setLoading(false);
    }
  }, [isHydrated, isAccountantOrAdmin, filterYear, filterStatus]);

  const filteredPeriods = useMemo(() => {
    return periods.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchNote = p.note?.toLowerCase().includes(q);
        if (!matchName && !matchNote) return false;
      }
      return true;
    });
  }, [periods, searchQuery]);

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

  // 1. Chặn người dùng nếu không phải ACCOUNTANT hoặc SUPER_ADMIN
  if (isHydrated && !isAccountantOrAdmin) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center" style={{ background: 'var(--fp-bg-base)' }}>
        <div
          className="p-8 rounded-2xl max-w-md w-full flex flex-col items-center shadow-2xl"
          style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
        >
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-4">
            <ShieldAlert size={36} />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Quyền truy cập bị từ chối</h2>
          <p className="text-[var(--fp-text-muted)] text-sm mb-6 leading-relaxed">
            Hệ thống Bảng công chứa các thông tin bảo mật và chỉ dành riêng cho tài khoản
            <span className="text-[var(--fp-accent)] font-semibold"> Kế toán (ACCOUNTANT) hoặc Quản trị cấp cao (SUPER_ADMIN)</span>.
          </p>
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl font-medium text-sm text-white transition-all shadow-lg"
            style={{ background: 'var(--fp-accent)' }}
          >
            Quay lại Bảng điều khiển
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg-base)' }}>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              <span className="p-2.5 rounded-xl bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] border border-[var(--fp-accent)]/20">
                <FileSpreadsheet size={26} />
              </span>
              Quản lý Bảng công
            </h1>
            <p className="text-[var(--fp-text-secondary)] mt-1 text-sm">
              Chọn một kỳ bên dưới để nhập công, duyệt lương và tạo phiếu cho cả đội ngũ.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Nút import hồ sơ lương - ACCOUNTANT + SUPER_ADMIN */}
            <button
              type="button"
              onClick={() => setIsSalaryProfileModalOpen(true)}
              className="px-4 py-2.5 rounded-xl font-medium text-sm text-white flex items-center gap-2 transition-all shadow-lg hover:brightness-110 active:scale-95"
              style={{ background: 'rgba(99,102,241,0.2)', border: '1px solid rgba(99,102,241,0.3)', color: '#a5b4fc' }}
            >
              <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-3-3v6M12 3C7.03 3 3 7.03 3 12s4.03 9 9 9 9-4.03 9-9-4.03-9-9-9z" />
              </svg>
              Hồ sơ lương
            </button>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="px-4 py-2.5 rounded-xl font-medium text-sm text-white flex items-center gap-2 transition-all shadow-lg hover:brightness-110 active:scale-95 bg-emerald-600 hover:bg-emerald-500 border border-emerald-500/30"
              >
                <FileSpreadsheet size={18} />
                Nhập bảng chấm công
              </button>
            )}

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  handleMonthYearChange(now.getMonth() + 1, now.getFullYear());
                  setIsCreateModalOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl font-medium text-sm text-white flex items-center gap-2 transition-all shadow-lg hover:brightness-110 active:scale-95"
                style={{ background: 'var(--fp-accent)' }}
              >
                <Plus size={18} />
                Tạo kỳ công mới
              </button>
            )}
          </div>
        </div>

        <PayrollGuide />
        <PayrollWorkflow onImport={isSuperAdmin ? () => setIsImportModalOpen(true) : undefined} onProfile={() => setIsSalaryProfileModalOpen(true)} />
        {/* Lỗi nếu có */}
        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-3">
            <AlertCircle size={20} className="shrink-0" />
            <div className="flex-1">{error}</div>
            <button
              onClick={fetchPeriods}
              className="px-3 py-1 bg-red-500/20 hover:bg-red-500/30 rounded-lg text-xs font-semibold text-red-300 transition-colors"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Toolbar & Filters */}
        <div
          className="flex flex-col md:flex-row gap-4 p-4 rounded-xl"
          style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
        >
          {/* Ô tìm kiếm */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]" size={18} />
            <input
              type="text"
              placeholder="Tìm theo tên kỳ công hoặc ghi chú..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white placeholder-[var(--fp-text-muted)] text-sm focus:outline-none focus:border-[var(--fp-accent)] transition-colors"
            />
          </div>

          {/* Lọc Năm */}
          <div className="flex items-center gap-2">
            <Calendar size={18} className="text-[var(--fp-text-muted)] shrink-0" />
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)]"
            >
              <option value="ALL">Tất cả năm</option>
              <option value={String(currentYear + 1)}>{currentYear + 1}</option>
              <option value={String(currentYear)}>{currentYear}</option>
              <option value={String(currentYear - 1)}>{currentYear - 1}</option>
              <option value={String(currentYear - 2)}>{currentYear - 2}</option>
            </select>
          </div>

          {/* Lọc Trạng thái */}
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-[var(--fp-text-muted)] shrink-0" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)]"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="DRAFT">Bản nháp (DRAFT)</option>
              <option value="PUBLISHED">Đã phát hành (PUBLISHED)</option>
              <option value="REVOKED">Đã thu hồi (REVOKED)</option>
            </select>
          </div>
        </div>

        {/* Bảng danh sách kỳ lương */}
        {loading ? (
          <div
            className="overflow-hidden rounded-xl border border-[var(--fp-border)] bg-[var(--fp-surface)] animate-pulse"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)]">
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Kỳ lương</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Tháng / Năm</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Số phiếu</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Trạng thái</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--fp-border)]">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <tr key={i} className="h-16">
                      <td className="p-4">
                        <div className="h-4 w-48 bg-slate-700/50 rounded mb-1.5" />
                        <div className="h-3 w-32 bg-slate-700/30 rounded" />
                      </td>
                      <td className="p-4"><div className="h-4 w-20 bg-slate-700/50 rounded" /></td>
                      <td className="p-4"><div className="h-4 w-16 bg-slate-700/50 rounded" /></td>
                      <td className="p-4"><div className="h-6 w-24 bg-slate-700/40 rounded-full" /></td>
                      <td className="p-4 text-right"><div className="h-4 w-8 bg-slate-700/40 rounded ml-auto" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : filteredPeriods.length === 0 ? (
          <div
            className="py-12"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)', borderRadius: '16px' }}
          >
            <EmptyState3D
              enable3D={false}
              icon={<FileSpreadsheet size={32} className="text-[var(--fp-accent)]" />}
              title="Chưa có kỳ công nào"
              description={
                searchQuery || filterStatus !== 'ALL' || filterYear !== 'ALL'
                  ? 'Không có kỳ công nào phù hợp với bộ lọc tìm kiếm hiện tại.'
                  : 'Bắt đầu bằng việc khởi tạo kỳ công mới cho tháng này.'
              }
              action={
                searchQuery || filterStatus !== 'ALL' || filterYear !== 'ALL' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterStatus('ALL');
                      setFilterYear('ALL');
                    }}
                    className="px-4 py-2 text-xs font-semibold bg-[var(--fp-bg-base)] text-[var(--fp-accent)] border border-[var(--fp-border)] rounded-lg hover:border-[var(--fp-accent)] transition-colors"
                  >
                    Xóa tất cả bộ lọc
                  </button>
                ) : (
                  isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(true)}
                    className="px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors shadow-md"
                    style={{ background: 'var(--fp-accent)' }}
                  >
                    Khởi tạo kỳ công ngay
                  </button>
                  )
                )
              }
            />
          </div>
        ) : (
          <div
            className="overflow-hidden rounded-xl border border-[var(--fp-border)] shadow-xl"
            style={{ background: 'var(--fp-surface)' }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)]">
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Tên kỳ công</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Thời gian</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider text-center">Số phiếu</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Trạng thái</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">Người tạo</th>
                    <th className="p-4 text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--fp-border)]">
                  {filteredPeriods.map((period) => {
                    const badgeInfo = STATUS_BADGES[period.status] || STATUS_BADGES.DRAFT;
                    const BadgeIcon = badgeInfo.icon;
                    return (
                      <tr
                        key={period.id}
                        onClick={() => router.push(`/payroll/${period.id}`)}
                        className="group hover:bg-[var(--fp-bg-base)]/60 cursor-pointer transition-colors"
                      >
                        <td className="p-4">
                          <div className="font-semibold text-white group-hover:text-[var(--fp-accent)] transition-colors flex items-center gap-2">
                            <FileText size={16} className="text-[var(--fp-accent)]" />
                            {formatPeriodName(period.name)}
                          </div>
                          {period.note && (
                            <div className="text-xs text-[var(--fp-text-muted)] mt-0.5 line-clamp-1">
                              {period.note}
                            </div>
                          )}
                        </td>

                        <td className="p-4">
                          <span className="text-sm font-medium text-white">
                            Tháng {period.month} / {period.year}
                          </span>
                        </td>

                        <td className="p-4 text-center">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-200 border border-slate-700">
                            {period.slipCount} phiếu
                          </span>
                        </td>

                        <td className="p-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${badgeInfo.class}`}>
                              <BadgeIcon size={13} />
                              Công: {badgeInfo.label}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                                period.salaryStatus === 'PUBLISHED' ? STATUS_BADGES.PUBLISHED.class : 'bg-slate-800 text-slate-300 border border-slate-700'
                              }`}
                            >
                              Lương: {period.salaryStatus === 'PUBLISHED' ? 'Đã phát hành' : 'Chưa phát hành'}
                            </span>
                          </div>
                        </td>

                        <td className="p-4 text-xs text-[var(--fp-text-secondary)]">
                          {period.creator?.fullName || period.creator?.username || 'Hệ thống'}
                        </td>

                        <td className="p-4 text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--fp-accent)] group-hover:translate-x-1 transition-transform">
                            Xem chi tiết
                            <ChevronRight size={14} />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal Tạo kỳ lương mới */}
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div
              className="w-full max-w-md rounded-2xl shadow-2xl p-6 relative"
              style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
            >
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--fp-border)]">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-lg bg-[var(--fp-accent)]/10 text-[var(--fp-accent)]">
                    <Plus size={20} />
                  </span>
                  <h3 className="text-lg font-bold text-white">Tạo kỳ công mới</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="text-[var(--fp-text-muted)] hover:text-white p-1 rounded-lg transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {createError && (
                <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--fp-text-secondary)] mb-1.5">
                      Tháng <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={createMonth}
                      onChange={(e) => handleMonthYearChange(parseInt(e.target.value, 10), createYear)}
                      className="w-full px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)]"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          Tháng {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--fp-text-secondary)] mb-1.5">
                      Năm <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="number"
                      value={createYear}
                      onChange={(e) => handleMonthYearChange(createMonth, parseInt(e.target.value, 10) || currentYear)}
                      min={2020}
                      max={2050}
                      className="w-full px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--fp-text-secondary)] mb-1.5">
                    Tên kỳ công <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="VD: Bảng công Tháng 10/2026"
                    className="w-full px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--fp-text-secondary)] mb-1.5">
                    Ghi chú bổ sung
                  </label>
                  <textarea
                    value={createNote}
                    onChange={(e) => setCreateNote(e.target.value)}
                    rows={3}
                    placeholder="Ghi chú về kỳ công (nếu có)..."
                    className="w-full px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)] resize-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    disabled={createSubmitting}
                    className="px-4 py-2 rounded-xl text-sm font-medium text-[var(--fp-text-secondary)] hover:text-white transition-colors"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={createSubmitting}
                    className="px-5 py-2 rounded-xl text-sm font-medium text-white shadow-lg transition-all disabled:opacity-50"
                    style={{ background: 'var(--fp-accent)' }}
                  >
                    {createSubmitting ? 'Đang khởi tạo...' : 'Tạo kỳ công'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Nhập bảng chấm công từ Excel */}
        <TimesheetImportModal
          open={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={(periodId) => {
            fetchPeriods();
            router.push(`/payroll/${periodId}`);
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
      </div>
    </main>
  );
}
