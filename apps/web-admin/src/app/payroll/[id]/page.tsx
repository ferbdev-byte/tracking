'use client';

import React, { useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Banknote,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  RotateCcw,
  Trash2,
  AlertTriangle,
  AlertCircle,
  FileText,
  User,
  History,
  Info,
  X,
  FileSpreadsheet,
  Lock
} from 'lucide-react';
import { getUserInfo } from '@/lib/auth';
import {
  getPayrollPeriodDetail,
  publishPayrollPeriod,
  revokePayrollPeriod,
  reopenPayrollPeriod,
  deletePayrollPeriod,
  PayrollPeriodDetail,
  PayrollStatus,
  formatVND,
  PayrollApiError,
  NegativeSalarySlipDetail,
  calculateEffectiveWorkDays
} from '@/lib/payrollApi';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/providers/ToastProvider';
import EmptyState3D from '@/components/ui/EmptyState3D';
import TimesheetImportModal from '@/components/payroll/TimesheetImportModal';

const emptySubscribe = () => () => {};

const STATUS_BADGES: Record<PayrollStatus, { label: string; class: string; icon: React.ElementType }> = {
  DRAFT: {
    label: 'Bản nháp (DRAFT)',
    class: 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
    icon: Clock
  },
  PUBLISHED: {
    label: 'Đã phát hành (PUBLISHED)',
    class: 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
    icon: CheckCircle2
  },
  REVOKED: {
    label: 'Đã thu hồi (REVOKED)',
    class: 'bg-red-500/10 text-red-500 border border-red-500/20',
    icon: XCircle
  }
};

