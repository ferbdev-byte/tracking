'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Info,
  Calendar,
  Search,
  Filter,
  Check,
  RefreshCw,
  HelpCircle
} from 'lucide-react';
import { parseTimesheetFile, ParsedTimesheetResult, ParsedTimesheetRow } from '@/lib/timesheetParser';
import {
  importTimesheetApi,
  getPayrollPeriods,
  PayrollPeriodSummary,
  getDefaultStandardWorkDays,
  PayrollApiError,
  formatPeriodName
} from '@/lib/payrollApi';
import { authFetch } from '@/lib/auth';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/providers/ToastProvider';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface TimesheetImportModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (periodId: string) => void;
  initialMonth?: number;
  initialYear?: number;
}

interface AccountInfo {
  id: string;
  employeeCode: string | null;
  fullName: string | null;
  isActive: boolean;
}

export default function TimesheetImportModal({
  open,
  onClose,
  onSuccess,
  initialMonth,
  initialYear
}: TimesheetImportModalProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedData, setParsedData] = useState<ParsedTimesheetResult | null>(null);

  // Tháng và năm áp dụng (khởi tạo từ file hoặc prop)
  const [selectedMonth, setSelectedMonth] = useState<number>(initialMonth || new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(initialYear || new Date().getFullYear());

  // Danh sách tài khoản trong tổ chức để so khớp xem trước (preview)
  const [accountsMap, setAccountsMap] = useState<Map<string, AccountInfo>>(new Map());
  const [periods, setPeriods] = useState<PayrollPeriodSummary[]>([]);
  const [loadingContext, setLoadingContext] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);

  // Bộ lọc bảng preview
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewTab, setPreviewTab] = useState<'ALL' | 'MATCHED' | 'UNMATCHED' | 'WARNINGS'>('ALL');

  // Submit states
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [ackDuplicateOverwrite, setAckDuplicateOverwrite] = useState(false);

  // Tải danh sách accounts và kỳ lương khi modal mở
  useEffect(() => {
    if (!open) {
      setSelectedFile(null);
      setParsedData(null);
      setParseError(null);
      setSubmitError(null);
      setAckDuplicateOverwrite(false);
      return;
    }

    let isMounted = true;
    const fetchContext = async () => {
      setLoadingContext(true);
      setContextError(null);
      try {
        const [accRes, periodsData] = await Promise.all([
          authFetch(`${API_URL}/api/v1/admin/accounts`).then((r) => (r.ok ? r.json() : null)),
          getPayrollPeriods().catch(() => [])
        ]);

        if (isMounted) {
          // Không có danh sách nhân viên thì mọi dòng sẽ hiện "không khớp" mà không rõ lý do
          if (!accRes) setContextError('Không tải được danh sách nhân viên nên chưa khớp được mã NV. Đóng và mở lại để thử lại.');
          if (accRes && Array.isArray(accRes.data || accRes)) {
            const list: AccountInfo[] = accRes.data || accRes;
            const map = new Map<string, AccountInfo>();
            for (const item of list) {
              if (item.employeeCode) {
                map.set(item.employeeCode.trim().toUpperCase(), item);
              }
            }
            setAccountsMap(map);
          }
          if (Array.isArray(periodsData)) {
            setPeriods(periodsData);
          }
        }
      } catch (err) {
        console.error('Error fetching context for import:', err);
        if (isMounted) setContextError('Không tải được danh sách nhân viên nên chưa khớp được mã NV. Đóng và mở lại để thử lại.');
      } finally {
        if (isMounted) setLoadingContext(false);
      }
    };

    fetchContext();

    return () => {
      isMounted = false;
    };
  }, [open]);

  // Kiểm tra tình trạng kỳ lương tương ứng với tháng/năm đã chọn
  const targetPeriod = useMemo(() => {
    return periods.find((p) => p.month === selectedMonth && p.year === selectedYear) || null;
  }, [periods, selectedMonth, selectedYear]);

  // Xử lý nạp và đọc file
  const handleFileProcess = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setParseError('Chỉ chấp nhận tệp định dạng Excel (.xlsx)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setParseError('Dung lượng tệp vượt quá giới hạn cho phép (tối đa 5MB)');
      return;
    }

    setParsing(true);
    setParseError(null);
    setSubmitError(null);
    setAckDuplicateOverwrite(false);

    try {
      const result = await parseTimesheetFile(file);
      setSelectedFile(file);
      setParsedData(result);
      setSelectedMonth(result.month);
      setSelectedYear(result.year);
    } catch (err: any) {
      console.error('Lỗi đọc file chấm công:', err);
      setParseError(err.message || 'Không thể đọc nội dung file Excel');
      setSelectedFile(null);
      setParsedData(null);
    } finally {
      setParsing(false);
    }
  };

  // Drag & drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = () => {
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileProcess(files[0]);
    }
  };

  // Thống kê so khớp cho bảng preview (Chỉ client preview, backend tự khớp lại khi nạp)
  const evaluatedRows = useMemo(() => {
    if (!parsedData) return [];

    return parsedData.rows.map((row) => {
      const cleanCode = row.employeeCode.trim().toUpperCase();
      const account = accountsMap.get(cleanCode);

      let status: 'MATCHED' | 'NOT_FOUND' | 'INACTIVE' = 'NOT_FOUND';
      let statusLabel = 'Không tìm thấy Mã NV';

      if (account) {
        if (account.isActive) {
          status = 'MATCHED';
          statusLabel = 'Khớp';
        } else {
          status = 'INACTIVE';
          statusLabel = 'Tài khoản vô hiệu';
        }
      }

      return {
        ...row,
        matchStatus: status,
        matchStatusLabel: statusLabel,
        matchedAccount: account
      };
    });
  }, [parsedData, accountsMap]);

  // Bộ lọc bảng preview
  const filteredPreviewRows = useMemo(() => {
    return evaluatedRows.filter((r) => {
      if (previewTab === 'MATCHED' && r.matchStatus !== 'MATCHED') return false;
      if (previewTab === 'UNMATCHED' && r.matchStatus === 'MATCHED') return false;
      if (previewTab === 'WARNINGS' && r.warnings.length === 0) return false;

      if (previewSearch.trim()) {
        const q = previewSearch.toLowerCase();
        const matchCode = r.employeeCode.toLowerCase().includes(q);
        const matchName = r.fullName.toLowerCase().includes(q);
        const matchDept = r.department?.toLowerCase().includes(q);
        if (!matchCode && !matchName && !matchDept) return false;
      }
      return true;
    });
  }, [evaluatedRows, previewTab, previewSearch]);

  const summaryStats = useMemo(() => {
    const total = evaluatedRows.length;
    const matched = evaluatedRows.filter((r) => r.matchStatus === 'MATCHED').length;
    const unmatched = total - matched;
    const hasWarnings = evaluatedRows.filter((r) => r.warnings.length > 0).length;
    return { total, matched, unmatched, hasWarnings };
  }, [evaluatedRows]);

  // Xử lý nút bấm "Áp dụng"
  const handleApplyClick = () => {
    setSubmitError(null);

    if (summaryStats.matched === 0) {
      setSubmitError('Không có nhân viên nào khớp mã trong file để nhập chấm công.');
      return;
    }

    // Nếu kỳ lương đã tồn tại nhưng không phải DRAFT thì từ chối ngay
    if (targetPeriod && targetPeriod.status !== 'DRAFT') {
      setSubmitError(
        `Kỳ công Tháng ${selectedMonth}/${selectedYear} đang ở trạng thái '${targetPeriod.status}'. Chỉ có thể nhập chấm công vào kỳ Bản nháp (DRAFT).`
      );
      return;
    }

    // Nếu kỳ lương đã tồn tại và đã có phiếu, yêu cầu xác nhận ghi đè 3 trường
    if (targetPeriod && targetPeriod.slipCount > 0) {
      setIsConfirmOpen(true);
      return;
    }

    // Ngược lại thực hiện luôn
    executeImport();
  };

  const executeImport = async () => {
    if (!parsedData) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const matchedOnlyRows = evaluatedRows
        .filter((r) => r.matchStatus === 'MATCHED')
        .map((r) => ({
          employeeCode: r.employeeCode,
          fullName: r.fullName,
          standardWorkDays: r.standardWorkDays,
          actualWorkDays: r.actualWorkDays,
          overtimeHours: r.overtimeHours,
          leaveDays: r.leaveDays,
          leaveHours: r.leaveHours
        }));

      if (matchedOnlyRows.length === 0) {
        setSubmitError('Không có nhân viên nào có trạng thái "Khớp" để nhập chấm công.');
        return;
      }

      const res = await importTimesheetApi(selectedMonth, selectedYear, matchedOnlyRows);

      showToast(
        `Nhập chấm công thành công! Đã cập nhật ${res.matchedCount} nhân viên vào kỳ ${res.periodName}.`,
        'success'
      );

      setIsConfirmOpen(false);
      onClose();
      onSuccess(res.periodId);
    } catch (err: any) {
      setSubmitError(err.message || 'Lỗi khi nhập bảng chấm công lên hệ thống');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-[var(--fp-border)]"
        style={{ background: 'var(--fp-surface)' }}
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--fp-border)] shrink-0 bg-[var(--fp-bg-base)]/50">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] border border-[var(--fp-accent)]/20">
              <FileSpreadsheet size={22} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                Nhập bảng chấm công từ Excel
              </h2>
              <p className="text-xs text-[var(--fp-text-muted)]">
                Đọc dữ liệu chấm công từ file .xlsx để cập nhật ngày công và giờ tăng ca cho kỳ lương
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--fp-text-muted)] hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Nội dung Modal (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Lỗi chung nếu có */}
          {(parseError || submitError || contextError) && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-3">
              <AlertCircle size={20} className="shrink-0" />
              <div className="flex-1 font-medium">{parseError || submitError || contextError}</div>
              <button
                type="button"
                onClick={() => {
                  setParseError(null);
                  setSubmitError(null);
                  setContextError(null);
                }}
                className="text-red-400/80 hover:text-red-300"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Khung Kéo Thả / Chọn Tệp */}
          {!parsedData ? (
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-4 ${
                isDragging
                  ? 'border-[var(--fp-accent)] bg-[var(--fp-accent)]/5 scale-[0.99]'
                  : 'border-[var(--fp-border)] hover:border-slate-500 bg-[var(--fp-bg-base)]/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleFileProcess(e.target.files[0]);
                  }
                }}
              />

              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shadow-inner">
                {parsing ? <RefreshCw size={28} className="animate-spin" /> : <Upload size={28} />}
              </div>

              <div>
                <h3 className="text-base font-semibold text-white">
                  {parsing ? 'Đang phân tích bảng chấm công...' : 'Kéo thả file bảng chấm công vào đây'}
                </h3>
                <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                  hoặc bấm vào khung để chọn file từ máy tính (định dạng <strong className="text-slate-300">.xlsx</strong>, tối đa 5MB)
                </p>
              </div>

              <div className="text-[11px] text-[var(--fp-text-muted)] max-w-md bg-slate-900/60 p-3 rounded-xl border border-slate-800 text-left space-y-1">
                <div className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <HelpCircle size={13} className="text-[var(--fp-accent)]" /> Cấu trúc file hỗ trợ:
                </div>
                <div>• Tiêu đề có "THÁNG MM NĂM YYYY" (tự động nhận diện kỳ lương)</div>
                <div>• Bảng chứa cột: <span className="font-mono text-slate-300">STT, Mã NV, Họ tên, Tổng công, Công chuẩn, Tăng ca</span></div>
                <div>• Bảng 2 bên dưới: hỗ trợ giờ tăng ca từng ngày nếu Bảng 1 thiếu</div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Thông tin tệp & Kỳ lương áp dụng */}
              <div
                className="p-4 rounded-xl border border-[var(--fp-border)] flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                style={{ background: 'var(--fp-bg-base)' }}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                    <FileSpreadsheet size={20} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      <span>{parsedData.fileName}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        {summaryStats.total} dòng nhân sự
                      </span>
                    </div>
                    <div className="text-xs text-[var(--fp-text-muted)] mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>
                        Công chuẩn mặc định: <strong className="text-white">{parsedData.defaultStandardWorkDays}</strong> công
                      </span>
                      {parsedData.extractedFromTitle ? (
                        <span className="text-emerald-400">✓ Tự động nhận diện từ tiêu đề file</span>
                      ) : (
                        <span className="text-amber-400">⚠️ Chọn thủ công tháng/năm</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Chọn Tháng/Năm áp dụng */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--fp-text-muted)] whitespace-nowrap">Áp dụng cho kỳ:</span>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                      className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-[var(--fp-accent)]"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          Tháng {m}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                      className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-[var(--fp-accent)]"
                    >
                      {[selectedYear - 1, selectedYear, selectedYear + 1].map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setParsedData(null);
                      setAckDuplicateOverwrite(false);
                    }}
                    className="p-1.5 text-xs text-[var(--fp-text-muted)] hover:text-white transition-colors ml-2"
                    title="Chọn file khác"
                  >
                    Đổi file
                  </button>
                </div>
              </div>

              {/* Thông báo tình trạng Kỳ công theo tháng/năm đã chọn */}
              <div>
                {!targetPeriod ? (
                  <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-300 text-xs flex items-center gap-2.5">
                    <Info size={16} className="shrink-0 text-sky-400" />
                    <div>
                      Kỳ công chưa tồn tại trên hệ thống: <strong className="text-white font-semibold">Sẽ tự động tạo kỳ "Bảng công Tháng {selectedMonth}/{selectedYear}" (Bản nháp DRAFT)</strong> và nạp các bảng công nhân viên khớp.
                    </div>
                  </div>
                ) : targetPeriod.status === 'DRAFT' ? (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-center gap-2.5">
                    <AlertTriangle size={16} className="shrink-0 text-amber-400" />
                    <div>
                      Kỳ công <strong className="text-white">{formatPeriodName(targetPeriod.name)}</strong> đã tồn tại (hiện có {targetPeriod.slipCount} bảng công ở Bản nháp). Khi áp dụng, hệ thống sẽ <strong className="text-white">cập nhật các trường Công chuẩn, Công thực tế, Nghỉ, Tăng ca</strong> cho nhân viên khớp.
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs flex items-center gap-2.5">
                    <AlertCircle size={16} className="shrink-0 text-red-400" />
                    <div>
                      Kỳ công <strong className="text-white">{formatPeriodName(targetPeriod.name)}</strong> hiện đang ở trạng thái <strong className="uppercase">{targetPeriod.status}</strong>. Hệ thống không cho phép nhập chấm công vào kỳ đã phát hành hoặc thu hồi.
                    </div>
                  </div>
                )}
              </div>

              {/* Cảnh báo Mã NV trùng lặp trong file và yêu cầu xác nhận ghi đè */}
              {parsedData.duplicateCodesInFile.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={16} className="shrink-0 text-amber-400 mt-0.5" />
                    <div>
                      Phát hiện <strong className="text-white font-semibold">{parsedData.duplicateCodesInFile.length} mã nhân viên</strong> xuất hiện nhiều lần trong Bảng 1 ({parsedData.duplicateCodesInFile.join(', ')}). Theo quy tắc, <span className="text-white underline font-medium">dòng sau sẽ ghi đè dòng trước</span>.
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 cursor-pointer pt-0.5 text-white font-medium select-none bg-amber-500/15 p-2 rounded-lg border border-amber-500/25 hover:bg-amber-500/20 transition-colors">
                    <input
                      type="checkbox"
                      checked={ackDuplicateOverwrite}
                      onChange={(e) => setAckDuplicateOverwrite(e.target.checked)}
                      className="w-4 h-4 rounded border-amber-400 bg-slate-900 text-amber-500 focus:ring-amber-400 accent-amber-500 cursor-pointer"
                    />
                    <span>Tôi xác nhận: Dòng sau sẽ ghi đè dòng trước</span>
                  </label>
                </div>
              )}

              {/* Thanh Thống kê Nhanh & Bộ lọc Tab */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('ALL')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                      previewTab === 'ALL'
                        ? 'bg-slate-700 text-white shadow-sm'
                        : 'bg-slate-800/60 text-slate-400 hover:text-white'
                    }`}
                  >
                    Tất cả ({summaryStats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('MATCHED')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      previewTab === 'MATCHED'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-800/60 text-slate-400 hover:text-white'
                    }`}
                  >
                    <CheckCircle2 size={13} className="text-emerald-400" />
                    Khớp ({summaryStats.matched})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('UNMATCHED')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      previewTab === 'UNMATCHED'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : 'bg-slate-800/60 text-slate-400 hover:text-white'
                    }`}
                  >
                    <AlertTriangle size={13} className="text-amber-400" />
                    Không khớp ({summaryStats.unmatched})
                  </button>
                  {summaryStats.hasWarnings > 0 && (
                    <button
                      type="button"
                      onClick={() => setPreviewTab('WARNINGS')}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                        previewTab === 'WARNINGS'
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                          : 'bg-slate-800/60 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Info size={13} className="text-sky-400" />
                      Cảnh báo ({summaryStats.hasWarnings})
                    </button>
                  )}
                </div>

                <div className="relative w-full sm:w-60">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                    placeholder="Lọc mã NV, họ tên..."
                    className="w-full pl-8 pr-3 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[var(--fp-accent)]"
                  />
                </div>
              </div>

              {/* BẢNG XEM TRƯỚC (Preview Table) */}
              <div className="border border-[var(--fp-border)] rounded-xl overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[var(--fp-bg-base)] text-[11px] font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider border-b border-[var(--fp-border)] z-10">
                      <tr>
                        <th className="p-3">Mã NV</th>
                        <th className="p-3">Họ tên</th>
                        <th className="p-3 text-center">Công chuẩn</th>
                        <th className="p-3 text-center">Công thực tế</th>
                        <th className="p-3 text-center">Công tính</th>
                        <th className="p-3 text-center">Nghỉ (ngày/giờ)</th>
                        <th className="p-3 text-center">Tăng ca (h)</th>
                        <th className="p-3 text-center">Trạng thái khớp</th>
                        <th className="p-3">Cảnh báo / Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--fp-border)] bg-[var(--fp-surface)]">
                      {filteredPreviewRows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="p-6 text-center text-slate-400">
                            Không có dòng nào khớp với bộ lọc hiện tại.
                          </td>
                        </tr>
                      ) : (
                        filteredPreviewRows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                            <td className="p-3 font-mono font-semibold text-white whitespace-nowrap">
                              {row.employeeCode}
                            </td>
                            <td className="p-3 whitespace-nowrap">
                              <div className="font-medium text-slate-200">{row.fullName || '-'}</div>
                              {row.department && (
                                <div className="text-[10px] text-[var(--fp-text-muted)]">{row.department}</div>
                              )}
                            </td>
                            <td className="p-3 text-center text-slate-300 font-mono">
                              {row.standardWorkDays}
                              {!row.hasStandardWorkDaysInFile && (
                                <span className="text-[10px] text-slate-500 ml-1" title="Tự động tính theo tháng - 2">*</span>
                              )}
                            </td>
                            <td className="p-3 text-center font-mono font-semibold text-white">
                              {row.actualWorkDays}
                            </td>
                            <td className="p-3 text-center font-mono text-emerald-400 font-bold">
                              {row.effectiveWorkDays}
                            </td>
                            <td className="p-3 text-center font-mono text-slate-300 whitespace-nowrap">
                              {row.leaveDays > 0 || row.leaveHours > 0 ? (
                                <span>
                                  {row.leaveDays} ngày <span className="text-slate-500">({row.leaveHours}h)</span>
                                </span>
                              ) : (
                                <span className="text-slate-500">0</span>
                              )}
                            </td>
                            <td className="p-3 text-center font-mono text-amber-300">
                              {row.overtimeHours > 0 ? `${row.overtimeHours}h` : '-'}
                            </td>
                            <td className="p-3 text-center whitespace-nowrap">
                              {row.matchStatus === 'MATCHED' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                  <Check size={11} /> Khớp
                                </span>
                              ) : row.matchStatus === 'INACTIVE' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-500/10 text-red-400 border border-red-500/20">
                                  <X size={11} /> Vô hiệu hóa
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                  Không tìm thấy
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-[11px] leading-tight">
                              {row.warnings.length === 0 ? (
                                <span className="text-slate-500 text-[10px]">—</span>
                              ) : (
                                <div className="space-y-1">
                                  {row.warnings.map((w, wIdx) => (
                                    <div
                                      key={wIdx}
                                      className="flex items-center gap-1 text-[10px] text-sky-300/90"
                                    >
                                      <Info size={11} className="shrink-0 text-sky-400" />
                                      <span>{w}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Ghi chú chân bảng */}
              <div className="text-[11px] text-[var(--fp-text-muted)] flex items-center justify-between flex-wrap gap-2 pt-1">
                <div>
                  * Ô có dấu sao: Công chuẩn tự động tính theo công thức: <strong className="text-slate-300">Số ngày trong tháng - 2</strong>.
                </div>
                <div>
                  Backend sẽ tự động kiểm tra lại tính hợp lệ của từng nhân viên trước khi ghi vào cơ sở dữ liệu.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Modal Buttons */}
        <div className="p-4 border-t border-[var(--fp-border)] shrink-0 bg-[var(--fp-bg-base)]/60 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--fp-text-muted)] hover:text-white hover:bg-slate-800 transition-colors"
          >
            Đóng
          </button>

          {parsedData && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400">
                Sẵn sàng cập nhật <strong className="text-emerald-400">{summaryStats.matched}</strong> nhân viên khớp
              </span>

              {parsedData.duplicateCodesInFile.length > 0 && !ackDuplicateOverwrite && (
                <span className="text-[11px] text-amber-400 hidden sm:inline-block">
                  ⚠️ Cần tích xác nhận ghi đè mã trùng
                </span>
              )}

              <button
                type="button"
                onClick={handleApplyClick}
                disabled={Boolean(
                  submitting ||
                  summaryStats.matched === 0 ||
                  (targetPeriod && targetPeriod.status !== 'DRAFT') ||
                  (parsedData.duplicateCodesInFile.length > 0 && !ackDuplicateOverwrite)
                )}
                title={
                  parsedData.duplicateCodesInFile.length > 0 && !ackDuplicateOverwrite
                    ? 'Vui lòng tích chọn xác nhận quy tắc "Dòng sau sẽ ghi đè dòng trước" phía trên để tiếp tục'
                    : undefined
                }
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-white transition-all shadow-lg flex items-center gap-2 hover:brightness-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'var(--fp-accent)' }}
              >
                {submitting ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    Đang xử lý...
                  </>
                ) : (
                  <>
                    <Check size={14} />
                    Áp dụng vào bảng công
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal Xác nhận ghi đè bảng công khi kỳ đã có sẵn */}
      <ConfirmModal
        open={isConfirmOpen}
        title="Xác nhận cập nhật bảng chấm công"
        message={
          <div className="space-y-2 text-xs text-slate-300">
            <p>
              Kỳ công <strong className="text-white">{formatPeriodName(targetPeriod?.name)}</strong> đã có sẵn <strong className="text-amber-400">{targetPeriod?.slipCount} bảng công</strong>.
            </p>
            <p className="bg-amber-500/10 p-2.5 rounded-lg border border-amber-500/20 text-amber-300">
              ⚠️ Hành động này sẽ cập nhật lại <strong className="text-white">các trường: Công chuẩn, Công thực tế, Nghỉ và Giờ tăng ca</strong> cho <strong className="text-white">{summaryStats.matched} nhân viên</strong> có trong file.
            </p>
            <p>Bạn có chắc chắn muốn tiếp tục áp dụng?</p>
          </div>
        }
        confirmText={submitting ? 'Đang cập nhật...' : 'Xác nhận cập nhật'}
        cancelText="Hủy bỏ"
        onConfirm={executeImport}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </div>
  );
}
