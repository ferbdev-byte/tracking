'use client';

import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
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
  Lock,
  Paperclip,
  Eye,
  Upload,
  FileImage,
  Sparkles,
  RefreshCw,
  Edit2
} from 'lucide-react';
import { getUserInfo, canViewPayroll } from '@/lib/auth';
import {
  getPayrollPeriodDetail,
  publishPayrollPeriod,
  revokePayrollPeriod,
  reopenPayrollPeriod,
  deletePayrollPeriod,
  PayrollPeriodDetail,
  PayrollSlipItem,
  PayrollStatus,
  formatVND,
  PayrollApiError,
  NegativeSalarySlipDetail,
  calculateEffectiveWorkDays,
  formatPeriodName,
  getSalaryFilePreviewUrlApi,
  replaceSalarySlipFileApi,
  publishSalaryPeriodApi
} from '@/lib/payrollApi';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/providers/ToastProvider';
import EmptyState3D from '@/components/ui/EmptyState3D';
import TimesheetImportModal from '@/components/payroll/TimesheetImportModal';
import PayrollPreparation from '@/components/payroll/PayrollPreparation';
import SalaryFilesUploadModal from '@/components/payroll/SalaryFilesUploadModal';
import SlipSalaryItemsModal from '@/components/payroll/SlipSalaryItemsModal';
import SalaryProfileImportModal from '@/components/payroll/SalaryProfileImportModal';
import PayrollGuide from '@/components/payroll/PayrollGuide';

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
  const [showExtraColumns, setShowExtraColumns] = useState(false);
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
  const isAccountantOrAdmin = isHydrated ? canViewPayroll(userInfo?.role) : false;

  const [period, setPeriod] = useState<PayrollPeriodDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{
    message: string;
    code?: string;
    details?: NegativeSalarySlipDetail[];
  } | null>(null);

  // Modal States
  const [isPreparationOpen, setIsPreparationOpen] = useState(false);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);

  // Salary Files & Salary Publish States
  const [isSalaryUploadModalOpen, setIsSalaryUploadModalOpen] = useState(false);
  const [isPublishSalaryModalOpen, setIsPublishSalaryModalOpen] = useState(false);
  const [previewingSlipId, setPreviewingSlipId] = useState<string | null>(null);
  const [uploadingSlipId, setUploadingSlipId] = useState<string | null>(null);
  const [targetSlipForReplace, setTargetSlipForReplace] = useState<string | null>(null);
  const singleFileInputRef = useRef<HTMLInputElement>(null);

  // Modal xem/sửa khoản mục & import hồ sơ lương (ACCOUNTANT + SUPER_ADMIN)
  const [selectedSlipForItems, setSelectedSlipForItems] = useState<PayrollSlipItem | null>(null);
  const [isSalaryProfileModalOpen, setIsSalaryProfileModalOpen] = useState(false);

  // Revoke Modal với input bắt buộc lý do
  const [isRevokeModalOpen, setIsRevokeModalOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // Search slip filter
  const [slipSearch, setSlipSearch] = useState('');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const fetchDetail = async () => {
    if (!isAccountantOrAdmin || !periodId) {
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
      setError(err.message || 'Lỗi khi tải chi tiết kỳ công');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isHydrated && isAccountantOrAdmin && periodId) {
      fetchDetail();
    } else if (isHydrated && !isAccountantOrAdmin) {
      setLoading(false);
    }
  }, [isHydrated, isAccountantOrAdmin, periodId]);

  const openedImportedPeriod = useRef(false);
  useEffect(() => {
    if (!period || openedImportedPeriod.current) return;
    openedImportedPeriod.current = true;
    if (period.status === 'DRAFT' && period.salaryStatus !== 'PUBLISHED') setIsPreparationOpen(true);
  }, [period]);

  // Thống kê tổng quan từ danh sách slips
  const totals = useMemo(() => {
    if (!period?.slips) return {
      slipCount: 0,
      totalOvertimeHours: 0,
      totalLeaveDays: 0,
      withFileCount: 0,
      missingFileCount: 0,
      readySalaryCount: 0,
      missingProfileCount: 0
    };
    return period.slips.reduce(
      (acc, s) => {
        acc.slipCount += 1;
        acc.totalOvertimeHours += Number(s.overtimeHours || 0);
        acc.totalLeaveDays += Number(s.leaveDays || 0);
        if (s.hasSalaryFile || s.salaryFileUrl) {
          acc.withFileCount += 1;
        } else {
          acc.missingFileCount += 1;
        }
        if (!s.hasSalaryProfile) {
          acc.missingProfileCount += 1;
        }
        const isReadyForSalary = Boolean(s.hasSalaryFile || s.salaryFileUrl || s.hasSalaryProfile || (s.items && s.items.length > 0));
        if (isReadyForSalary) {
          acc.readySalaryCount += 1;
        }
        return acc;
      },
      {
        slipCount: 0,
        totalOvertimeHours: 0,
        totalLeaveDays: 0,
        withFileCount: 0,
        missingFileCount: 0,
        readySalaryCount: 0,
        missingProfileCount: 0
      }
    );
  }, [period?.slips]);

  // Hành động Xem trước file phiếu lương
  const handlePreviewSalaryFile = async (slipId: string) => {
    setPreviewingSlipId(slipId);
    try {
      const data = await getSalaryFilePreviewUrlApi(slipId);
      if (data?.signedUrl) {
        window.open(data.signedUrl, '_blank');
      } else {
        showToast('Không lấy được đường dẫn xem trước file', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Không thể xem trước file phiếu lương', 'error');
    } finally {
      setPreviewingSlipId(null);
    }
  };

  // Hành động Thay file / Đính kèm file đơn lẻ
  const handleTriggerSingleUpload = (slipId: string) => {
    setTargetSlipForReplace(slipId);
    if (singleFileInputRef.current) {
      singleFileInputRef.current.value = '';
      singleFileInputRef.current.click();
    }
  };

  const handleSingleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !targetSlipForReplace) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast('File vượt quá kích thước cho phép (tối đa 5MB)', 'error');
      return;
    }

    setUploadingSlipId(targetSlipForReplace);
    try {
      await replaceSalarySlipFileApi(targetSlipForReplace, file);
      showToast('Đã cập nhật file phiếu lương cho nhân viên thành công', 'success');
      await fetchDetail();
    } catch (err: any) {
      showToast(err.message || 'Không thể thay file phiếu lương', 'error');
    } finally {
      setUploadingSlipId(null);
      setTargetSlipForReplace(null);
    }
  };

  // Hành động Phát hành phiếu lương
  const handlePublishSalary = async () => {
    setIsSubmittingAction(true);
    setActionError(null);
    try {
      const res = await publishSalaryPeriodApi(periodId);
      showToast(
        `Phát hành phiếu lương thành công! (${res.readySlips} phiếu sẵn sàng được phát hành, ${res.missingSlips} nhân viên chưa đủ dữ liệu)`,
        'success'
      );
      setIsPublishSalaryModalOpen(false);
      await fetchDetail();
    } catch (err: any) {
      setIsPublishSalaryModalOpen(false);
      setActionError({
        message: err.message || 'Không thể phát hành phiếu lương',
        code: err.code
      });
    } finally {
      setIsSubmittingAction(false);
    }
  };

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
        `Phát hành bảng công thành công! (${res.publishedSlipCount} nhân viên đã có thể xem bảng công)`,
        'success'
      );
      setIsPublishModalOpen(false);
      await fetchDetail();
    } catch (err: any) {
      setIsPublishModalOpen(false);
      setActionError({
        message: err.message || 'Không thể phát hành bảng công',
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
      showToast('Đã thu hồi bảng công thành công. Nhân viên sẽ không còn thấy bảng công.', 'success');
      setIsRevokeModalOpen(false);
      setRevokeReason('');
      await fetchDetail();
    } catch (err: any) {
      setRevokeError(err.message || 'Không thể thu hồi bảng công');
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
      showToast('Đã chuyển bảng công về bản nháp thành công để tiếp tục chỉnh sửa.', 'success');
      setIsReopenModalOpen(false);
      await fetchDetail();
    } catch (err: any) {
      setIsReopenModalOpen(false);
      setActionError({ message: err.message || 'Không thể mở lại bảng công' });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Hành động: Xóa
  const handleDelete = async () => {
    setIsSubmittingAction(true);
    try {
      await deletePayrollPeriod(periodId);
      showToast('Đã xóa kỳ công thành công', 'success');
      router.push('/payroll');
    } catch (err: any) {
      setIsDeleteModalOpen(false);
      setActionError({ message: err.message || 'Không thể xóa kỳ công' });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Chặn truy cập nếu không phải ACCOUNTANT hoặc SUPER_ADMIN
  if (isHydrated && !isAccountantOrAdmin) {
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
            Chỉ tài khoản Kế toán (ACCOUNTANT) hoặc Quản trị cấp cao (SUPER_ADMIN) mới có quyền xem và xử lý chi tiết bảng công / phiếu lương.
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
            <ArrowLeft size={16} /> Quay lại danh sách kỳ công
          </Link>
          <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-center space-y-3">
            <AlertCircle size={36} className="mx-auto" />
            <h3 className="text-lg font-bold">{error || 'Không tìm thấy kỳ công yêu cầu'}</h3>
            <p className="text-sm text-red-400/80">Kỳ công có thể đã bị xóa hoặc bạn không thuộc tổ chức sở hữu.</p>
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
            href={`/timesheets?month=${period.year}-${String(period.month).padStart(2, '0')}&tab=payroll`}
            className="inline-flex items-center gap-2 text-sm text-[var(--fp-text-muted)] hover:text-white transition-colors group"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            Danh sách kỳ công
          </Link>

          <div className="flex items-center gap-3"><PayrollGuide section="detail" /><span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${badgeInfo.class}`}>
            <BadgeIcon size={14} />
            {badgeInfo.label}
          </span></div>
        </div>

        {/* Tiêu đề & Các nút hành động nghiệp vụ */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b border-[var(--fp-border)]">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              <span className="p-2 rounded-xl bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] border border-[var(--fp-accent)]/20">
                <FileText size={24} />
              </span>
              {formatPeriodName(period.name)}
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

          {/* Nhóm nút hành động theo vai trò & trạng thái */}
          <details className="text-sm"><summary className="cursor-pointer px-4 py-3 rounded-xl border border-[var(--fp-border)] text-[var(--fp-text-primary)] font-semibold">Gửi công/lương & thao tác kỳ</summary><div className="flex items-center gap-3 flex-wrap mt-3 p-3 rounded-xl border border-[var(--fp-border)]">
            {/* Nút Hồ sơ lương - ACCOUNTANT + SUPER_ADMIN */}
            <button
              type="button"
              onClick={() => setIsSalaryProfileModalOpen(true)}
              className="px-3.5 py-2 rounded-xl font-medium text-xs text-indigo-300 hover:text-white bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 transition-all flex items-center gap-1.5 shadow-sm"
            >
              <Banknote size={15} />
              Hồ sơ lương
            </button>

            {/* Nút Đính kèm phiếu lương (File) - SUPER_ADMIN */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setIsSalaryUploadModalOpen(true)}
                disabled={isSubmittingAction || (period.slips?.length || 0) === 0}
                className="px-3.5 py-2 rounded-xl font-medium text-xs text-sky-400 hover:text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                <Paperclip size={15} />
                Đính kèm phiếu cũ (tùy chọn)
              </button>
            )}

            {/* Nút Phát hành phiếu lương - ACCOUNTANT + SUPER_ADMIN */}
            <button
              type="button"
              onClick={() => setIsPublishSalaryModalOpen(true)}
              disabled={isSubmittingAction || period.salaryStatus === 'PUBLISHED' || (period.slips?.length || 0) === 0 || totals.readySalaryCount === 0}
              className="px-3.5 py-2 rounded-xl font-semibold text-xs text-white bg-indigo-600 hover:bg-indigo-500 transition-all shadow-lg flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              title={totals.readySalaryCount === 0 ? 'Cần ít nhất 1 nhân viên có hồ sơ lương hoặc file đính kèm để phát hành' : ''}
            >
              <Sparkles size={15} />
              {period.salaryStatus === 'PUBLISHED' ? 'Đã phát hành phiếu lương' : `2. Gửi phiếu lương (${totals.readySalaryCount}/${totals.slipCount})`}
            </button>

            {/* 1. Trạng thái DRAFT: Nút Phát hành bảng công và Nút Xóa (SUPER_ADMIN) */}
            {isSuperAdmin && period.status === 'DRAFT' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(true)}
                  disabled={isSubmittingAction}
                  className="px-3.5 py-2 rounded-xl font-medium text-xs text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition-all flex items-center gap-1.5"
                >
                  <Trash2 size={15} />
                  Xóa kỳ công
                </button>

                <button
                  type="button"
                  onClick={() => setIsPublishModalOpen(true)}
                  disabled={isSubmittingAction || (period.slips?.length || 0) === 0}
                  className="px-4 py-2 rounded-xl font-semibold text-xs text-white bg-emerald-600 hover:bg-emerald-500 transition-all shadow-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send size={15} />
                  1. Gửi bảng công cho nhân viên
                </button>
              </>
            )}

            {/* 2. Trạng thái PUBLISHED: Nút Thu hồi bảng công (SUPER_ADMIN) */}
            {isSuperAdmin && period.status === 'PUBLISHED' && (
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
                Thu hồi bảng công
              </button>
            )}

            {/* 3. Trạng thái REVOKED: Nút Mở lại (SUPER_ADMIN) */}
            {isSuperAdmin && period.status === 'REVOKED' && (
              <button
                type="button"
                onClick={() => setIsReopenModalOpen(true)}
                disabled={isSubmittingAction}
                className="px-4 py-2 rounded-xl font-semibold text-xs text-white bg-amber-600 hover:bg-amber-500 transition-all shadow-lg flex items-center gap-2"
              >
                <RotateCcw size={15} />
                Mở lại bản nháp
              </button>
            )}
          </div></details>
        </div>

        <section className="rounded-2xl p-5 border border-[var(--fp-border)] flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-lg font-bold">Bảng công & phát phiếu theo nhân viên</h2><p className="text-sm text-[var(--fp-text-secondary)] mt-2">Nhập Excel, kiểm tra ngày công / tăng ca, tích người cần gửi rồi phát phiếu.</p></div><div className="flex gap-3">{isSuperAdmin && period.status === 'DRAFT' && <button type="button" onClick={() => setIsImportModalOpen(true)} className="px-4 py-3 border rounded-xl">Nhập Excel</button>}{period.status === 'DRAFT' && period.salaryStatus !== 'PUBLISHED' && <button type="button" onClick={() => setIsPreparationOpen(true)} className="px-5 py-3 bg-[var(--fp-accent)] rounded-xl">Mở danh sách & chọn người phát phiếu</button>}</div></section>
        {isPreparationOpen && <PayrollPreparation key={period.id} periodId={period.id} onPublish={ids => publishSalaryPeriodApi(periodId, ids)} onSent={() => { showToast('Đã tạo và phát hành phiếu lương. Kế toán chuyển tiền thủ công sau bước này.', 'success'); }} onClose={() => { setIsPreparationOpen(false); void fetchDetail(); }} onSaved={() => { void fetchDetail(); showToast('Đã lưu phiếu lương nháp. Kiểm tra rồi phát hành khi sẵn sàng.', 'success'); }} />}
        {/* Khung cảnh báo lỗi hành động */}
        {actionError && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm flex items-start gap-2 font-semibold text-red-400">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{actionError.message}</span>
          </div>
        )}

        {/* Thẻ Thống kê Tổng quan (Summary Cards) */}
        <details className="rounded-xl border border-[var(--fp-border)] p-3"><summary className="text-sm cursor-pointer">{totals.slipCount} nhân viên · {totals.readySalaryCount} phiếu lương sẵn sàng <span className="text-[var(--fp-text-muted)]"> · Xem thống kê</span></summary><div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-3">
          <div
            className="p-5 rounded-2xl relative overflow-hidden"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <div className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider mb-2">
              Tổng số nhân viên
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
              Phiếu lương sẵn sàng
            </div>
            <div className="text-2xl font-bold text-indigo-400 flex items-baseline gap-2">
              {totals.readySalaryCount}
              <span className="text-xs font-normal text-[var(--fp-text-muted)]">
                / {totals.slipCount}
              </span>
            </div>
            {totals.missingProfileCount > 0 && (
              <div className="text-[11px] text-amber-400 mt-1 flex items-center gap-1">
                <AlertTriangle size={12} /> {totals.missingProfileCount} chưa có hồ sơ lương
              </div>
            )}
          </div>

          <div
            className="p-5 rounded-2xl relative overflow-hidden"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <div className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider mb-2">
              Phiếu lương đính kèm
            </div>
            <div className="text-2xl font-bold text-sky-400 flex items-baseline gap-2">
              {totals.withFileCount}
              <span className="text-xs font-normal text-[var(--fp-text-muted)]">
                / {totals.slipCount} có file
              </span>
            </div>
          </div>

          <div
            className="p-5 rounded-2xl relative overflow-hidden"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <div className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider mb-2">
              Tổng giờ tăng ca
            </div>
            <div className="text-2xl font-bold text-amber-400 flex items-baseline gap-2">
              {totals.totalOvertimeHours}
              <span className="text-xs font-normal text-[var(--fp-text-muted)]">giờ</span>
            </div>
          </div>

          <div
            className="p-5 rounded-2xl relative overflow-hidden"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <div className="text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider mb-2">
              Tổng ngày nghỉ
            </div>
            <div className="text-2xl font-bold text-rose-400 flex items-baseline gap-2">
              {totals.totalLeaveDays}
              <span className="text-xs font-normal text-[var(--fp-text-muted)]">ngày</span>
            </div>
          </div>
        </div></details>

        <style>{'[data-payroll-summary][data-expanded="false"] table :is(th,td):nth-child(3),[data-payroll-summary][data-expanded="false"] table :is(th,td):nth-child(5){display:none}'}</style>
        {/* Danh sách Bảng công trong kỳ */}
        <div data-payroll-summary data-expanded={showExtraColumns}
          className="rounded-2xl border border-[var(--fp-border)] overflow-hidden shadow-xl"
          style={{ background: 'var(--fp-surface)' }}
        >
          <div className="p-4 border-b border-[var(--fp-border)] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="font-bold text-white text-base">Kiểm tra từng nhân viên</h3>
              <p className="text-xs text-[var(--fp-text-muted)]">
                Kiểm tra công, tiền thực lãnh và trạng thái. Bấm Xem & Sửa khoản để xem chi tiết phiếu.
              </p>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--fp-text-secondary)]"><input type="checkbox" checked={showExtraColumns} onChange={e => setShowExtraColumns(e.target.checked)} />Thêm nghỉ phép & file</label>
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
                  title="Kỳ công đã phát hành/thu hồi, việc nhập chấm công đã bị khóa."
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
              <p>Chưa có bảng công nào trong kỳ này hoặc không khớp với từ khóa tìm kiếm.</p>
              {period.status === 'DRAFT' && (
                <p className="text-xs text-amber-400">
                  ⚠️ Lưu ý: Kỳ phải có ít nhất 1 bảng công của nhân viên để có thể phát hành.
                </p>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)] text-[11px] font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">
                    <th className="p-4">Nhân viên</th>
                    <th className="p-4 text-right">Lương thực lãnh & Khoản</th>
                    <th className="p-4">Phiếu lương (File)</th>
                    <th className="p-4 text-center" title="Công chuẩn theo dữ liệu đã lưu; luồng nhập và chuẩn bị mới dùng 28 công. Công tính lương tối đa bằng công chuẩn. Tăng ca tính riêng.">
                      Công chuẩn / Thực tế
                    </th>
                    <th className="p-4 text-center">Nghỉ (ngày / giờ)</th>
                    <th className="p-4 text-center">Tăng ca (h)</th>
                    <th className="p-4 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--fp-border)] text-sm">
                  {filteredSlips.map((slip) => {
                    const workMetrics = calculateEffectiveWorkDays(
                      slip.actualWorkDays,
                      slip.standardWorkDays,
                      period.year,
                      period.month
                    );
                    const hasFile = !!(slip.hasSalaryFile || slip.salaryFileUrl);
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
                              {!slip.hasSalaryProfile && (
                                <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                  <AlertTriangle size={11} /> Chưa có hồ sơ lương
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Cột Lương thực lãnh & Các khoản mục */}
                        <td className="p-4 text-right">
                          <div className="flex flex-col items-end gap-1">
                            {slip.hasSalaryProfile || (slip.items && slip.items.length > 0) ? (
                              <>
                                <div className="font-bold text-white font-mono text-sm">
                                  {formatVND(slip.netSalary)}
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                  {slip.items?.some((it) => it.isManualOverride) && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                      <Sparkles size={10} /> Đã chỉnh tay
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {slip.items?.length || 0} khoản
                                  </span>
                                </div>
                              </>
                            ) : (
                              <span className="text-xs text-[var(--fp-text-muted)] italic">Chưa tính</span>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedSlipForItems(slip)}
                              className="mt-1 px-2.5 py-1 rounded-lg text-xs font-medium text-indigo-300 hover:text-white bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 transition-colors flex items-center gap-1"
                              title="Xem chi tiết các khoản tự tính và chỉnh sửa tay"
                            >
                              <Edit2 size={12} />
                              Xem & Sửa khoản
                            </button>
                          </div>
                        </td>

                        {/* Cột Phiếu lương (File đính kèm) */}
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            {hasFile ? (
                              <>
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                                    slip.salaryFileType === 'pdf'
                                      ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                      : 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                                  }`}
                                >
                                  {slip.salaryFileType === 'pdf' ? <FileText size={13} /> : <FileImage size={13} />}
                                  {slip.salaryFileType === 'pdf' ? 'PDF' : 'Ảnh'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handlePreviewSalaryFile(slip.id)}
                                  disabled={previewingSlipId === slip.id}
                                  className="p-1.5 rounded-lg text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors border border-slate-700"
                                  title="Xem trước file phiếu lương"
                                >
                                  {previewingSlipId === slip.id ? (
                                    <RefreshCw size={13} className="animate-spin" />
                                  ) : (
                                    <Eye size={13} />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTriggerSingleUpload(slip.id)}
                                  disabled={uploadingSlipId === slip.id}
                                  className="p-1.5 rounded-lg text-slate-300 hover:text-amber-400 bg-slate-800 hover:bg-slate-700 transition-colors border border-slate-700"
                                  title="Thay file phiếu lương"
                                >
                                  {uploadingSlipId === slip.id ? (
                                    <RefreshCw size={13} className="animate-spin" />
                                  ) : (
                                    <Upload size={13} />
                                  )}
                                </button>
                              </>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-[var(--fp-text-muted)] italic">Chưa có file</span>
                                <button
                                  type="button"
                                  onClick={() => handleTriggerSingleUpload(slip.id)}
                                  disabled={uploadingSlipId === slip.id}
                                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--fp-accent)] hover:text-white bg-[var(--fp-accent)]/10 hover:bg-[var(--fp-accent)]/30 border border-[var(--fp-accent)]/20 transition-colors flex items-center gap-1"
                                  title="Đính kèm file cho nhân viên này"
                                >
                                  {uploadingSlipId === slip.id ? (
                                    <RefreshCw size={12} className="animate-spin" />
                                  ) : (
                                    <Paperclip size={12} />
                                  )}
                                  Đính kèm
                                </button>
                              </div>
                            )}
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
                                  title={`Công thực tế (${workMetrics.actualWorkDays}) > Công chuẩn (${workMetrics.standardWorkDays}). Tính công: ${workMetrics.effectiveWorkDays} công. Phần vượt ${workMetrics.overDays} công được chi trả qua Tăng ca.`}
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

                        <td className="p-4 text-center text-xs text-slate-300 font-mono">
                          {slip.leaveDays != null || slip.leaveHours != null ? (
                            <span>
                              {slip.leaveDays ?? 0} ngày <span className="text-slate-500">({slip.leaveHours ?? 0}h)</span>
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>

                        <td className="p-4 text-center text-xs text-slate-300 font-mono">
                          {slip.overtimeHours ? `${slip.overtimeHours}h` : '-'}
                        </td>

                        <td className="p-4 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              slip.status === 'PUBLISHED'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                            }`}>
                              Công: {slip.status === 'PUBLISHED' ? 'Đã phát hành' : 'Bản nháp'}
                            </span>
                            {hasFile && (
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                slip.salaryStatus === 'PUBLISHED'
                                  ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              }`}>
                                Lương: {slip.salaryStatus === 'PUBLISHED' ? 'Đã phát hành' : 'Chưa phát hành'}
                              </span>
                            )}
                          </div>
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
            <h3>Lịch sử thay đổi trạng thái kỳ công</h3>
          </div>

          {!period.statusHistories || period.statusHistories.length === 0 ? (
            <div className="text-xs text-[var(--fp-text-muted)] py-2">
              Kỳ công này chưa có lịch sử thay đổi trạng thái (hiện đang ở trạng thái khởi tạo DRAFT).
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
          title="Xác nhận phát hành bảng công"
          message={
            <div className="space-y-3 text-sm">
              <p>
                Sau khi phát hành, toàn bộ <strong className="text-white">{totals.slipCount} nhân viên</strong> trong
                kỳ <strong className="text-[var(--fp-accent)]">{formatPeriodName(period.name)}</strong> sẽ có thể xem bảng công trên ứng dụng di động.
              </p>

              {/* Tóm tắt thông tin phát hành: số nhân viên */}
              <div className="p-3.5 rounded-xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--fp-text-muted)]">Tổng số nhân viên nhận bảng công:</span>
                  <span className="font-semibold text-white">{totals.slipCount} nhân sự</span>
                </div>
              </div>

              <p className="text-emerald-400/90 text-xs bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-500/20">
                🔔 Từng nhân viên sẽ nhận thông báo &quot;Bảng công đã có - Bảng công tháng {period.month}/{period.year} đã có&quot;.
              </p>
            </div>
          }
          confirmText={isSubmittingAction ? 'Đang phát hành...' : 'Xác nhận phát hành'}
          cancelText="Hủy bỏ"
          onConfirm={handlePublish}
          onCancel={() => setIsPublishModalOpen(false)}
        />

        {/* Modal Xác nhận Xóa kỳ công */}
        <ConfirmModal
          open={isDeleteModalOpen}
          title="Xác nhận xóa kỳ công"
          message={
            <div className="space-y-2 text-sm text-red-300">
              <p>Bạn có chắc chắn muốn xóa kỳ công <strong className="text-white">{formatPeriodName(period.name)}</strong>?</p>
              <p className="text-xs">
                Toàn bộ dữ liệu bảng công bên trong sẽ bị xóa vĩnh viễn và không thể khôi phục.
              </p>
            </div>
          }
          confirmText={isSubmittingAction ? 'Đang xóa...' : 'Xóa kỳ công'}
          cancelText="Hủy bỏ"
          isDestructive={true}
          onConfirm={handleDelete}
          onCancel={() => setIsDeleteModalOpen(false)}
        />

        {/* Modal Mở lại kỳ công */}
        <ConfirmModal
          open={isReopenModalOpen}
          title="Mở lại kỳ công thành bản nháp"
          message="Bạn có chắc chắn muốn mở lại kỳ công này về trạng thái Bản nháp (DRAFT) để tiếp tục chỉnh sửa?"
          confirmText={isSubmittingAction ? 'Đang mở lại...' : 'Mở lại bản nháp'}
          cancelText="Hủy bỏ"
          onConfirm={handleReopen}
          onCancel={() => setIsReopenModalOpen(false)}
        />

        {/* Modal Thu hồi Kỳ công (Bắt buộc nhập lý do) */}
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
                  <h3 className="text-lg font-bold text-white">Thu hồi bảng công</h3>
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
                  Khi thu hồi, nhân viên sẽ <strong className="text-white">không còn nhìn thấy</strong> bảng công của kỳ này nữa.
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
          standardWorkDays={28}
          open={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={() => fetchDetail()}
          initialMonth={period.month}
          initialYear={period.year}
        />

        {/* Input file ẩn cho thay thế / đính kèm file đơn lẻ */}
        <input
          ref={singleFileInputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp"
          className="hidden"
          onChange={handleSingleFileChange}
        />

        {/* Modal Xác nhận Phát hành Phiếu lương */}
        <ConfirmModal
          open={isPublishSalaryModalOpen}
          title="Xác nhận phát hành phiếu lương"
          message={
            <div className="space-y-3 text-sm">
              <p>
                Sau khi phát hành, những nhân viên đã có hồ sơ lương/khoản tính toán hoặc file đính kèm trong kỳ{' '}
                <strong className="text-[var(--fp-accent)]">{formatPeriodName(period.name)}</strong> sẽ
                có thể xem trực tiếp phiếu lương chi tiết trên ứng dụng di động.
              </p>

              <div className="p-3.5 rounded-xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--fp-text-muted)]">Tổng số nhân sự trong kỳ:</span>
                  <span className="font-semibold text-white">{totals.slipCount} nhân sự</span>
                </div>
                <div className="flex items-center justify-between text-emerald-400">
                  <span>Số phiếu sẵn sàng phát hành:</span>
                  <span className="font-bold">{totals.readySalaryCount} phiếu</span>
                </div>
                {totals.slipCount - totals.readySalaryCount > 0 && (
                  <div className="flex items-center justify-between text-amber-400">
                    <span>Số phiếu chưa có hồ sơ lương / file:</span>
                    <span className="font-bold">{totals.slipCount - totals.readySalaryCount} nhân sự</span>
                  </div>
                )}
              </div>

              {totals.slipCount - totals.readySalaryCount > 0 && (
                <p className="text-amber-400/90 text-xs bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20">
                  ⚠️ {totals.slipCount - totals.readySalaryCount} nhân sự chưa có hồ sơ lương hoặc file đính kèm sẽ không nhận được phiếu lương đợt này. Bạn có thể bổ sung hồ sơ lương hoặc đính kèm file và phát hành bổ sung sau.
                </p>
              )}

              <p className="text-emerald-400/90 text-xs bg-emerald-500/10 p-2.5 rounded-lg border border-emerald-500/20">
                🔔 Từng nhân viên được phát hành sẽ nhận thông báo: &quot;Lương đã về - Lương tháng {period.month}/{period.year} đã về&quot;.
              </p>
            </div>
          }
          confirmText={isSubmittingAction ? 'Đang phát hành...' : `Xác nhận phát hành (${totals.readySalaryCount} phiếu)`}
          cancelText="Hủy bỏ"
          onConfirm={handlePublishSalary}
          onCancel={() => setIsPublishSalaryModalOpen(false)}
        />

        {/* Modal Tải lên nhiều file phiếu lương */}
        <SalaryFilesUploadModal
          open={isSalaryUploadModalOpen}
          onClose={() => setIsSalaryUploadModalOpen(false)}
          periodId={periodId}
          periodName={formatPeriodName(period.name)}
          slips={period.slips || []}
          onSuccess={() => fetchDetail()}
        />

        {/* Modal Xem & Chỉnh tay khoản mục phiếu lương (ACCOUNTANT + SUPER_ADMIN) */}
        {selectedSlipForItems && (
          <SlipSalaryItemsModal
            slip={selectedSlipForItems}
            isPeriodDraft={period.salaryStatus !== 'PUBLISHED'}
            onClose={() => setSelectedSlipForItems(null)}
            onUpdated={async () => {
              setSelectedSlipForItems(null);
              await fetchDetail();
            }}
          />
        )}

        {/* Modal Nhập hồ sơ lương từ Excel / Dán bảng (ACCOUNTANT + SUPER_ADMIN) */}
        {isSalaryProfileModalOpen && (
          <SalaryProfileImportModal
            onClose={() => setIsSalaryProfileModalOpen(false)}
            onSuccess={async () => {
              setIsSalaryProfileModalOpen(false);
              await fetchDetail();
            }}
          />
        )}
      </div>
    </main>
  );
}