export default function PayrollPeriodDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();
  const periodId = params?.id as string;

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const userInfo = isHydrated ? getUserInfo() : null;
  const isSuperAdmin = userInfo?.role === 'SUPER_ADMIN';

  const [period, setPeriod] = useState<PayrollPeriodDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{
    message: string;
    code?: string;
    details?: NegativeSalarySlipDetail[];
  } | null>(null);

  // Modal States
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);

  // Revoke Modal với input bắt buộc lý do
  const [isRevokeModalOpen, setIsRevokeModalOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // Search slip filter
  const [slipSearch, setSlipSearch] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const fetchDetail = async () => {
    if (!isSuperAdmin || !periodId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const data = await getPayrollPeriodDetail(periodId);
      setPeriod(data);
    } catch (err: any) {
      setError(err.message || 'Lỗi khi tải chi tiết kỳ lương');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isHydrated && isSuperAdmin && periodId) {
      fetchDetail();
    } else if (isHydrated && !isSuperAdmin) {
      setLoading(false);
    }
  }, [isHydrated, isSuperAdmin, periodId]);

  // Thống kê tổng quan từ danh sách slips
  const totals = useMemo(() => {
    if (!period?.slips) return { slipCount: 0, totalIncome: 0, totalDeduction: 0, netSalary: 0 };
    return period.slips.reduce(
      (acc, s) => {
        acc.slipCount += 1;
        acc.totalIncome += Number(s.totalIncome || 0);
        acc.totalDeduction += Number(s.totalDeduction || 0);
        acc.netSalary += Number(s.netSalary || 0);
        return acc;
      },
      { slipCount: 0, totalIncome: 0, totalDeduction: 0, netSalary: 0 }
    );
  }, [period?.slips]);

  // Danh sách các phiếu có thực nhận = 0 đ (dùng để cảnh báo khi phát hành)
  const zeroSalarySlips = useMemo(() => {
    if (!period?.slips) return [];
    return period.slips.filter((s) => Number(s.netSalary || 0) === 0);
  }, [period?.slips]);

  // Lọc phiếu theo tìm kiếm
  const filteredSlips = useMemo(() => {
    if (!period?.slips) return [];
    if (!slipSearch.trim()) return period.slips;
    const q = slipSearch.toLowerCase();
    return period.slips.filter((s) => {
      const matchName = s.user?.fullName?.toLowerCase().includes(q);
      const matchCode = s.user?.employeeCode?.toLowerCase().includes(q);
      const matchDept = s.user?.department?.toLowerCase().includes(q);
      return matchName || matchCode || matchDept;
    });
  }, [period?.slips, slipSearch]);

  // Hành động: Phát hành
  const handlePublish = async () => {
    setIsSubmittingAction(true);
    setActionError(null);
    try {
      const res = await publishPayrollPeriod(periodId);
      showToast(
        `Phát hành kỳ lương thành công! (${res.publishedSlipCount} nhân viên đã có thể xem phiếu lương)`,
        'success'
      );
      setIsPublishModalOpen(false);
      await fetchDetail();
    } catch (err: any) {
      setIsPublishModalOpen(false);
      setActionError({
        message: err.message || 'Không thể phát hành kỳ lương',
        code: err.code,
        details: err.details
      });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Hành động: Thu hồi
  const handleRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevokeError(null);
    if (!revokeReason.trim() || revokeReason.trim().length < 3) {
      setRevokeError('Lý do thu hồi là bắt buộc và phải có ít nhất 3 ký tự');
      return;
    }

    setIsSubmittingAction(true);
    try {
      await revokePayrollPeriod(periodId, revokeReason.trim());
      showToast('Đã thu hồi kỳ lương thành công. Nhân viên sẽ không còn thấy phiếu lương.', 'success');
      setIsRevokeModalOpen(false);
      setRevokeReason('');
      await fetchDetail();
    } catch (err: any) {
      setRevokeError(err.message || 'Không thể thu hồi kỳ lương');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Hành động: Mở lại
  const handleReopen = async () => {
    setIsSubmittingAction(true);
    setActionError(null);
    try {
      await reopenPayrollPeriod(periodId, 'Quản trị viên mở lại để hiệu chỉnh');
      showToast('Đã chuyển kỳ lương về bản nháp thành công để tiếp tục chỉnh sửa.', 'success');
      setIsReopenModalOpen(false);
      await fetchDetail();
    } catch (err: any) {
      setIsReopenModalOpen(false);
      setActionError({ message: err.message || 'Không thể mở lại kỳ lương' });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Hành động: Xóa
  const handleDelete = async () => {
    setIsSubmittingAction(true);
    try {
      await deletePayrollPeriod(periodId);
      showToast('Đã xóa kỳ lương thành công', 'success');
      router.push('/payroll');
    } catch (err: any) {
      setIsDeleteModalOpen(false);
      setActionError({ message: err.message || 'Không thể xóa kỳ lương' });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Chặn truy cập nếu không phải SUPER_ADMIN
  if (isHydrated && !isSuperAdmin) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center" style={{ background: 'var(--fp-bg-base)' }}>
        <div
          className="p-8 rounded-2xl max-w-md w-full flex flex-col items-center shadow-2xl"
          style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
        >
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-4">
            <AlertTriangle size={36} />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Quyền truy cập bị từ chối</h2>
          <p className="text-[var(--fp-text-muted)] text-sm mb-6">
            Chỉ tài khoản Quản trị cấp cao (SUPER_ADMIN) mới có quyền xem và xử lý chi tiết bảng lương.
          </p>
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl font-medium text-sm text-white"
            style={{ background: 'var(--fp-accent)' }}
          >
            Quay lại trang chủ
          </Link>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg-base)' }}>
        <div className="max-w-6xl mx-auto space-y-6 animate-pulse">
          <div className="h-6 w-36 bg-slate-700/50 rounded" />
          <div className="h-10 w-72 bg-slate-700/50 rounded" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 rounded-xl bg-slate-800/40 border border-slate-700/50 p-4" />
            ))}
          </div>
          <div className="h-96 rounded-xl bg-slate-800/40 border border-slate-700/50" />
        </div>
      </main>
    );
  }

  if (error || !period) {
    return (
      <main className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg-base)' }}>
        <div className="max-w-6xl mx-auto space-y-6">
          <Link
            href="/payroll"
            className="inline-flex items-center gap-2 text-sm text-[var(--fp-text-muted)] hover:text-white transition-colors"
          >
            <ArrowLeft size={16} /> Quay lại danh sách kỳ lương
          </Link>
          <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-center space-y-3">
            <AlertCircle size={36} className="mx-auto" />
            <h3 className="text-lg font-bold">{error || 'Không tìm thấy kỳ lương yêu cầu'}</h3>
            <p className="text-sm text-red-400/80">Kỳ lương có thể đã bị xóa hoặc bạn không thuộc tổ chức sở hữu.</p>
            <button
              onClick={fetchDetail}
              className="px-4 py-2 bg-red-500/20 hover:bg-red-500/30 rounded-xl text-sm font-semibold transition-colors"
            >
              Thử lại
            </button>
          </div>
        </div>
      </main>
    );
  }

  const badgeInfo = STATUS_BADGES[period.status] || STATUS_BADGES.DRAFT;
  const BadgeIcon = badgeInfo.icon;

  return (
    <main className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg-base)' }}>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between">
          <Link
            href="/payroll"
            className="inline-flex items-center gap-2 text-sm text-[var(--fp-text-muted)] hover:text-white transition-colors group"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            Danh sách kỳ lương
          </Link>

          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${badgeInfo.class}`}>
            <BadgeIcon size={14} />
            {badgeInfo.label}
          </span>
        </div>

        {/* Tiêu đề & Các nút hành động nghiệp vụ */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b border-[var(--fp-border)]">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              <span className="p-2 rounded-xl bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] border border-[var(--fp-accent)]/20">
                <FileText size={24} />
              </span>
              {period.name}
            </h1>
            <p className="text-[var(--fp-text-muted)] mt-1 text-sm flex items-center gap-3 flex-wrap">
              <span>Tháng {period.month}/{period.year}</span>
              <span>•</span>
              <span>Tạo bởi: {period.creator?.fullName || period.creator?.username || 'Hệ thống'}</span>
              {period.publishedAt && (
                <>
                  <span>•</span>
                  <span>Phát hành lúc: {new Date(period.publishedAt).toLocaleString('vi-VN')}</span>
                </>
              )}
            </p>
          </div>

          {/* Nhóm nút hành động theo trạng thái */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* 1. Trạng thái DRAFT: Nút Phát hành và Nút Xóa */}
            {period.status === 'DRAFT' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(true)}
                  disabled={isSubmittingAction}
                  className="px-3.5 py-2 rounded-xl font-medium text-xs text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition-all flex items-center gap-1.5"
                >
                  <Trash2 size={15} />
                  Xóa kỳ lương
                </button>

                <button
                  type="button"
                  onClick={() => setIsPublishModalOpen(true)}
                  disabled={isSubmittingAction || (period.slips?.length || 0) === 0}
                  className="px-4 py-2 rounded-xl font-semibold text-xs text-white bg-emerald-600 hover:bg-emerald-500 transition-all shadow-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send size={15} />
                  Phát hành bảng lương
                </button>
              </>
            )}

            {/* 2. Trạng thái PUBLISHED: Nút Thu hồi */}
            {period.status === 'PUBLISHED' && (
              <button
                type="button"
                onClick={() => {
                  setRevokeReason('');
                  setRevokeError(null);
                  setIsRevokeModalOpen(true);
                }}
                disabled={isSubmittingAction}
                className="px-4 py-2 rounded-xl font-semibold text-xs text-white bg-red-600 hover:bg-red-500 transition-all shadow-lg flex items-center gap-2"
              >
                <XCircle size={15} />
                Thu hồi bảng lương
              </button>
            )}

            {/* 3. Trạng thái REVOKED: Nút Mở lại */}
            {period.status === 'REVOKED' && (
              <button
                type="button"
                onClick={() => setIsReopenModalOpen(true)}
                disabled={isSubmittingAction}
                className="px-4 py-2 rounded-xl font-semibold text-xs text-white bg-amber-600 hover:bg-amber-500 transition-all shadow-lg flex items-center gap-2"
              >
                <RotateCcw size={15} />
                Mở lại thành bản nháp
              </button>
            )}
          </div>
        </div>

        {/* Khung cảnh báo lỗi hành động nghiệp vụ (Ví dụ: Lương âm hoặc kỳ rỗng) */}
        {actionError && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm space-y-2">
            <div className="flex items-start gap-2 font-semibold text-red-400">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{actionError.message}</span>
            </div>

            {/* Nếu phát hiện lỗi lương âm: Liệt kê chi tiết các phiếu bị lỗi */}
            {actionError.code === 'NEGATIVE_SALARY_DETECTED' && actionError.details && actionError.details.length > 0 && (
              <div className="mt-3 pt-3 border-t border-red-500/20 text-xs">
                <div className="font-semibold text-red-300 mb-2">Danh sách nhân viên bị âm thực lãnh:</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {actionError.details.map((detail) => (
                    <div
                      key={detail.slipId}
                      className="p-2.5 rounded-lg bg-red-950/40 border border-red-500/30 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-medium text-white">{detail.fullName}</div>
                        <div className="text-[11px] text-red-400 font-mono">Mã NV: {detail.employeeCode}</div>
                      </div>
                      <div className="text-right font-bold text-red-400">
                        {formatVND(detail.netSalary)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Thẻ Thống kê Tổng quan (Summary Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            className="p-5 rounded-2xl relative overflow-hidden"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <div className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider mb-2">
              Tổng số phiếu lương
            </div>
            <div className="text-2xl font-bold text-white flex items-baseline gap-2">
              {totals.slipCount}
              <span className="text-xs font-normal text-[var(--fp-text-muted)]">nhân sự</span>
            </div>
          </div>

          <div
            className="p-5 rounded-2xl relative overflow-hidden"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <div className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider mb-2">
              Tổng thu nhập (Gộp)
            </div>
            <div className="text-2xl font-bold text-emerald-400">
              {formatVND(totals.totalIncome)}
            </div>
          </div>

          <div
            className="p-5 rounded-2xl relative overflow-hidden"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <div className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider mb-2">
              Tổng các khoản khấu trừ
            </div>
            <div className="text-2xl font-bold text-amber-400">
              {formatVND(totals.totalDeduction)}
            </div>
          </div>

          <div
            className="p-5 rounded-2xl relative overflow-hidden"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <div className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider mb-2">
              Tổng quỹ thực nhận (Net)
            </div>
            <div className="text-2xl font-bold text-[var(--fp-accent)]">
              {formatVND(totals.netSalary)}
            </div>
          </div>
        </div>

        {/* Danh sách Phiếu lương trong kỳ */}
        <div
          className="rounded-2xl border border-[var(--fp-border)] overflow-hidden shadow-xl"
          style={{ background: 'var(--fp-surface)' }}
        >
          <div className="p-4 border-b border-[var(--fp-border)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="font-bold text-white text-base">Danh sách phiếu lương nhân viên</h3>
              <p className="text-xs text-[var(--fp-text-muted)]">
                Chi tiết thu nhập, giảm trừ và tiền lương thực lĩnh của từng nhân viên
              </p>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                placeholder="Tìm tên, mã NV, phòng ban..."
                value={slipSearch}
                onChange={(e) => setSlipSearch(e.target.value)}
                className="px-3 py-1.5 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-xs w-full sm:w-64 focus:outline-none focus:border-[var(--fp-accent)]"
              />
              {period.status === 'DRAFT' ? (
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 transition-colors border border-emerald-500/30 whitespace-nowrap shadow-sm active:scale-95"
                >
                  <FileSpreadsheet size={14} />
                  Nhập bảng chấm công
                </button>
              ) : (
                <span
                  title="Kỳ lương đã phát hành/thu hồi, việc nhập chấm công đã bị khóa."
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--fp-text-muted)] bg-[var(--fp-bg-base)] border border-[var(--fp-border)] flex items-center gap-1.5 whitespace-nowrap select-none"
                >
                  <Lock size={13} className="text-amber-400" />
                  Đã khóa chấm công
                </span>
              )}
            </div>
          </div>

          {filteredSlips.length === 0 ? (
            <div className="py-12 text-center text-[var(--fp-text-muted)] text-sm space-y-2">
              <Info size={32} className="mx-auto text-slate-600" />
              <p>Chưa có phiếu lương nào trong kỳ này hoặc không khớp với từ khóa tìm kiếm.</p>
              {period.status === 'DRAFT' && (
                <p className="text-xs text-amber-400">
                  ⚠️ Lưu ý: Kỳ lương phải có ít nhất 1 phiếu lương với thực nhận hợp lệ để có thể phát hành.
                </p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)] text-[11px] font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">
                    <th className="p-4">Nhân viên</th>
                    <th className="p-4 text-center" title="Công chuẩn mặc định = Số ngày trong tháng - 2. Ngày công tính lương = min(Thực tế, Chuẩn).">
                      Công chuẩn / Thực (min)
                    </th>
                    <th className="p-4 text-center">Tăng ca (h)</th>
                    <th className="p-4 text-right">Tổng thu nhập</th>
                    <th className="p-4 text-right">Tổng khấu trừ</th>
                    <th className="p-4 text-right">Thực nhận (Net)</th>
                    <th className="p-4 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--fp-border)] text-sm">
                  {filteredSlips.map((slip) => {
                    const isNegative = slip.netSalary < 0;
                    const workMetrics = calculateEffectiveWorkDays(
                      slip.actualWorkDays,
                      slip.standardWorkDays,
                      period.year,
                      period.month
                    );
                    return (
                      <tr key={slip.id} className="hover:bg-[var(--fp-bg-base)]/40 transition-colors">
                        <td className="p-4">
                          <div className="font-semibold text-white flex items-center gap-2">
                            <span className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs text-slate-300">
                              <User size={14} />
                            </span>
                            <div>
                              <div>{slip.user?.fullName || 'Chưa cập nhật tên'}</div>
                              <div className="text-[11px] text-[var(--fp-text-muted)] font-mono">
                                {slip.user?.employeeCode || 'Không có mã'} {slip.user?.department ? `• ${slip.user.department}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="p-4 text-center text-xs">
                          <div className="flex flex-col items-center justify-center gap-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-300 font-mono" title={`Công chuẩn: ${workMetrics.standardWorkDays} công`}>
                                {workMetrics.standardWorkDays}
                              </span>
                              <span className="text-slate-600">/</span>
                              <span className="font-semibold text-white font-mono" title={`Công thực tế từ file: ${workMetrics.actualWorkDays ?? '-'}`}>
                                {workMetrics.actualWorkDays ?? '-'}
                              </span>
                              {workMetrics.isOverStandard && (
                                <span
                                  className="inline-flex items-center text-sky-400 hover:text-sky-300 transition-colors cursor-help"
                                  title={`Công thực tế (${workMetrics.actualWorkDays}) > Công chuẩn (${workMetrics.standardWorkDays}). Tính lương: ${workMetrics.effectiveWorkDays} công. Phần vượt ${workMetrics.overDays} công được chi trả qua Tăng ca.`}
                                >
                                  <Info size={13} />
                                </span>
                              )}
                            </div>
                            {workMetrics.actualWorkDays != null && (
                              <span className="text-[10px] text-[var(--fp-text-muted)] font-mono">
                                Tính: <strong className="text-emerald-400 font-semibold">{workMetrics.effectiveWorkDays}</strong> công
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="p-4 text-center text-xs text-slate-300">
                          {slip.overtimeHours ? `${slip.overtimeHours}h` : '-'}
                        </td>

                        <td className="p-4 text-right font-medium text-emerald-400">
                          {formatVND(slip.totalIncome)}
                        </td>

                        <td className="p-4 text-right font-medium text-amber-400">
                          {formatVND(slip.totalDeduction)}
                        </td>

                        <td className="p-4 text-right">
                          <span className={`font-bold ${isNegative ? 'text-red-400 bg-red-950/40 px-2 py-1 rounded border border-red-500/40' : 'text-[var(--fp-accent)]'}`}>
                            {formatVND(slip.netSalary)}
                            {isNegative && ' ⚠️'}
                          </span>
                        </td>

                        <td className="p-4 text-center">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                            slip.status === 'PUBLISHED'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}>
                            {slip.status === 'PUBLISHED' ? 'Đã phát hành' : 'Bản nháp'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Mục Lịch sử Trạng thái (PayrollStatusHistory) */}
        <div
          className="rounded-2xl border border-[var(--fp-border)] p-6 space-y-4"
          style={{ background: 'var(--fp-surface)' }}
        >
          <div className="flex items-center gap-2 text-white font-bold text-base border-b border-[var(--fp-border)] pb-3">
            <History size={18} className="text-[var(--fp-accent)]" />
            <h3>Lịch sử thay đổi trạng thái kỳ lương</h3>
          </div>

          {!period.statusHistories || period.statusHistories.length === 0 ? (
            <div className="text-xs text-[var(--fp-text-muted)] py-2">
              Kỳ lương này chưa có lịch sử thay đổi trạng thái (hiện đang ở trạng thái khởi tạo DRAFT).
            </div>
          ) : (
            <div className="space-y-3">
              {period.statusHistories.map((history) => (
                <div
                  key={history.id}
                  className="p-3.5 rounded-xl bg-[var(--fp-bg-base)]/80 border border-[var(--fp-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                        {history.fromStatus}
                      </span>
                      <span>➔</span>
                      <span className="px-2 py-0.5 rounded bg-[var(--fp-accent)]/20 text-[var(--fp-accent)] border border-[var(--fp-accent)]/30 font-bold">
                        {history.toStatus}
                      </span>
                      <span className="text-[var(--fp-text-muted)] font-normal ml-2">
                        bởi <span className="text-slate-200">{history.actor?.fullName || history.actor?.username || 'Hệ thống'}</span>
                      </span>
                    </div>

                    {history.reason && (
                      <div className="text-slate-300 bg-black/30 p-2 rounded-lg border border-white/5 mt-1">
                        <span className="text-[var(--fp-text-muted)] font-medium">Lý do: </span>
                        {history.reason}
                      </div>
                    )}
                  </div>

                  <div className="text-[var(--fp-text-muted)] shrink-0 text-right">
                    {new Date(history.createdAt).toLocaleString('vi-VN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal Xác nhận Phát hành */}
        <ConfirmModal
          open={isPublishModalOpen}
          title="Xác nhận phát hành bảng lương"
          message={
            <div className="space-y-3 text-sm">
              <p>
                Sau khi phát hành, toàn bộ <strong className="text-white">{totals.slipCount} phiếu lương</strong> trong
                kỳ <strong className="text-[var(--fp-accent)]">{period.name}</strong> sẽ được công khai.
              </p>

              {/* Tóm tắt thông tin phát hành: số phiếu và tổng thực nhận */}
              <div className="p-3.5 rounded-xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--fp-text-muted)]">Tổng số phiếu lương:</span>
                  <span className="font-semibold text-white">{totals.slipCount} phiếu</span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[var(--fp-border)]">
                  <span className="text-[var(--fp-text-muted)]">Tổng thực nhận (Net):</span>
                  <span className="text-sm font-bold text-[var(--fp-accent)]">{formatVND(totals.netSalary)}</span>
                </div>
              </div>

              {/* Cảnh báo màu vàng nếu có phiếu thực nhận = 0 đ */}
              {zeroSalarySlips.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5">
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-400" />
                  <div className="space-y-0.5">
                    <div className="font-semibold text-amber-200">
                      Có {zeroSalarySlips.length} phiếu thực nhận 0 đ
                    </div>
                    <div className="text-amber-300/80">
                      Hệ thống vẫn cho phép phát hành nếu những nhân viên này không phát sinh lương trong kỳ.
                    </div>
                  </div>
                </div>
              )}

              <p className="text-emerald-400/90 text-xs bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-500/20">
                🔔 Từng nhân viên có phiếu sẽ nhận thông báo &quot;Lương tháng {period.month}/{period.year} đã về&quot; và có thể xem chi tiết phiếu lương trên app di động.
              </p>
            </div>
          }
          confirmText={isSubmittingAction ? 'Đang phát hành...' : 'Xác nhận phát hành'}
          cancelText="Hủy bỏ"
          onConfirm={handlePublish}
          onCancel={() => setIsPublishModalOpen(false)}
        />

        {/* Modal Xác nhận Xóa kỳ lương */}
        <ConfirmModal
          open={isDeleteModalOpen}
          title="Xác nhận xóa kỳ lương"
          message={
            <div className="space-y-2 text-sm text-red-300">
              <p>Bạn có chắc chắn muốn xóa kỳ lương <strong className="text-white">{period.name}</strong>?</p>
              <p className="text-xs">
                Toàn bộ dữ liệu bảng lương và các phiếu lương bên trong sẽ bị xóa vĩnh viễn và không thể khôi phục.
              </p>
            </div>
          }
          confirmText={isSubmittingAction ? 'Đang xóa...' : 'Xóa kỳ lương'}
          cancelText="Hủy bỏ"
          isDestructive={true}
          onConfirm={handleDelete}
          onCancel={() => setIsDeleteModalOpen(false)}
        />

        {/* Modal Mở lại kỳ lương */}
        <ConfirmModal
          open={isReopenModalOpen}
          title="Mở lại kỳ lương thành bản nháp"
          message="Bạn có chắc chắn muốn mở lại kỳ lương này về trạng thái Bản nháp (DRAFT) để tiếp tục chỉnh sửa?"
          confirmText={isSubmittingAction ? 'Đang mở lại...' : 'Mở lại bản nháp'}
          cancelText="Hủy bỏ"
          onConfirm={handleReopen}
          onCancel={() => setIsReopenModalOpen(false)}
        />

        {/* Modal Thu hồi Kỳ lương (Bắt buộc nhập lý do) */}
        {isRevokeModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
            <div
              className="w-full max-w-md rounded-2xl shadow-2xl p-6 relative border border-red-500/30"
              style={{ background: 'var(--fp-surface)' }}
            >
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--fp-border)]">
                <div className="flex items-center gap-2.5 text-red-400">
                  <span className="p-2 rounded-lg bg-red-500/10 border border-red-500/20">
                    <XCircle size={20} />
                  </span>
                  <h3 className="text-lg font-bold text-white">Thu hồi bảng lương</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRevokeModalOpen(false)}
                  className="text-[var(--fp-text-muted)] hover:text-white p-1 rounded-lg transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {revokeError && (
                <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{revokeError}</span>
                </div>
              )}

              <form onSubmit={handleRevoke} className="space-y-4">
                <p className="text-xs text-[var(--fp-text-muted)] leading-relaxed">
                  Khi thu hồi, nhân viên sẽ <strong className="text-white">không còn nhìn thấy</strong> phiếu lương của kỳ này nữa.
                  Lý do thu hồi là bắt buộc và sẽ được ghi nhận vào lịch sử kiểm toán của hệ thống.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-[var(--fp-text-secondary)] mb-1.5">
                    Lý do thu hồi <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    rows={3}
                    placeholder="VD: Phát hiện sai sót trong tính toán ngày công ca đêm..."
                    className="w-full px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-red-500 resize-none"
                    required
                  />
                  <div className="text-[11px] text-[var(--fp-text-muted)] mt-1">Tối thiểu 3 ký tự.</div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsRevokeModalOpen(false)}
                    disabled={isSubmittingAction}
                    className="px-4 py-2 rounded-xl text-sm font-medium text-[var(--fp-text-secondary)] hover:text-white transition-colors"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingAction || revokeReason.trim().length < 3}
                    className="px-5 py-2 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-500 shadow-lg transition-all disabled:opacity-50"
                  >
                    {isSubmittingAction ? 'Đang thu hồi...' : 'Xác nhận thu hồi'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Nhập bảng chấm công */}
        <TimesheetImportModal
          open={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={() => fetchDetail()}
          initialMonth={period.month}
          initialYear={period.year}
        />
      </div>
    </main>
  );
}
