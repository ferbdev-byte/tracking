'use client';

import React, { useState, useRef } from 'react';
import { X, Upload, AlertTriangle, CheckCircle2, FileSpreadsheet, Info } from 'lucide-react';
import {
  importSalaryProfilesApi,
  SalaryProfileRow,
  ImportSalaryProfilesResult,
} from '@/lib/payrollApi';
import { useToast } from '@/components/providers/ToastProvider';

interface Props {
  onClose: () => void;
  onSuccess: () => void;
}

const EXAMPLE_ROWS = [
  { employeeCode: 'NV000001', baseSalary: 8000000, positionBonus: 500000, responsibilityBonus: 300000 },
  { employeeCode: 'NV000025', baseSalary: 10000000, positionBonus: 1000000, responsibilityBonus: 0 },
];

/**
 * Parse dữ liệu dán từ Excel (TSV) hoặc CSV
 * Cột: Mã NV | Lương CB | Thưởng công việc | Lương trách nhiệm | Ghi chú
 */
function parseClipboardData(text: string): SalaryProfileRow[] {
  const lines = text
    .trim()
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: SalaryProfileRow[] = [];
  for (const line of lines) {
    const cols = line.includes('\t') ? line.split('\t') : line.split(',');
    const employeeCode = cols[0]?.trim();
    if (!employeeCode || employeeCode.toLowerCase() === 'mã nv' || employeeCode.toLowerCase() === 'employee code') {
      continue; // Bỏ qua header
    }
    const baseSalary = parseFloat(cols[1]?.replace(/[^\d.]/g, '') || '0') || 0;
    const positionBonus = parseFloat(cols[2]?.replace(/[^\d.]/g, '') || '0') || 0;
    const responsibilityBonus = parseFloat(cols[3]?.replace(/[^\d.]/g, '') || '0') || 0;
    const note = cols[4]?.trim() || null;
    rows.push({ employeeCode, baseSalary, positionBonus, responsibilityBonus, note });
  }
  return rows;
}

