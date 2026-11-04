'use client';

import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileText,
  FileImage,
  Paperclip,
  ArrowRight,
  UserCheck,
  RefreshCw,
  Trash2,
  Check
} from 'lucide-react';
import {
  PayrollSlipItem,
  UploadSalaryFilesResult,
  uploadSalaryFilesApi,
  assignSalaryFileApi
} from '@/lib/payrollApi';
import { useToast } from '@/components/providers/ToastProvider';
import '@/components/calm/payroll/calm-payroll.css';
import '@/components/calm/calm-primitives.css';

interface SalaryFilesUploadModalProps {
  open: boolean;
  onClose: () => void;
  periodId: string;
  periodName: string;
  slips: PayrollSlipItem[];
  onSuccess: () => void;
}

export default function SalaryFilesUploadModal({
  open,
  onClose,
  periodId,
  periodName,
  slips,
  onSuccess
}: SalaryFilesUploadModalProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadSalaryFilesResult | null>(null);

  // Lưu trạng thái gán thủ công từng file: { [tempPath]: { slipId: string, isAssigning: boolean, assigned: boolean } }
  const [manualAssignments, setManualAssignments] = useState<
    Record<string, { slipId: string; isAssigning?: boolean; assigned?: boolean }>
  >({});

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const filesArray = Array.from(e.target.files);
      const validFiles: File[] = [];
      const oversized: string[] = [];
      const unsupported: string[] = [];

      filesArray.forEach((file) => {
        const ext = file.name.split('.').pop()?.toLowerCase();
        if (!['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(ext || '')) {
          unsupported.push(file.name);
          return;
        }
        if (file.size > 5 * 1024 * 1024) {
          oversized.push(file.name);
          return;
        }
        validFiles.push(file);
      });

      if (oversized.length > 0) {
        showToast(`${oversized.length} file vượt quá giới hạn 5MB: ${oversized.slice(0, 2).join(', ')}...`, 'error');
      }
      if (unsupported.length > 0) {
        showToast(`${unsupported.length} file không đúng định dạng (chỉ chấp nhận PDF, JPG, PNG, WEBP)`, 'error');
      }

      setSelectedFiles((prev) => [...prev, ...validFiles]);
    }
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleStartUpload = async () => {
    if (selectedFiles.length === 0) return;
    setIsUploading(true);
    try {
      const result = await uploadSalaryFilesApi(periodId, selectedFiles);
      setUploadResult(result);
      showToast(
        `Đã tải lên ${result.totalFiles} file. Tự động ghép thành công ${result.matchedCount} nhân viên.`,
        'success'
      );
      // Khởi tạo state manual assignments
      const initialMap: Record<string, { slipId: string }> = {};
      result.unmatchedFiles.forEach((f) => {
        initialMap[f.tempPath] = { slipId: '' };
      });
      setManualAssignments(initialMap);
    } catch (err: any) {
      showToast(err.message || 'Không thể tải lên file phiếu lương', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAssignSingle = async (unmatched: { fileName: string; fileType: string; tempPath: string }) => {
    const targetSlipId = manualAssignments[unmatched.tempPath]?.slipId;
    if (!targetSlipId) {
      showToast('Vui lòng chọn nhân viên cần gán file', 'error');
      return;
    }

    setManualAssignments((prev) => ({
      ...prev,
      [unmatched.tempPath]: { ...prev[unmatched.tempPath], isAssigning: true }
    }));

    try {
      await assignSalaryFileApi(periodId, {
        tempPath: unmatched.tempPath,
        fileName: unmatched.fileName,
        fileType: unmatched.fileType,
        slipId: targetSlipId
      });

      setManualAssignments((prev) => ({
        ...prev,
        [unmatched.tempPath]: { ...prev[unmatched.tempPath], isAssigning: false, assigned: true }
      }));

      showToast(`Đã gán file ${unmatched.fileName} cho nhân viên thành công`, 'success');
    } catch (err: any) {
      setManualAssignments((prev) => ({
        ...prev,
        [unmatched.tempPath]: { ...prev[unmatched.tempPath], isAssigning: false }
      }));
      showToast(err.message || 'Không thể gán file', 'error');
    }
  };

  const handleFinish = () => {
    onSuccess();
    onClose();
  };

  return (
    <div className="py-modal-bg">
      <div
        className="py-modal flex flex-col"
        style={{ '--py-modal-width': '768px' } as React.CSSProperties}
      >
        {/* Header */}
        <div className="py-modal-head pb-3 border-b border-[var(--calm-line)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[8px] bg-[var(--calm-navy-tint)] text-[var(--calm-navy)] flex items-center justify-center shrink-0">
              <Paperclip size={20} />
            </div>
            <div>
              <h2 className="py-modal-title">Đính kèm phiếu lương cho nhân viên</h2>
              <p className="text-xs text-[var(--calm-ink-muted)]">
                Kỳ: <span className="text-[var(--calm-ink)] font-medium">{periodName}</span> • Tự động khớp theo mã nhân viên
                trong tên file (VD: <span className="py-mono text-[var(--calm-navy)]">NV000025.pdf</span>)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[6px] text-[var(--calm-ink-muted)] hover:text-[var(--calm-ink)] hover:bg-[var(--calm-surface-sunken)] transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-6">
          {!uploadResult ? (
            /* Bước 1: Chọn và xem danh sách file chuẩn bị upload */
            <div className="space-y-4">
              {/* Drop area */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[var(--calm-border-control)] hover:border-[var(--calm-navy)] rounded-[10px] bg-[var(--calm-canvas)] p-8 text-center cursor-pointer transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <div className="w-14 h-14 rounded-[10px] bg-[var(--calm-navy-tint)] text-[var(--calm-navy)] flex items-center justify-center mx-auto mb-3">
                  <Upload size={28} />
                </div>
                <p className="text-sm font-semibold text-[var(--calm-ink)] mb-1">
                  Nhấn để chọn file phiếu lương hoặc kéo thả vào đây
                </p>
                <p className="text-xs text-[var(--calm-ink-muted)]">
                  Chấp nhận nhiều file cùng lúc: PDF, PNG, JPG, JPEG, WEBP (Tối đa 5MB/file)
                </p>
              </div>

              {/* Danh sách file đã chọn */}
              {selectedFiles.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--calm-ink-muted)]">
                    <span>Đã chọn {selectedFiles.length} file</span>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles([])}
                      className="text-[var(--calm-danger-text)] hover:underline transition-colors"
                    >
                      Xóa tất cả
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-[var(--calm-line)] rounded-[8px] border border-[var(--calm-line)] bg-[var(--calm-canvas)]">
                    {selectedFiles.map((file, idx) => {
                      const isPdf = file.name.toLowerCase().endsWith('.pdf');
                      const sizeKb = Math.round(file.size / 1024);
                      return (
                        <div key={idx} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            {isPdf ? (
                              <FileText size={16} className="text-[var(--calm-danger-text)] shrink-0" />
                            ) : (
                              <FileImage size={16} className="text-[var(--calm-navy)] shrink-0" />
                            )}
                            <span className="truncate text-[var(--calm-ink)] py-mono">{file.name}</span>
                            <span className="text-[var(--calm-ink-subtle)] shrink-0 py-mono">({sizeKb} KB)</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(idx)}
                            className="py-iconbtn shrink-0"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Bước 2: Hiển thị kết quả ghép file & Ghép thủ công */
            <div className="space-y-6">
              {/* Thống kê nhanh */}
              <div className="py-kpis">
                <div className="py-kpi py-kpi--ok">
                  <div className="py-kpi-k">Khớp mã NV tự động</div>
                  <div className="py-kpi-v">
                    {uploadResult.matchedCount}{' '}
                    <span className="text-xs font-normal font-sans text-[var(--calm-ink-subtle)]">nhân viên</span>
                  </div>
                </div>
                <div className="py-kpi py-kpi--warn">
                  <div className="py-kpi-k">Chưa nhận diện mã NV</div>
                  <div className="py-kpi-v">
                    {uploadResult.unmatchedCount}{' '}
                    <span className="text-xs font-normal font-sans text-[var(--calm-ink-subtle)]">file cần ghép tay</span>
                  </div>
                </div>
              </div>

              {/* Danh sách chưa khớp cần gán tay */}
              {uploadResult.unmatchedFiles.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--calm-warning-text)]">
                    <AlertTriangle size={18} />
                    <span>Các file chưa nhận diện được mã nhân viên:</span>
                  </div>
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {uploadResult.unmatchedFiles.map((unmatched) => {
                      const assignment = manualAssignments[unmatched.tempPath] || { slipId: '' };
                      const isAssigned = !!assignment.assigned;
                      return (
                        <div
                          key={unmatched.tempPath}
                          className={`p-3 rounded-[8px] border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition-colors ${
                            isAssigned
                              ? 'bg-[var(--calm-success-tint)] border-transparent'
                              : 'bg-[var(--calm-canvas)] border-[var(--calm-line)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {unmatched.fileType === 'pdf' ? (
                              <FileText size={16} className="text-[var(--calm-danger-text)] shrink-0" />
                            ) : (
                              <FileImage size={16} className="text-[var(--calm-navy)] shrink-0" />
                            )}
                            <span className="py-mono text-[var(--calm-ink)] font-medium truncate">
                              {unmatched.fileName}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                            {isAssigned ? (
                              <span className="calm-chip calm-chip--ok">
                                <Check size={12} className="align-middle" /> Đã gán xong
                              </span>
                            ) : (
                              <>
                                <select
                                  value={assignment.slipId}
                                  onChange={(e) =>
                                    setManualAssignments((prev) => ({
                                      ...prev,
                                      [unmatched.tempPath]: { ...prev[unmatched.tempPath], slipId: e.target.value }
                                    }))
                                  }
                                  className="py-inp max-w-xs"
                                >
                                  <option value="">-- Chọn nhân viên để gán --</option>
                                  {slips.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.user?.employeeCode ? `[${s.user.employeeCode}] ` : ''}
                                      {s.user?.fullName || 'Không tên'} {s.hasSalaryFile ? ' (Đã có file)' : ''}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleAssignSingle(unmatched)}
                                  disabled={!assignment.slipId || assignment.isAssigning}
                                  className="calm-btn calm-btn--primary shrink-0"
                                >
                                  {assignment.isAssigning ? (
                                    <RefreshCw size={12} className="animate-spin" />
                                  ) : (
                                    <UserCheck size={13} />
                                  )}
                                  Gán file
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Danh sách đã ghép thành công */}
              {uploadResult.matched.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--calm-success-text)] flex items-center gap-1.5">
                    <CheckCircle2 size={16} />
                    <span>Đã tự động ghép cho {uploadResult.matched.length} nhân viên:</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1 pr-1 text-xs">
                    {uploadResult.matched.map((m) => (
                      <div
                        key={m.slipId}
                        className="px-3 py-2 rounded-[8px] bg-[var(--calm-canvas)] border border-[var(--calm-line)] flex items-center justify-between gap-3"
                      >
                        <span className="font-semibold text-[var(--calm-ink)]">
                          [{m.employeeCode}] {m.fullName}
                        </span>
                        <span className="py-mono text-[var(--calm-ink-subtle)] text-[11px] truncate max-w-xs">
                          {m.fileName}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="py-modal-foot">
          {!uploadResult ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="calm-btn"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleStartUpload}
                disabled={selectedFiles.length === 0 || isUploading}
                className="calm-btn calm-btn--primary"
              >
                {isUploading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    Đang tải lên & ghép mã...
                  </>
                ) : (
                  <>
                    <Upload size={14} />
                    Tải lên {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ''} file
                  </>
                )}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="calm-btn calm-btn--primary"
            >
              <CheckCircle2 size={15} />
              Hoàn tất & Cập nhật danh sách
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
