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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-3xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden border border-[var(--fp-border)]"
        style={{ background: 'var(--fp-surface)' }}
      >
        {/* Header */}
        <div className="p-5 border-b border-[var(--fp-border)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] border border-[var(--fp-accent)]/20 flex items-center justify-center">
              <Paperclip size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Đính kèm phiếu lương cho nhân viên</h2>
              <p className="text-xs text-[var(--fp-text-muted)]">
                Kỳ: <span className="text-slate-200 font-medium">{periodName}</span> • Tự động khớp theo mã nhân viên
                trong tên file (VD: <span className="font-mono text-amber-400">NV000025.pdf</span>)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={uploadResult ? handleFinish : onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[var(--fp-text-muted)] hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!uploadResult ? (
            /* Bước 1: Chọn và xem danh sách file chuẩn bị upload */
            <div className="space-y-4">
              {/* Drop area */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[var(--fp-border)] hover:border-[var(--fp-accent)] rounded-2xl p-8 text-center cursor-pointer transition-all hover:bg-[var(--fp-bg-base)]/50 group"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <div className="w-14 h-14 rounded-2xl bg-slate-800 text-[var(--fp-accent)] flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                  <Upload size={28} />
                </div>
                <p className="text-sm font-semibold text-white mb-1">
                  Nhấn để chọn file phiếu lương hoặc kéo thả vào đây
                </p>
                <p className="text-xs text-[var(--fp-text-muted)]">
                  Chấp nhận nhiều file cùng lúc: PDF, PNG, JPG, JPEG, WEBP (Tối đa 5MB/file)
                </p>
              </div>

              {/* Danh sách file đã chọn */}
              {selectedFiles.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--fp-text-secondary)]">
                    <span>Đã chọn {selectedFiles.length} file</span>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles([])}
                      className="text-red-400 hover:text-red-300 transition-colors"
                    >
                      Xóa tất cả
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 divide-y divide-[var(--fp-border)]/50 rounded-xl border border-[var(--fp-border)] p-2 bg-[var(--fp-bg-base)]/60">
                    {selectedFiles.map((file, idx) => {
                      const isPdf = file.name.toLowerCase().endsWith('.pdf');
                      const sizeKb = Math.round(file.size / 1024);
                      return (
                        <div key={idx} className="flex items-center justify-between p-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            {isPdf ? (
                              <FileText size={16} className="text-rose-400 shrink-0" />
                            ) : (
                              <FileImage size={16} className="text-sky-400 shrink-0" />
                            )}
                            <span className="truncate text-white font-mono">{file.name}</span>
                            <span className="text-[var(--fp-text-muted)] shrink-0 font-mono">({sizeKb} KB)</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(idx)}
                            className="text-slate-400 hover:text-red-400 p-1 rounded transition-colors shrink-0"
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
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <div className="text-xs uppercase font-semibold">Khớp mã NV tự động</div>
                  <div className="text-2xl font-bold text-white mt-1">
                    {uploadResult.matchedCount}{' '}
                    <span className="text-xs font-normal text-emerald-400">nhân viên</span>
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                  <div className="text-xs uppercase font-semibold">Chưa nhận diện mã NV</div>
                  <div className="text-2xl font-bold text-white mt-1">
                    {uploadResult.unmatchedCount}{' '}
                    <span className="text-xs font-normal text-amber-400">file cần ghép tay</span>
                  </div>
                </div>
              </div>

              {/* Danh sách chưa khớp cần gán tay */}
              {uploadResult.unmatchedFiles.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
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
                          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition-colors ${
                            isAssigned
                              ? 'bg-emerald-500/5 border-emerald-500/20'
                              : 'bg-[var(--fp-bg-base)] border-[var(--fp-border)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {unmatched.fileType === 'pdf' ? (
                              <FileText size={16} className="text-rose-400 shrink-0" />
                            ) : (
                              <FileImage size={16} className="text-sky-400 shrink-0" />
                            )}
                            <span className="font-mono text-white font-medium truncate">
                              {unmatched.fileName}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                            {isAssigned ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 font-semibold text-xs border border-emerald-500/30">
                                <Check size={14} /> Đã gán xong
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
                                  className="px-3 py-1.5 bg-slate-900 border border-[var(--fp-border)] rounded-lg text-white text-xs focus:outline-none focus:border-[var(--fp-accent)] max-w-xs"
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
                                  className="px-3 py-1.5 rounded-lg bg-[var(--fp-accent)] hover:bg-[var(--fp-accent)]/80 text-white font-medium text-xs transition-colors disabled:opacity-50 flex items-center gap-1 shrink-0"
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
                  <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 size={16} />
                    <span>Đã tự động ghép cho {uploadResult.matched.length} nhân viên:</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1 pr-1 text-xs">
                    {uploadResult.matched.map((m) => (
                      <div
                        key={m.slipId}
                        className="p-2 rounded-lg bg-[var(--fp-bg-base)] border border-[var(--fp-border)]/60 flex items-center justify-between"
                      >
                        <span className="font-semibold text-white">
                          [{m.employeeCode}] {m.fullName}
                        </span>
                        <span className="font-mono text-slate-400 text-[11px] truncate max-w-xs">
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
        <div className="p-4 border-t border-[var(--fp-border)] flex items-center justify-end gap-3 bg-[var(--fp-bg-base)]/50">
          {!uploadResult ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--fp-text-secondary)] hover:text-white transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleStartUpload}
                disabled={selectedFiles.length === 0 || isUploading}
                className="px-5 py-2 rounded-xl text-xs font-semibold text-white bg-[var(--fp-accent)] hover:bg-[var(--fp-accent)]/80 shadow-lg transition-all disabled:opacity-50 flex items-center gap-2"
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
              className="px-6 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 shadow-lg transition-all flex items-center gap-2"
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