export default function SalaryProfileImportModal({ onClose, onSuccess }: Props) {
  const { showToast } = useToast();
  const [pasteText, setPasteText] = useState('');
  const [parsedRows, setParsedRows] = useState<SalaryProfileRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ImportSalaryProfilesResult | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleParse = () => {
    setParseError(null);
    if (!pasteText.trim()) {
      setParseError('Vui lòng dán dữ liệu từ Excel vào ô bên dưới');
      return;
    }
    const rows = parseClipboardData(pasteText);
    if (rows.length === 0) {
      setParseError('Không thể đọc dữ liệu. Hãy kiểm tra định dạng (Mã NV | Lương CB | Thưởng CV | Thưởng TN)');
      return;
    }
    setParsedRows(rows);
  };

  const handleSubmit = async () => {
    if (parsedRows.length === 0) {
      setParseError('Chưa có dữ liệu hợp lệ để import');
      return;
    }
    setSubmitting(true);
    try {
      const res = await importSalaryProfilesApi(parsedRows);
      setResult(res);
      if (res.matchedCount > 0) {
        showToast(`Đã import ${res.matchedCount} hồ sơ lương thành công`, 'success');
        onSuccess();
      }
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi import hồ sơ lương', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative z-10 w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
        style={{ background: 'var(--surface-glass, #1a1a2e)', border: '1px solid rgba(255,255,255,0.08)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Import hồ sơ lương</h2>
              <p className="text-xs text-white/50">Dán từ Excel hoặc nhập TSV/CSV</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center transition-colors">
            <X className="w-4 h-4 text-white/60" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          {/* Hướng dẫn */}
          <div className="p-6 pb-0">
            <div className="rounded-xl p-4 mb-4" style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)' }}>
              <div className="flex gap-2 text-blue-300 text-sm mb-2">
                <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span className="font-medium">Định dạng cột (mỗi dòng 1 nhân viên)</span>
              </div>
              <div className="text-xs text-blue-200/70 font-mono bg-black/20 rounded-lg p-3 overflow-x-auto whitespace-nowrap">
                Mã NV &nbsp;&nbsp;| Lương CB &nbsp;&nbsp;| Thưởng công việc | Lương trách nhiệm | Ghi chú<br />
                NV000001 | 8000000 &nbsp;&nbsp;| 500000 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;| 300000 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;| (tùy chọn)
              </div>
              <p className="text-xs text-blue-200/60 mt-2">• Sao chép từ Excel → Dán vào ô bên dưới (hỗ trợ Tab / Dấu phẩy)</p>
              <p className="text-xs text-blue-200/60">• Dòng tiêu đề sẽ tự động bỏ qua • Các cột Thưởng có thể để trống (= 0)</p>
            </div>

            {/* Ví dụ */}
            <div className="rounded-xl p-3 mb-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <p className="text-xs text-white/40 mb-2">Ví dụ dữ liệu:</p>
              <div className="text-xs text-white/60 font-mono space-y-1">
                {EXAMPLE_ROWS.map((r, i) => (
                  <div key={i} className="flex gap-4">
                    <span className="text-purple-400">{r.employeeCode}</span>
                    <span>{r.baseSalary.toLocaleString('vi-VN')}</span>
                    <span>{r.positionBonus.toLocaleString('vi-VN')}</span>
                    <span>{r.responsibilityBonus.toLocaleString('vi-VN')}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Textarea để paste */}
          <div className="px-6">
            <label className="text-sm text-white/60 mb-2 block">Dán dữ liệu từ Excel / nhập thủ công:</label>
            <textarea
              ref={textareaRef}
              value={pasteText}
              onChange={(e) => { setPasteText(e.target.value); setParsedRows([]); setResult(null); }}
              placeholder={`NV000001\t8000000\t500000\t300000\nNV000025\t10000000\t1000000\t0`}
              rows={6}
              className="w-full rounded-xl px-4 py-3 text-sm font-mono text-white/80 resize-y"
              style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.1)',
                outline: 'none'
              }}
            />

            {parseError && (
              <div className="flex items-center gap-2 mt-2 text-red-400 text-sm">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                {parseError}
              </div>
            )}

            {parsedRows.length === 0 ? (
              <button
                onClick={handleParse}
                disabled={!pasteText.trim()}
                className="mt-3 w-full py-2.5 rounded-xl text-sm font-semibold transition-all disabled:opacity-40"
                style={{ background: 'rgba(99,102,241,0.2)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.3)' }}
              >
                Đọc dữ liệu
              </button>
            ) : null}
          </div>

          {/* Preview bảng */}
          {parsedRows.length > 0 && !result && (
            <div className="px-6 mt-4">
              <p className="text-sm text-white/60 mb-2">Xem trước — <span className="text-emerald-400 font-semibold">{parsedRows.length} dòng</span></p>
              <div className="overflow-x-auto rounded-xl" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
                <table className="w-full text-xs">
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.04)' }}>
                      <th className="px-3 py-2 text-left text-white/50">Mã NV</th>
                      <th className="px-3 py-2 text-right text-white/50">Lương CB</th>
                      <th className="px-3 py-2 text-right text-white/50">Thưởng công việc</th>
                      <th className="px-3 py-2 text-right text-white/50">Lương trách nhiệm</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.slice(0, 20).map((row, i) => (
                      <tr key={i} className="border-t border-white/5">
                        <td className="px-3 py-2 text-purple-300 font-mono">{row.employeeCode}</td>
                        <td className="px-3 py-2 text-right text-white/80">{row.baseSalary.toLocaleString('vi-VN')}đ</td>
                        <td className="px-3 py-2 text-right text-white/60">{(row.positionBonus || 0).toLocaleString('vi-VN')}đ</td>
                        <td className="px-3 py-2 text-right text-white/60">{(row.responsibilityBonus || 0).toLocaleString('vi-VN')}đ</td>
                      </tr>
                    ))}
                    {parsedRows.length > 20 && (
                      <tr className="border-t border-white/5">
                        <td colSpan={4} className="px-3 py-2 text-center text-white/40">... và {parsedRows.length - 20} dòng nữa</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Kết quả import */}
          {result && (
            <div className="px-6 mt-4">
              <div className="rounded-xl p-4" style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)' }}>
                <div className="flex items-center gap-2 text-emerald-400 font-semibold mb-2">
                  <CheckCircle2 className="w-4 h-4" />
                  Import hoàn tất
                </div>
                <div className="text-sm text-white/70 space-y-1">
                  <p>✅ Đã cập nhật: <strong className="text-emerald-400">{result.matchedCount}</strong> hồ sơ</p>
                  {result.unmatchedCount > 0 && (
                    <p>⚠️ Không khớp: <strong className="text-amber-400">{result.unmatchedCount}</strong> mã nhân viên</p>
                  )}
                </div>
                {result.unmatched.length > 0 && (
                  <div className="mt-3 text-xs text-white/50">
                    <p className="font-medium text-amber-400/80 mb-1">Danh sách không khớp:</p>
                    {result.unmatched.map((u, i) => (
                      <p key={i} className="font-mono">
                        <span className="text-amber-300">{u.employeeCode}</span>: {u.reason}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-white/10 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium text-white/60 hover:text-white transition-colors"
            style={{ border: '1px solid rgba(255,255,255,0.1)' }}
          >
            {result ? 'Đóng' : 'Hủy'}
          </button>
          {parsedRows.length > 0 && !result && (
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}
            >
              {submitting ? (
                <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Đang import...</>
              ) : (
                <><Upload className="w-4 h-4" />Import {parsedRows.length} hồ sơ</>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
