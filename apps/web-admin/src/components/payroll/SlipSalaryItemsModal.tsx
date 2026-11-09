'use client';

import React, { useState } from 'react';
import {
  X,
  User,
  Edit2,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Banknote,
  Sparkles,
  Info
} from 'lucide-react';
import {
  PayrollSlipItem,
  PayrollItemDetail,
  formatVND,
  overridePayrollItemApi,
  resetPayrollItemOverrideApi
} from '@/lib/payrollApi';
import { useToast } from '@/components/providers/ToastProvider';

interface Props {
  slip: PayrollSlipItem;
  isPeriodDraft: boolean;
  onClose: () => void;
  onUpdated: () => void;
}

export default function SlipSalaryItemsModal({
  slip,
  isPeriodDraft,
  onClose,
  onUpdated,
}: Props) {
  const { showToast } = useToast();

  // State chỉnh sửa khoản mục
  const [editingItem, setEditingItem] = useState<PayrollItemDetail | null>(null);
  const [editAmount, setEditAmount] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [resettingItemId, setResettingItemId] = useState<string | null>(null);

  const startEdit = (item: PayrollItemDetail) => {
    setEditingItem(item);
    setEditAmount(String(item.amount || 0));
    setEditNote(item.overrideNote || '');
  };

  const cancelEdit = () => {
    setEditingItem(null);
    setEditAmount('');
    setEditNote('');
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const numAmount = parseFloat(editAmount.replace(/[^\d.]/g, ''));
    if (isNaN(numAmount) || numAmount < 0) {
      showToast('Số tiền không hợp lệ', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await overridePayrollItemApi(slip.id, editingItem.id, numAmount, editNote);
      showToast(`Đã cập nhật khoản "${editingItem.name}" thành công`, 'success');
      cancelEdit();
      onUpdated();
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi cập nhật khoản mục', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetOverride = async (item: PayrollItemDetail) => {
    if (!confirm(`Bạn có chắc muốn đặt lại khoản "${item.name}" về giá trị tự tính ban đầu?`)) {
      return;
    }
    setResettingItemId(item.id);
    try {
      await resetPayrollItemOverrideApi(slip.id, item.id);
      showToast(`Đã reset khoản "${item.name}" về tự tính`, 'success');
      onUpdated();
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi reset khoản mục', 'error');
    } finally {
      setResettingItemId(null);
    }
  };

  const items = slip.items || [];
  const incomeItems = items.filter((it) => it.group === 'INCOME');
  const otherItems = items.filter((it) => it.group === 'OTHER');
  const deductionItems = items.filter((it) => it.group === 'DEDUCTION');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative z-10 w-full max-w-3xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
        style={{ background: 'var(--surface-glass, #1a1a2e)', border: '1px solid rgba(255,255,255,0.08)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Banknote size={22} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                Chi tiết khoản lương nhân viên
              </h2>
              <p className="text-xs text-[var(--fp-text-muted,#94a3b8)]">
                {slip.user?.fullName || 'Nhân viên'} • Mã: <span className="font-mono text-emerald-400">{slip.user?.employeeCode || 'Chưa có'}</span>
                {slip.user?.department ? ` • ${slip.user.department}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Cảnh báo chưa có hồ sơ lương */}
        {!slip.hasSalaryProfile && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center gap-3 text-amber-300 text-xs">
            <AlertTriangle size={18} className="shrink-0 text-amber-400" />
            <div>
              <strong>Chưa có hồ sơ lương:</strong> Nhân viên này chưa được thiết lập lương cơ bản và phụ cấp.
              Vui lòng dùng chức năng <strong>&quot;Hồ sơ lương&quot;</strong> ở danh sách kỳ công để cập nhật, sau đó nhập lại bảng công.
            </div>
          </div>
        )}

        {/* Tổng quan tiền lương */}
        <div className="p-6 pb-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-700/40">
            <span className="text-xs text-slate-400">Tổng thu nhập</span>
            <div className="text-lg font-bold text-emerald-400 mt-1">
              {formatVND(slip.totalIncome)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-800/40 border border-slate-700/40">
            <span className="text-xs text-slate-400">Tổng khấu trừ</span>
            <div className="text-lg font-bold text-rose-400 mt-1">
              {formatVND(slip.totalDeduction)}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30">
            <span className="text-xs text-emerald-300 font-medium">Thực lĩnh (Net)</span>
            <div className="text-xl font-bold text-emerald-300 mt-1">
              {formatVND(slip.netSalary)}
            </div>
          </div>
        </div>

        {/* Nội dung danh sách khoản mục */}
        <div className="p-6 pt-2 overflow-y-auto space-y-4 flex-1">
          {items.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm space-y-2">
              <Info size={32} className="mx-auto text-slate-500" />
              <p>Chưa có khoản lương nào được tính cho nhân viên này.</p>
              {!slip.hasSalaryProfile && (
                <p className="text-xs text-amber-400">
                  Hãy import hồ sơ lương cho nhân viên này trước.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-white/5 text-slate-400 font-semibold border-b border-white/10">
                      <th className="p-3">Tên khoản mục</th>
                      <th className="p-3">Nhóm</th>
                      <th className="p-3 text-right">Số tiền</th>
                      <th className="p-3 text-center">Nguồn tính</th>
                      {isPeriodDraft && <th className="p-3 text-right">Thao tác</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {items.map((it) => {
                      const isOverridden = !!it.isManualOverride;
                      return (
                        <tr key={it.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="p-3">
                            <div className="font-medium text-white">{it.name}</div>
                            {it.overrideNote && (
                              <div className="text-[11px] text-amber-300/80 italic mt-0.5">
                                Ghi chú sửa: {it.overrideNote}
                              </div>
                            )}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                it.group === 'INCOME'
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                  : it.group === 'DEDUCTION'
                                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                  : 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                              }`}
                            >
                              {it.group === 'INCOME' ? 'Thu nhập' : it.group === 'DEDUCTION' ? 'Khấu trừ' : 'Khác'}
                            </span>
                          </td>
                          <td className="p-3 text-right font-semibold text-white font-mono">
                            {formatVND(it.amount)}
                          </td>
                          <td className="p-3 text-center">
                            {isOverridden ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                <Sparkles size={10} /> Đã chỉnh tay
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium text-slate-400 bg-white/5">
                                Tự động
                              </span>
                            )}
                          </td>
                          {isPeriodDraft && (
                            <td className="p-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEdit(it)}
                                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 transition-colors flex items-center gap-1"
                                  title="Chỉnh sửa số tiền"
                                >
                                  <Edit2 size={12} /> Sửa
                                </button>
                                {isOverridden && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetOverride(it)}
                                    disabled={resettingItemId === it.id}
                                    className="p-1 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-white/5 transition-colors"
                                    title="Đặt lại về giá trị tự tính ban đầu"
                                  >
                                    <RotateCcw size={13} className={resettingItemId === it.id ? 'animate-spin' : ''} />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {!isPeriodDraft && (
                <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/40 text-slate-400 text-xs text-center">
                  Phiếu lương của nhân viên này đã phát hành, không thể sửa tay các khoản mục. Cần sửa thì nhờ Super Admin thu hồi phiếu lương.
                </div>
              )}
            </div>
          )}

          {/* Form Modal con chỉnh sửa khoản */}
          {editingItem && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
              <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={cancelEdit} />
              <div
                className="relative z-10 w-full max-w-md rounded-2xl p-6 shadow-2xl"
                style={{ background: '#1e2030', border: '1px solid rgba(255,255,255,0.1)' }}
              >
                <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                  <h3 className="font-bold text-white text-sm">
                    Sửa khoản: <span className="text-indigo-400">{editingItem.name}</span>
                  </h3>
                  <button onClick={cancelEdit} className="text-slate-400 hover:text-white">
                    <X size={16} />
                  </button>
                </div>

                <form onSubmit={handleSaveOverride} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Số tiền mới (VNĐ) <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono text-sm focus:outline-none focus:border-indigo-500"
                    />
                    <div className="text-[11px] text-slate-400 mt-1">
                      Định dạng: {formatVND(parseFloat(editAmount) || 0)}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Lý do / Ghi chú chỉnh sửa
                    </label>
                    <input
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      placeholder="VD: Điều chỉnh theo thỏa thuận..."
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[11px]">
                    Khoản này sẽ được đánh dấu <strong>&quot;Đã chỉnh tay&quot;</strong>. Khi nhập lại bảng chấm công, hệ thống sẽ giữ nguyên giá trị này mà không ghi đè.
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={cancelEdit}
                      disabled={submitting}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white transition-colors"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-colors shadow-lg disabled:opacity-50"
                    >
                      {submitting ? 'Đang lưu...' : 'Lưu thay đổi'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
