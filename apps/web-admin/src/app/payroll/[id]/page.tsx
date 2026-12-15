'use client';

import React, { useState, useEffect, useMemo, useRef, useSyncExternalStore, useId } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Banknote,
  ArrowLeft,
  XCircle,
  Send,
  RotateCcw,
  Trash2,
  AlertTriangle,
  AlertCircle,
  FileText,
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
  Edit2,
  Users,
  FileCheck2,
  Clock3,
  CalendarX2,
} from '@/icons';
import { getUserInfo, canViewPayroll, canPreparePayroll } from '@/lib/auth';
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
  NegativeSalarySlipDetail,
  calculateEffectiveWorkDays,
  formatPeriodName,
  getSalaryFilePreviewUrlApi,
  replaceSalarySlipFileApi,
  publishSalaryPeriodApi
} from '@/lib/payrollApi';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/providers/ToastProvider';
import { StateBlock } from '@/components/calm/StateBlock';
import { Chip, type ChipTone } from '@/components/calm/Chip';
import TimesheetImportModal from '@/components/payroll/TimesheetImportModal';
import SalaryFilesUploadModal from '@/components/payroll/SalaryFilesUploadModal';
import SlipSalaryItemsModal from '@/components/payroll/SlipSalaryItemsModal';
import SalaryProfileImportModal from '@/components/payroll/SalaryProfileImportModal';
import PayrollPreparation from '@/components/payroll/PayrollPreparation';
import PayrollGuide from '@/components/payroll/PayrollGuide';
import PayrollAdjustments from '@/components/payroll/PayrollAdjustments';
import PayrollSteps from '@/components/payroll/PayrollSteps';
import { standardWorkDays, STANDARD_WORK_DAYS_RULE } from '@/components/payroll/standardWorkDays';
import '@/components/calm/payroll/calm-payroll.css';

const emptySubscribe = () => () => {};

const STATUS_BADGES: Record<PayrollStatus, { label: string; tone: ChipTone }> = {
  DRAFT: { label: 'Bản nháp (DRAFT)', tone: 'warn' },
  PUBLISHED: { label: 'Đã phát hành (PUBLISHED)', tone: 'ok' },
  REVOKED: { label: 'Đã thu hồi (REVOKED)', tone: 'danger' }
};

