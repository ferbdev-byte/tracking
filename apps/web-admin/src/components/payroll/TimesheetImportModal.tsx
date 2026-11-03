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
  PayrollApiError,
  formatPeriodName
} from '@/lib/payrollApi';
import { authFetch } from '@/lib/auth';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/providers/ToastProvider';
import { standardWorkDays, STANDARD_WORK_DAYS_RULE } from './standardWorkDays';
import '@/components/calm/payroll/calm-payroll.css';
import '@/components/calm/calm-primitives.css';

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
      try {
        const [accRes, periodsData] = await Promise.all([
          authFetch(`${API_URL}/api/v1/admin/accounts`).then((r) => (r.ok ? r.json() : null)),
          getPayrollPeriods().catch(() => [])
        ]);

        if (isMounted) {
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
      // Đọc lần đầu để biết tháng/năm của file, rồi áp công chuẩn của đúng tháng đó (số ngày trong tháng − 4).
      const probe = await parseTimesheetFile(file);
      const result = await parseTimesheetFile(file, { standardWorkDays: standardWorkDays(probe.year, probe.month) });
      parseRun.current += 1;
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

  // Đổi kỳ áp dụng sau khi đọc file: tính lại công chuẩn / ngày nghỉ theo tháng mới (bỏ kết quả đọc cũ hơn).
  const parseRun = useRef(0);
  const changePeriod = async (month: number, year: number) => {
    setSelectedMonth(month);
    setSelectedYear(year);
    if (!selectedFile) return;
    const run = ++parseRun.current;
    setParsing(true);
    setParseError(null);
    try {
      const result = await parseTimesheetFile(selectedFile, { standardWorkDays: standardWorkDays(year, month) });
      if (run === parseRun.current) setParsedData(result);
    } catch (err: any) {
      if (run === parseRun.current) {
        setParseError(err.message || 'Không thể đọc lại file Excel theo kỳ đã chọn');
        setParsedData(null);
        setSelectedFile(null);
      }
    } finally {
      if (run === parseRun.current) setParsing(false);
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
    <div className="py-modal-bg">
      <div
        className="py-modal py-modal--wide max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header Modal */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--calm-line)] shrink-0">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-[8px] bg-[var(--calm-navy-tint)] text-[var(--calm-navy)] border border-[var(--calm-line)]">
              <FileSpreadsheet size={22} />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-[var(--calm-ink)] tracking-tight flex items-center gap-2">
                Nhập bảng chấm công từ Excel
              </h2>
              <p className="text-xs text-[var(--fp-text-muted)]">
                Đọc Excel → đối soát mã nhân viên → xem trước → xác nhận lưu. Công chuẩn = {STANDARD_WORK_DAYS_RULE} (Tháng {selectedMonth}/{selectedYear}: {standardWorkDays(selectedYear, selectedMonth)} công); giờ tăng ca lấy riêng từ file.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-[6px] text-[var(--calm-ink-muted)] hover:text-[var(--calm-ink)] hover:bg-[var(--calm-surface-sunken)] transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Nội dung Modal (Scrollable) */}
        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1 space-y-5">
          {/* Lỗi chung nếu có */}
          {(parseError || submitError) && (
            <div className="py-alert text-xs flex items-center gap-3">
              <AlertCircle size={20} className="shrink-0" />
              <div className="flex-1 font-medium">{parseError || submitError}</div>
              <button
                type="button"
                onClick={() => {
                  setParseError(null);
                  setSubmitError(null);
                }}
                className="text-[var(--calm-danger-text)] opacity-80 hover:opacity-100"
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
              className={`border-2 border-dashed rounded-[10px] p-8 sm:p-12 text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-4 ${
                isDragging
                  ? 'border-[var(--calm-navy)] bg-[var(--calm-navy-tint)]'
                  : 'border-[var(--calm-border-control)] hover:border-[var(--calm-navy)] bg-[var(--calm-canvas)]'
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

              <div className="w-16 h-16 rounded-[12px] bg-[var(--calm-navy-tint)] border border-[var(--calm-line)] text-[var(--calm-navy)] flex items-center justify-center">
                {parsing ? <RefreshCw size={28} className="animate-spin" /> : <Upload size={28} />}
              </div>

              <div>
                <h3 className="text-base font-semibold text-[var(--calm-ink)]">
                  {parsing ? 'Đang phân tích bảng chấm công...' : 'Kéo thả file bảng chấm công vào đây'}
                </h3>
                <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                  hoặc bấm vào khung để chọn file từ máy tính (định dạng <strong className="text-[var(--calm-ink)]">.xlsx</strong>, tối đa 5MB)
                </p>
              </div>

              <div className="py-card py-card--pad text-[11px] text-[var(--fp-text-muted)] max-w-md text-left space-y-1">
                <div className="font-semibold text-[var(--calm-ink)] flex items-center gap-1.5">
                  <HelpCircle size={13} className="text-[var(--calm-navy)]" /> Cấu trúc file hỗ trợ:
                </div>
                <div>• Tiêu đề có "THÁNG MM NĂM YYYY" (tự động nhận diện kỳ lương)</div>
                <div>• Bảng chứa cột: <span className="py-mono text-[var(--calm-ink)]">STT, Mã NV, Họ tên, Tổng công, Công chuẩn, Tăng ca</span></div>
                <div>• Bảng 2 bên dưới: hỗ trợ giờ tăng ca từng ngày nếu Bảng 1 thiếu</div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Thông tin tệp & Kỳ lương áp dụng */}
              <div
                className="py-card py-card--pad py-card--sunken flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-[6px] bg-[var(--calm-success-tint)] border border-[var(--calm-line)] text-[var(--calm-success-text)]">
                    <FileSpreadsheet size={20} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--calm-ink)] flex items-center gap-2">
                      <span>{parsedData.fileName}</span>
                      <span className="calm-chip calm-chip--mute">
                        {summaryStats.total} dòng nhân sự
                      </span>
                    </div>
                    <div className="text-xs text-[var(--fp-text-muted)] mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>
                        Công chuẩn mặc định: <strong className="text-[var(--calm-ink)]">{parsedData.defaultStandardWorkDays}</strong> công
                      </span>
                      {parsedData.extractedFromTitle ? (
                        <span className="text-[var(--calm-success-text)]">✓ Tự động nhận diện từ tiêu đề file</span>
                      ) : (
                        <span className="text-[var(--calm-warning-text)]">⚠️ Chọn thủ công tháng/năm</span>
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
                      onChange={(e) => void changePeriod(parseInt(e.target.value, 10), selectedYear)}
                      className="h-8 px-2.5 bg-[var(--calm-surface)] border border-[var(--calm-border-control)] rounded-[6px] text-xs text-[var(--calm-ink)] focus:border-[var(--calm-navy)]"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          Tháng {m}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedYear}
                      onChange={(e) => void changePeriod(selectedMonth, parseInt(e.target.value, 10))}
                      className="h-8 px-2.5 bg-[var(--calm-surface)] border border-[var(--calm-border-control)] rounded-[6px] text-xs text-[var(--calm-ink)] focus:border-[var(--calm-navy)]"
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
                    className="calm-btn calm-btn--sm ml-2"
                    title="Chọn file khác"
                  >
                    Đổi file
                  </button>
                </div>
              </div>

              {/* Thông báo tình trạng Kỳ công theo tháng/năm đã chọn */}
              <div>
                {!targetPeriod ? (
                  <div className="py-alert py-alert--info text-xs flex items-center gap-2.5">
                    <Info size={16} className="shrink-0 text-[var(--calm-navy)]" />
                    <div>
                      Kỳ công chưa tồn tại trên hệ thống: <strong className="text-[var(--calm-ink)] font-semibold">Sẽ tự động tạo kỳ "Bảng công Tháng {selectedMonth}/{selectedYear}" (Bản nháp DRAFT)</strong> và nạp các bảng công nhân viên khớp.
                    </div>
                  </div>
                ) : targetPeriod.status === 'DRAFT' ? (
                  <div className="py-alert py-alert--warn text-xs flex items-center gap-2.5">
                    <AlertTriangle size={16} className="shrink-0 text-[var(--calm-warning-text)]" />
                    <div>
                      Kỳ công <strong className="text-[var(--calm-ink)]">{formatPeriodName(targetPeriod.name)}</strong> đã tồn tại (hiện có {targetPeriod.slipCount} bảng công ở Bản nháp). Khi áp dụng, hệ thống sẽ <strong className="text-[var(--calm-ink)]">cập nhật các trường Công chuẩn, Công thực tế, Nghỉ, Tăng ca</strong> cho nhân viên khớp.
                    </div>
                  </div>
                ) : (
                  <div className="py-alert text-xs flex items-center gap-2.5">
                    <AlertCircle size={16} className="shrink-0 text-[var(--calm-danger-text)]" />
                    <div>
                      Kỳ công <strong className="text-[var(--calm-ink)]">{formatPeriodName(targetPeriod.name)}</strong> hiện đang ở trạng thái <strong className="uppercase">{targetPeriod.status}</strong>. Hệ thống không cho phép nhập chấm công vào kỳ đã phát hành hoặc thu hồi.
                    </div>
                  </div>
                )}
              </div>

              {/* Cảnh báo Mã NV trùng lặp trong file và yêu cầu xác nhận ghi đè */}
              {parsedData.duplicateCodesInFile.length > 0 && (
                <div className="py-alert py-alert--warn text-xs space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle size={16} className="shrink-0 text-[var(--calm-warning-text)] mt-0.5" />
                    <div>
                      Phát hiện <strong className="text-[var(--calm-ink)] font-semibold">{parsedData.duplicateCodesInFile.length} mã nhân viên</strong> xuất hiện nhiều lần trong Bảng 1 ({parsedData.duplicateCodesInFile.join(', ')}). Theo quy tắc, <span className="text-[var(--calm-ink)] underline font-medium">dòng sau sẽ ghi đè dòng trước</span>.
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 cursor-pointer text-[var(--calm-ink)] font-medium select-none bg-[var(--calm-surface)] p-2 rounded-[6px] border border-[var(--calm-line)] hover:bg-[var(--calm-surface-sunken)] transition-colors">
                    <input
                      type="checkbox"
                      checked={ackDuplicateOverwrite}
                      onChange={(e) => setAckDuplicateOverwrite(e.target.checked)}
                      className="w-4 h-4 rounded accent-[var(--calm-navy)] cursor-pointer"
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
                    className={`px-3 py-1 rounded-[6px] text-xs font-medium border transition-colors ${
                      previewTab === 'ALL'
                        ? 'bg-[var(--calm-navy)] text-[var(--calm-on-navy)] border-[var(--calm-navy)]'
                        : 'bg-[var(--calm-surface)] text-[var(--calm-ink-muted)] border-[var(--calm-line)] hover:text-[var(--calm-ink)] hover:bg-[var(--calm-surface-sunken)]'
                    }`}
                  >
                    Tất cả ({summaryStats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('MATCHED')}
                    className={`px-3 py-1 rounded-[6px] text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                      previewTab === 'MATCHED'
                        ? 'bg-[var(--calm-success-tint)] text-[var(--calm-success-text)] border-[var(--calm-success-text)]'
                        : 'bg-[var(--calm-surface)] text-[var(--calm-ink-muted)] border-[var(--calm-line)] hover:text-[var(--calm-ink)] hover:bg-[var(--calm-surface-sunken)]'
                    }`}
                  >
                    <CheckCircle2 size={13} className="text-[var(--calm-success-text)]" />
                    Khớp ({summaryStats.matched})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('UNMATCHED')}
                    className={`px-3 py-1 rounded-[6px] text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                      previewTab === 'UNMATCHED'
                        ? 'bg-[var(--calm-warning-tint)] text-[var(--calm-warning-text)] border-[var(--calm-warning-text)]'
                        : 'bg-[var(--calm-surface)] text-[var(--calm-ink-muted)] border-[var(--calm-line)] hover:text-[var(--calm-ink)] hover:bg-[var(--calm-surface-sunken)]'
                    }`}
                  >
                    <AlertTriangle size={13} className="text-[var(--calm-warning-text)]" />
                    Không khớp ({summaryStats.unmatched})
                  </button>
                  {summaryStats.hasWarnings > 0 && (
                    <button
                      type="button"
                      onClick={() => setPreviewTab('WARNINGS')}
                      className={`px-3 py-1 rounded-[6px] text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                        previewTab === 'WARNINGS'
                          ? 'bg-[var(--calm-navy-tint)] text-[var(--calm-navy)] border-[var(--calm-navy)]'
                          : 'bg-[var(--calm-surface)] text-[var(--calm-ink-muted)] border-[var(--calm-line)] hover:text-[var(--calm-ink)] hover:bg-[var(--calm-surface-sunken)]'
                      }`}
                    >
                      <Info size={13} className="text-[var(--calm-navy)]" />
                      Cảnh báo ({summaryStats.hasWarnings})
                    </button>
                  )}
                </div>

                <div className="relative w-full sm:w-60">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--calm-ink-subtle)]" />
                  <input
                    type="text"
                    value={previewSearch}
                    onChange={(e) => setPreviewSearch(e.target.value)}
                    placeholder="Lọc mã NV, họ tên..."
                    className="w-full h-8 pl-8 pr-3 bg-[var(--calm-surface)] border border-[var(--calm-border-control)] rounded-[6px] text-xs text-[var(--calm-ink)] placeholder:text-[var(--calm-ink-subtle)] focus:border-[var(--calm-navy)]"
                  />
                </div>
              </div>

              {/* BẢNG XEM TRƯỚC (Preview Table) */}
              <div className="py-card overflow-hidden">
                <div className="py-table-wrap max-h-72 overflow-y-auto">
                  <table className="py-table">
                    <thead className="sticky top-0 bg-[var(--calm-surface-sunken)] border-b border-[var(--calm-line)] z-10">
                      <tr>
                        <th className="text-left">Mã NV</th>
                        <th className="text-left">Họ tên</th>
                        <th className="py-c">Công chuẩn</th>
                        <th className="py-c">Công thực tế</th>
                        <th className="py-c">Công tính</th>
                        <th className="py-c">Nghỉ (ngày/giờ)</th>
                        <th className="py-c">Tăng ca (h)</th>
                        <th className="py-c">Trạng thái khớp</th>
                        <th className="text-left">Cảnh báo / Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs bg-[var(--calm-surface)]">
                      {filteredPreviewRows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-c text-[var(--calm-ink-muted)]">
                            Không có dòng nào khớp với bộ lọc hiện tại.
                          </td>
                        </tr>
                      ) : (
                        filteredPreviewRows.map((row, idx) => (
                          <tr key={idx} className="transition-colors">
                            <td className="py-mono font-semibold text-[var(--calm-ink)] whitespace-nowrap">
                              {row.employeeCode}
                            </td>
                            <td className="whitespace-nowrap">
                              <div className="font-medium text-[var(--calm-ink)]">{row.fullName || '-'}</div>
                              {row.department && (
                                <div className="text-[10px] text-[var(--fp-text-muted)]">{row.department}</div>
                              )}
                            </td>
                            <td className="py-c py-amt text-[var(--calm-ink)]">
                              {row.standardWorkDays}
                              {!row.hasStandardWorkDaysInFile && (
                                <span className="text-[10px] text-[var(--calm-ink-subtle)] ml-1" title={`Công chuẩn = ${STANDARD_WORK_DAYS_RULE}`}>*</span>
                              )}
                            </td>
                            <td className="py-c py-mono font-semibold text-[var(--calm-ink)]">
                              {row.actualWorkDays}
                            </td>
                            <td className="py-c py-mono font-bold text-[var(--calm-success-text)]">
                              {row.effectiveWorkDays}
                            </td>
                            <td className="py-c py-amt text-[var(--calm-ink)] whitespace-nowrap">
                              {row.leaveDays > 0 || row.leaveHours > 0 ? (
                                <span>
                                  {row.leaveDays} ngày <span className="text-[var(--calm-ink-subtle)]">({row.leaveHours}h)</span>
                                </span>
                              ) : (
                                <span className="text-[var(--calm-ink-subtle)]">0</span>
                              )}
                            </td>
                            <td className="py-c py-amt text-[var(--calm-warning-text)]">
                              {row.overtimeHours > 0 ? `${row.overtimeHours}h` : '-'}
                            </td>
                            <td className="py-c whitespace-nowrap">
                              {row.matchStatus === 'MATCHED' ? (
                                <span className="calm-chip calm-chip--ok">
                                  <Check size={11} /> Khớp
                                </span>
                              ) : row.matchStatus === 'INACTIVE' ? (
                                <span className="calm-chip calm-chip--danger">
                                  <X size={11} /> Vô hiệu hóa
                                </span>
                              ) : (
                                <span className="calm-chip calm-chip--warn">
                                  Không tìm thấy
                                </span>
                              )}
                            </td>
                            <td className="text-[11px] leading-tight">
                              {row.warnings.length === 0 ? (
                                <span className="text-[var(--calm-ink-subtle)] text-[10px]">—</span>
                              ) : (
                                <div className="space-y-1">
                                  {row.warnings.map((w, wIdx) => (
                                    <div
                                      key={wIdx}
                                      className="flex items-center gap-1 text-[10px] text-[var(--calm-navy)]"
                                    >
                                      <Info size={11} className="shrink-0 text-[var(--calm-navy)]" />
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
              <div className="py-note flex items-center justify-between flex-wrap gap-2 pt-1">
                <div>
                  Công chuẩn áp dụng: <strong className="text-[var(--calm-ink)]">{standardWorkDays(selectedYear, selectedMonth)} công</strong> ({STANDARD_WORK_DAYS_RULE}, Tháng {selectedMonth}/{selectedYear}); công chuẩn ghi trong file không được dùng.
                </div>
                <div>
                  Backend sẽ tự động kiểm tra lại tính hợp lệ của từng nhân viên trước khi ghi vào cơ sở dữ liệu.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Modal Buttons */}
        <div className="pt-4 border-t border-[var(--calm-line)] shrink-0 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="calm-btn"
          >
            Đóng
          </button>

          {parsedData && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-[var(--calm-ink-muted)]">
                Sẵn sàng cập nhật <strong className="text-[var(--calm-success-text)]">{summaryStats.matched}</strong> nhân viên khớp
              </span>

              {parsedData.duplicateCodesInFile.length > 0 && !ackDuplicateOverwrite && (
                <span className="text-[11px] text-[var(--calm-warning-text)] hidden sm:inline-block">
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
                className="calm-btn calm-btn--primary"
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
          <div className="space-y-2 text-xs text-[var(--calm-ink-muted)]">
            <p>
              Kỳ công <strong className="text-[var(--calm-ink)]">{formatPeriodName(targetPeriod?.name)}</strong> đã có sẵn <strong className="text-[var(--calm-warning-text)]">{targetPeriod?.slipCount} bảng công</strong>.
            </p>
            <p className="py-alert py-alert--warn">
              ⚠️ Hành động này sẽ cập nhật lại <strong className="text-[var(--calm-ink)]">các trường: Công chuẩn, Công thực tế, Nghỉ và Giờ tăng ca</strong> cho <strong className="text-[var(--calm-ink)]">{summaryStats.matched} nhân viên</strong> có trong file.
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