export default function PayrollPeriodDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();
  const periodId = params?.id as string;
  const revokeTitleId = useId();

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const userInfo = isHydrated ? getUserInfo() : null;
  const isSuperAdmin = userInfo?.role === 'SUPER_ADMIN';
  const canPrepare = canPreparePayroll(userInfo?.role);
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
  const [isPreparationOpen, setIsPreparationOpen] = useState(false);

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
      if (data?.url) {
        window.open(data.url, '_blank', 'noopener');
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
        res.alreadyPublished
          ? 'Phiếu lương kỳ này đã phát hành trước đó. Không gửi lại thông báo.'
          : `Đã phát hành phiếu lương cho ${res.newlyPublishedCount} nhân viên.${res.missingFileSlipCount > 0 ? ` ${res.missingFileSlipCount} người chưa có phiếu nên chưa được gửi.` : ''}`,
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
      <main className="py-ws py-ws--narrow">
        <StateBlock
          kind="forbidden"
          title="Quyền truy cập bị từ chối"
          role={userInfo?.role}
          message="Chỉ tài khoản Kế toán (ACCOUNTANT) hoặc Quản trị cấp cao (SUPER_ADMIN) mới có quyền xem và xử lý chi tiết bảng công / phiếu lương."
          actionLabel="Quay lại trang chủ"
          actionHref="/"
        />
      </main>
    );
  }

  if (loading) {
    return (
      <main className="py-ws py-ws--narrow">
        <StateBlock kind="loading" title="Đang tải chi tiết kỳ công" lines={6} />
      </main>
    );
  }

  if (error || !period) {
    return (
      <main className="py-ws py-ws--narrow">
        <Link href="/payroll" className="py-link">
          <ArrowLeft size={16} aria-hidden="true" /> Quay lại danh sách kỳ công
        </Link>
        <StateBlock
          kind="error"
          title={error || 'Không tìm thấy kỳ công yêu cầu'}
          message="Kỳ công có thể đã bị xóa hoặc bạn không thuộc tổ chức sở hữu."
          actionLabel="Thử lại"
          onAction={fetchDetail}
        />
      </main>
    );
  }

  const badgeInfo = STATUS_BADGES[period.status] || STATUS_BADGES.DRAFT;
  const periodStandard = standardWorkDays(period.year, period.month);
  const missingReady = totals.slipCount - totals.readySalaryCount;

  return (
    <main className="py-ws py-ws--narrow">
      {/* Navigation Breadcrumb + badge + hướng dẫn */}
      <div className="py-row py-row--between">
        <Link
          href={`/timesheets?month=${period.year}-${String(period.month).padStart(2, '0')}&tab=payroll`}
          className="py-link"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Danh sách kỳ công
        </Link>
        <div className="py-row">
          <Chip tone={badgeInfo.tone}>{badgeInfo.label}</Chip>
          <PayrollGuide section="detail" />
        </div>
      </div>

      {/* Tiêu đề & Các nút hành động nghiệp vụ */}
      <div className="py-head" style={{ paddingBottom: 16, borderBottom: '1px solid var(--calm-line)' }}>
        <div className="py-head-text">
          <h1 className="py-h1 py-row" style={{ gap: 10, flexWrap: 'nowrap' }}>
            <span className="py-avatar" aria-hidden="true" style={{ background: 'var(--calm-navy-tint)', color: 'var(--calm-navy)', width: 36, height: 36 }}><FileText size={20} /></span>
            <span>{formatPeriodName(period.name)}</span>
          </h1>
          <p className="py-muted py-row" style={{ margin: '4px 0 0', gap: 8 }}>
            <span>Tháng {period.month}/{period.year}</span>
            <span aria-hidden="true">•</span>
            <span>Tạo bởi: {period.creator?.fullName || period.creator?.username || 'Hệ thống'}</span>
            {period.publishedAt && (
              <>
                <span aria-hidden="true">•</span>
                <span>Phát hành lúc: {new Date(period.publishedAt).toLocaleString('vi-VN')}</span>
              </>
            )}
          </p>
        </div>

        {/* Nhóm nút hành động theo vai trò & trạng thái */}
        <div className="py-row" style={{ gap: 8 }}>
          {/* Nút Hồ sơ lương - ACCOUNTANT + SUPER_ADMIN */}
          <button type="button" onClick={() => setIsSalaryProfileModalOpen(true)} className="calm-btn">
            <Banknote size={15} aria-hidden="true" />
            Hồ sơ lương
          </button>

          {/* Tính phiếu lương từ hồ sơ lương: chỉ khi bảng công và phiếu lương còn nháp (máy chủ cũng chặn). */}
          {canPrepare && period.status === 'DRAFT' && (period.salaryStatus ?? 'DRAFT') === 'DRAFT' && (
            <button
              type="button"
              onClick={() => setIsPreparationOpen(true)}
              disabled={isSubmittingAction || (period.slips?.length || 0) === 0}
              className="calm-btn"
            >
              <FileCheck2 size={15} aria-hidden="true" />
              Tính phiếu lương
            </button>
          )}

          {/* Nút Đính kèm phiếu lương (File) */}
          {canPrepare && (
            <button
              type="button"
              onClick={() => setIsSalaryUploadModalOpen(true)}
              disabled={isSubmittingAction || (period.slips?.length || 0) === 0}
              className="calm-btn"
            >
              <Paperclip size={15} aria-hidden="true" />
              Đính kèm phiếu lương
            </button>
          )}

          {/* Phát hành phiếu lương = duyệt cuối: chỉ SUPER_ADMIN. Kế toán thấy lý do thay cho nút. */}
          {!isSuperAdmin && (
            <span className="calm-caption" role="note" style={{ alignSelf: 'center' }}>
              Kế toán lập phiếu lương; SUPER_ADMIN duyệt và phát hành cho nhân viên.
            </span>
          )}
          {isSuperAdmin && <button
            type="button"
            onClick={() => setIsPublishSalaryModalOpen(true)}
            disabled={isSubmittingAction || (period.slips?.length || 0) === 0 || totals.readySalaryCount === 0}
            className="calm-btn calm-btn--primary"
            title={totals.readySalaryCount === 0 ? 'Cần ít nhất 1 nhân viên có hồ sơ lương hoặc file đính kèm để phát hành' : ''}
          >
            <Sparkles size={15} aria-hidden="true" />
            Phát hành phiếu lương ({totals.readySalaryCount}/{totals.slipCount})
          </button>}

          {/* 1. Trạng thái DRAFT: Nút Phát hành bảng công và Nút Xóa (SUPER_ADMIN) */}
          {isSuperAdmin && period.status === 'DRAFT' && (
            <>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(true)}
                disabled={isSubmittingAction}
                className="calm-btn"
                style={{ color: 'var(--calm-danger-text)', borderColor: 'var(--calm-danger-text)' }}
              >
                <Trash2 size={15} aria-hidden="true" />
                Xóa kỳ công
              </button>

              <button
                type="button"
                onClick={() => setIsPublishModalOpen(true)}
                disabled={isSubmittingAction || (period.slips?.length || 0) === 0}
                className="calm-btn calm-btn--primary"
              >
                <Send size={15} aria-hidden="true" />
                Phát hành bảng công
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
              className="calm-btn"
              style={{ color: 'var(--calm-danger-text)', borderColor: 'var(--calm-danger-text)' }}
            >
              <XCircle size={15} aria-hidden="true" />
              Thu hồi bảng công
            </button>
          )}

          {/* 3. Trạng thái REVOKED: Nút Mở lại (SUPER_ADMIN) */}
          {isSuperAdmin && period.status === 'REVOKED' && (
            <button
              type="button"
              onClick={() => setIsReopenModalOpen(true)}
              disabled={isSubmittingAction}
              className="calm-btn calm-btn--primary"
            >
              <RotateCcw size={15} aria-hidden="true" />
              Mở lại bản nháp
            </button>
          )}
        </div>
      </div>

      {/* Bốn bước của kỳ lương (07/11/2026): nhìn vào là biết kỳ đang ở đâu và ai làm bước tiếp theo */}
      <PayrollSteps facts={{ status: period.status, salaryStatus: period.salaryStatus, slipCount: totals.slipCount, readySalaryCount: totals.readySalaryCount }} viewerIsOwner={isSuperAdmin} />

      {/* Khung cảnh báo lỗi hành động */}
      {actionError && (
        <div className="py-alert py-row" role="alert" style={{ gap: 8, flexWrap: 'nowrap', alignItems: 'flex-start', fontWeight: 600 }}>
          <AlertCircle size={18} aria-hidden="true" style={{ flex: 'none', marginTop: 1 }} />
          <span>{actionError.message}</span>
        </div>
      )}

      {/* Thẻ Thống kê Tổng quan (Summary Cards) */}
      <div className="py-kpis">
        <div className="py-kpi" data-accent="blue">
          <span className="py-kpi-icon" aria-hidden="true"><Users size={18} /></span>
          <span className="py-kpi-k">Tổng số nhân viên</span>
          <div className="py-kpi-v">{totals.slipCount}<small>nhân sự</small></div>
        </div>

        <div className="py-kpi py-kpi--navy" data-accent="green">
          <span className="py-kpi-icon" aria-hidden="true"><FileCheck2 size={18} /></span>
          <span className="py-kpi-k">Phiếu lương sẵn sàng</span>
          <div className="py-kpi-v">{totals.readySalaryCount}<small>/ {totals.slipCount}</small></div>
          {totals.missingProfileCount > 0 && (
            <div className="py-note py-row" style={{ gap: 4, flexWrap: 'nowrap', color: 'var(--calm-warning-text)', marginTop: 4 }}>
              <AlertTriangle size={12} aria-hidden="true" /> {totals.missingProfileCount} chưa có hồ sơ lương
            </div>
          )}
        </div>

        <div className="py-kpi py-kpi--navy" data-accent="violet">
          <span className="py-kpi-icon" aria-hidden="true"><Paperclip size={18} /></span>
          <span className="py-kpi-k">Phiếu lương đính kèm</span>
          <div className="py-kpi-v">{totals.withFileCount}<small>/ {totals.slipCount} có file</small></div>
        </div>

        <div className="py-kpi py-kpi--warn" data-accent="amber">
          <span className="py-kpi-icon" aria-hidden="true"><Clock3 size={18} /></span>
          <span className="py-kpi-k">Tổng giờ tăng ca</span>
          <div className="py-kpi-v">{totals.totalOvertimeHours}<small>giờ</small></div>
        </div>

        <div className="py-kpi py-kpi--danger" data-accent="red">
          <span className="py-kpi-icon" aria-hidden="true"><CalendarX2 size={18} /></span>
          <span className="py-kpi-k">Tổng ngày nghỉ</span>
          <div className="py-kpi-v">{totals.totalLeaveDays}<small>ngày</small></div>
        </div>
      </div>

      {/* Danh sách Bảng công trong kỳ */}
      <section className="py-card" aria-labelledby="py-slips-title">
        <div className="py-card-head py-card-head--top" style={{ alignItems: 'center' }}>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <h3 id="py-slips-title" className="py-h2">Danh sách bảng công nhân viên</h3>
            <p className="py-note" style={{ margin: 0 }}>
              Chi tiết ngày công chuẩn, thực tế, công tính, ngày nghỉ và giờ tăng ca của từng nhân viên
            </p>
          </div>

          <div className="py-row" style={{ gap: 8 }}>
            <input
              type="text"
              className="py-inp"
              style={{ width: 'min(260px, 100%)' }}
              placeholder="Tìm tên, mã NV, phòng ban..."
              value={slipSearch}
              onChange={(e) => setSlipSearch(e.target.value)}
              aria-label="Tìm phiếu lương"
            />
            {period.status === 'DRAFT' ? (
              <button type="button" onClick={() => setIsImportModalOpen(true)} className="calm-btn">
                <FileSpreadsheet size={14} aria-hidden="true" />
                Nhập bảng chấm công
              </button>
            ) : (
              <span className="py-lock" title="Kỳ công đã phát hành/thu hồi, việc nhập chấm công đã bị khóa.">
                <Lock size={13} aria-hidden="true" style={{ color: 'var(--calm-warning-text)' }} />
                Đã khóa chấm công
              </span>
            )}
          </div>
        </div>

        {filteredSlips.length === 0 ? (
          <div className="py-empty py-stack" style={{ gap: 8, alignItems: 'center' }}>
            <Info size={28} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)' }} />
            <p style={{ margin: 0 }}>Chưa có bảng công nào trong kỳ này hoặc không khớp với từ khóa tìm kiếm.</p>
            {period.status === 'DRAFT' && (
              <p className="py-note" style={{ margin: 0, color: 'var(--calm-warning-text)' }}>
                ⚠️ Lưu ý: Kỳ phải có ít nhất 1 bảng công của nhân viên để có thể phát hành.
              </p>
            )}
          </div>
        ) : (
          <div className="py-table-wrap">
            <table className="py-table" style={{ minWidth: 1100 }}>
              <thead>
                <tr>
                  <th scope="col">Nhân viên</th>
                  <th scope="col" className="py-r">Lương thực lãnh & Khoản</th>
                  <th scope="col">Phiếu lương (File)</th>
                  <th scope="col" className="py-c" title={`Công chuẩn = ${STANDARD_WORK_DAYS_RULE} (kỳ này: ${periodStandard} công). Phiếu đã lưu giữ công chuẩn lúc lập. Ngày công tính lương = min(Thực tế, Chuẩn).`}>
                    Công chuẩn / Thực (min)
                  </th>
                  <th scope="col" className="py-c">Nghỉ (ngày / giờ)</th>
                  <th scope="col" className="py-c">Tăng ca (h)</th>
                  <th scope="col" className="py-c">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {filteredSlips.map((slip) => {
                  const workMetrics = calculateEffectiveWorkDays(
                    slip.actualWorkDays,
                    slip.standardWorkDays ?? periodStandard
                  );
                  const hasFile = !!(slip.hasSalaryFile || slip.salaryFileUrl);
                  const initials = (slip.user?.fullName || '?').trim().split(/\s+/).map(w => w[0]).slice(-2).join('').toUpperCase();
                  return (
                    <tr key={slip.id}>
                      <td>
                        <div className="py-row" style={{ gap: 10, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                          <span className="py-avatar" aria-hidden="true">{initials || '?'}</span>
                          <div style={{ minWidth: 0 }}>
                            <div className="py-strong">{slip.user?.fullName || 'Chưa cập nhật tên'}</div>
                            <div className="py-sub py-mono">
                              {slip.user?.employeeCode || 'Không có mã'} {slip.user?.department ? `• ${slip.user.department}` : ''}
                            </div>
                            {!slip.hasSalaryProfile && (
                              <div style={{ marginTop: 4 }}><Chip tone="warn"><AlertTriangle size={11} aria-hidden="true" style={{ verticalAlign: '-1px', marginRight: 4 }} />Chưa có hồ sơ lương</Chip></div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Cột Lương thực lãnh & Các khoản mục */}
                      <td className="py-r">
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                          {slip.hasSalaryProfile || (slip.items && slip.items.length > 0) ? (
                            <>
                              <div className="py-amt py-strong">{formatVND(slip.netSalary)}</div>
                              <div className="py-chips" style={{ justifyContent: 'flex-end' }}>
                                {slip.items?.some((it) => it.isManualOverride) && (
                                  <Chip tone="info"><Sparkles size={10} aria-hidden="true" style={{ verticalAlign: '-1px', marginRight: 4 }} />Đã chỉnh tay</Chip>
                                )}
                                <span className="py-note py-mono">{slip.items?.length || 0} khoản</span>
                              </div>
                            </>
                          ) : (
                            <span className="py-note" style={{ fontStyle: 'italic' }}>Chưa tính</span>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedSlipForItems(slip)}
                            className="calm-btn calm-btn--sm"
                            title="Xem chi tiết các khoản tự tính và chỉnh sửa tay"
                          >
                            <Edit2 size={12} aria-hidden="true" />
                            Xem & Sửa khoản
                          </button>
                        </div>
                      </td>

                      {/* Cột Phiếu lương (File đính kèm) */}
                      <td>
                        <div className="py-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                          {hasFile ? (
                            <>
                              <Chip tone={/pdf/i.test(slip.salaryFileType || '') ? 'danger' : 'info'}>
                                {/pdf/i.test(slip.salaryFileType || '') ? <FileText size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} /> : <FileImage size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />}
                                {/pdf/i.test(slip.salaryFileType || '') ? 'PDF' : 'Ảnh'}
                              </Chip>
                              <button
                                type="button"
                                onClick={() => handlePreviewSalaryFile(slip.id)}
                                disabled={previewingSlipId === slip.id}
                                className="py-iconbtn"
                                title="Xem trước file phiếu lương"
                                aria-label="Xem trước file phiếu lương"
                              >
                                {previewingSlipId === slip.id ? (
                                  <RefreshCw size={13} className="animate-spin" aria-hidden="true" />
                                ) : (
                                  <Eye size={13} aria-hidden="true" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTriggerSingleUpload(slip.id)}
                                disabled={uploadingSlipId === slip.id}
                                className="py-iconbtn"
                                title="Thay file phiếu lương"
                                aria-label="Thay file phiếu lương"
                              >
                                {uploadingSlipId === slip.id ? (
                                  <RefreshCw size={13} className="animate-spin" aria-hidden="true" />
                                ) : (
                                  <Upload size={13} aria-hidden="true" />
                                )}
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="py-note" style={{ fontStyle: 'italic' }}>Chưa có file</span>
                              <button
                                type="button"
                                onClick={() => handleTriggerSingleUpload(slip.id)}
                                disabled={uploadingSlipId === slip.id}
                                className="calm-btn calm-btn--sm"
                                title="Đính kèm file cho nhân viên này"
                              >
                                {uploadingSlipId === slip.id ? (
                                  <RefreshCw size={12} className="animate-spin" aria-hidden="true" />
                                ) : (
                                  <Paperclip size={12} aria-hidden="true" />
                                )}
                                Đính kèm
                              </button>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-c">
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                          <div className="py-row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                            <span className="py-mono py-muted" title={`Công chuẩn: ${workMetrics.standardWorkDays} công`}>
                              {workMetrics.standardWorkDays}
                            </span>
                            <span aria-hidden="true" style={{ color: 'var(--calm-border-control)' }}>/</span>
                            <span className="py-mono py-strong" title={`Công thực tế từ file: ${workMetrics.actualWorkDays ?? '-'}`}>
                              {workMetrics.actualWorkDays ?? '-'}
                            </span>
                            {workMetrics.isOverStandard && (
                              <span
                                style={{ display: 'inline-flex', color: 'var(--calm-navy)', cursor: 'help' }}
                                title={`Công thực tế (${workMetrics.actualWorkDays}) > Công chuẩn (${workMetrics.standardWorkDays}). Tính công: ${workMetrics.effectiveWorkDays} công. Phần vượt ${workMetrics.overDays} công được chi trả qua Tăng ca.`}
                              >
                                <Info size={13} aria-hidden="true" />
                              </span>
                            )}
                          </div>
                          {workMetrics.actualWorkDays != null && (
                            <span className="py-note py-mono">
                              Tính: <strong style={{ color: 'var(--calm-success-text)' }}>{workMetrics.effectiveWorkDays}</strong> công
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-c py-mono">
                        {slip.leaveDays != null || slip.leaveHours != null ? (
                          <span>
                            {slip.leaveDays ?? 0} ngày <span className="py-muted">({slip.leaveHours ?? 0}h)</span>
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>

                      <td className="py-c py-mono">
                        {slip.overtimeHours ? `${slip.overtimeHours}h` : '-'}
                      </td>

                      <td className="py-c">
                        <div className="py-chips" style={{ flexDirection: 'column', alignItems: 'center' }}>
                          <Chip tone={slip.status === 'PUBLISHED' ? 'ok' : 'mute'}>
                            Công: {slip.status === 'PUBLISHED' ? 'Đã phát hành' : 'Bản nháp'}
                          </Chip>
                          {hasFile && (
                            <Chip tone={slip.salaryStatus === 'PUBLISHED' ? 'info' : 'warn'}>
                              Lương: {slip.salaryStatus === 'PUBLISHED' ? 'Đã phát hành' : 'Chưa phát hành'}
                            </Chip>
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
      </section>

      <PayrollAdjustments periodId={periodId} slips={period.slips || []} role={userInfo?.role} />

      {/* Mục Lịch sử Trạng thái (PayrollStatusHistory) */}
      <section className="py-card" aria-labelledby="py-history-title">
        <div className="py-card-head" style={{ borderBottom: '1px solid var(--calm-line)' }}>
          <History size={18} aria-hidden="true" style={{ color: 'var(--calm-navy)' }} />
          <h3 id="py-history-title" className="py-h2">Lịch sử thay đổi trạng thái kỳ công</h3>
        </div>

        {!period.statusHistories || period.statusHistories.length === 0 ? (
          <div className="py-card-body py-note">
            Kỳ công này chưa có lịch sử thay đổi trạng thái (hiện đang ở trạng thái khởi tạo DRAFT).
          </div>
        ) : (
          <div className="py-card-body py-stack">
            {period.statusHistories.map((history) => (
              <div key={history.id} className="py-card py-card--pad py-card--sunken py-row py-row--between" style={{ alignItems: 'flex-start' }}>
                <div className="py-stack" style={{ gap: 6, flex: '1 1 320px', minWidth: 0 }}>
                  <div className="py-row" style={{ gap: 8 }}>
                    <Chip tone="mute">{history.fromStatus}</Chip>
                    <span aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)' }}>→</span>
                    <Chip tone="info">{history.toStatus}</Chip>
                    <span className="py-muted">
                      bởi <span className="py-strong" style={{ color: 'var(--calm-ink)' }}>{history.actor?.fullName || history.actor?.username || 'Hệ thống'}</span>
                    </span>
                  </div>

                  {history.reason && (
                    <div className="py-card py-card--pad" style={{ padding: '8px 10px' }}>
                      <span className="py-muted">Lý do: </span>
                      {history.reason}
                    </div>
                  )}
                </div>

                <div className="py-note" style={{ flex: 'none' }}>
                  {new Date(history.createdAt).toLocaleString('vi-VN')}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal Xác nhận Phát hành */}
      <ConfirmModal
        open={isPublishModalOpen}
        title="Xác nhận phát hành bảng công"
        message={
          <div className="space-y-3 text-sm">
            <p>
              Sau khi phát hành, toàn bộ <strong className="text-[var(--calm-ink)]">{totals.slipCount} nhân viên</strong> trong
              kỳ <strong className="text-[var(--fp-accent)]">{formatPeriodName(period.name)}</strong> sẽ có thể xem bảng công trên ứng dụng di động.
            </p>

            {/* Tóm tắt thông tin phát hành: số nhân viên */}
            <div className="p-3.5 rounded-xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--fp-text-muted)]">Tổng số nhân viên nhận bảng công:</span>
                <span className="font-semibold text-[var(--calm-ink)]">{totals.slipCount} nhân sự</span>
              </div>
            </div>

            <p className="text-[var(--calm-success-text)] text-xs bg-[var(--calm-success-tint)] p-2.5 rounded-lg">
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
          <div className="space-y-2 text-sm text-[var(--calm-danger-text)]">
            <p>Bạn có chắc chắn muốn xóa kỳ công <strong className="text-[var(--calm-ink)]">{formatPeriodName(period.name)}</strong>?</p>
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
        <div className="py-modal-bg">
          <div className="py-modal py-modal--md py-card--danger" role="dialog" aria-modal="true" aria-labelledby={revokeTitleId} style={{ border: '1px solid var(--calm-danger-text)' }}>
            <div className="py-modal-head">
              <div className="py-row" style={{ gap: 10, flexWrap: 'nowrap', color: 'var(--calm-danger-text)' }}>
                <span className="py-avatar" aria-hidden="true" style={{ background: 'var(--calm-danger-tint)', color: 'var(--calm-danger-text)' }}><XCircle size={18} /></span>
                <h3 id={revokeTitleId} className="py-modal-title" style={{ color: 'var(--calm-ink)' }}>Thu hồi bảng công</h3>
              </div>
              <button type="button" onClick={() => setIsRevokeModalOpen(false)} className="py-iconbtn" aria-label="Đóng thu hồi bảng công">
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {revokeError && (
              <div className="py-alert py-row" role="alert" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <AlertCircle size={16} aria-hidden="true" style={{ flex: 'none' }} />
                <span>{revokeError}</span>
              </div>
            )}

            <form onSubmit={handleRevoke} className="py-stack">
              <p className="py-muted" style={{ margin: 0 }}>
                Khi thu hồi, nhân viên sẽ <strong style={{ color: 'var(--calm-ink)' }}>không còn nhìn thấy</strong> bảng công của kỳ này nữa.
                Lý do thu hồi là bắt buộc và sẽ được ghi nhận vào lịch sử kiểm toán của hệ thống.
              </p>

              <label className="py-field">
                <span className="py-lbl">Lý do thu hồi <span style={{ color: 'var(--calm-danger-text)' }}>*</span></span>
                <textarea
                  className="py-inp"
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  rows={3}
                  placeholder="VD: Phát hiện sai sót trong tính toán ngày công ca đêm..."
                  required
                />
                <span className="py-note" style={{ marginTop: 4 }}>Tối thiểu 3 ký tự.</span>
              </label>

              <div className="py-modal-foot">
                <button type="button" onClick={() => setIsRevokeModalOpen(false)} disabled={isSubmittingAction} className="calm-btn">
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAction || revokeReason.trim().length < 3}
                  className="calm-btn"
                  style={{ background: 'var(--calm-danger-text)', borderColor: 'var(--calm-danger-text)', color: 'var(--calm-on-navy)' }}
                  aria-busy={isSubmittingAction}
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
                <span className="font-semibold text-[var(--calm-ink)]">{totals.slipCount} nhân sự</span>
              </div>
              <div className="flex items-center justify-between text-[var(--calm-success-text)]">
                <span>Số phiếu sẵn sàng phát hành:</span>
                <span className="font-bold">{totals.readySalaryCount} phiếu</span>
              </div>
              {missingReady > 0 && (
                <div className="flex items-center justify-between text-[var(--calm-warning-text)]">
                  <span>Số phiếu chưa có hồ sơ lương / file:</span>
                  <span className="font-bold">{missingReady} nhân sự</span>
                </div>
              )}
            </div>

            {missingReady > 0 && (
              <p className="text-[var(--calm-warning-text)] text-xs bg-[var(--calm-warning-tint)] p-2.5 rounded-lg">
                ⚠️ {missingReady} nhân sự chưa có hồ sơ lương hoặc file đính kèm sẽ không nhận được phiếu lương đợt này. Bạn có thể bổ sung hồ sơ lương hoặc đính kèm file và phát hành bổ sung sau.
              </p>
            )}

            <p className="text-[var(--calm-success-text)] text-xs bg-[var(--calm-success-tint)] p-2.5 rounded-lg">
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

      {/* Drawer Xem & Chỉnh tay khoản mục phiếu lương (ACCOUNTANT + SUPER_ADMIN) */}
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

      {/* Tính phiếu lương: kế toán lưu nháp; chỉ SUPER_ADMIN có nút gửi luôn cho nhân viên. */}
      {isPreparationOpen && (
        <PayrollPreparation
          key={period.id}
          periodId={period.id}
          onClose={() => setIsPreparationOpen(false)}
          onSaved={() => { void fetchDetail(); showToast('Đã lưu phiếu lương nháp. Kiểm tra rồi phát hành khi sẵn sàng.', 'success'); }}
          onPublish={isSuperAdmin ? () => publishSalaryPeriodApi(period.id) : undefined}
          onSent={() => { void fetchDetail(); }}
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
    </main>
  );
}
