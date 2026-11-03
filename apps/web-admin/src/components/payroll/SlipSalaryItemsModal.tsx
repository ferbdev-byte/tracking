'use client';

import React, { useState } from 'react';
import {
  X,
  User,
  Edit2,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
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
import { Drawer } from '@/components/calm/Drawer';
import '@/components/calm/payroll/calm-payroll.css';
import '@/components/calm/calm-primitives.css';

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
    <Drawer
      open
      onClose={onClose}
      title="Chi tiết khoản lương nhân viên"
      width={760}
      closeLabel="Đóng chi tiết khoản lương"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="calm-btn ml-auto"
        >
          Đóng
        </button>
      }
    >
      <p className="text-xs text-[var(--calm-ink-muted)] mb-4">
        {slip.user?.fullName || 'Nhân viên'} • Mã: <span className="py-mono text-[var(--calm-navy)]">{slip.user?.employeeCode || 'Chưa có'}</span>
        {slip.user?.department ? ` • ${slip.user.department}` : ''}
      </p>

      {/* Cảnh báo chưa có hồ sơ lương */}
      {!slip.hasSalaryProfile && (
        <div className="py-alert py-alert--warn mb-4 flex items-center gap-3 text-xs">
          <AlertTriangle size={18} className="shrink-0" />
          <div>
            <strong>Chưa có hồ sơ lương:</strong> Nhân viên này chưa được thiết lập lương cơ bản và phụ cấp.
            Vui lòng dùng chức năng <strong>&quot;Hồ sơ lương&quot;</strong> ở danh sách kỳ công để cập nhật, sau đó nhập lại bảng công.
          </div>
        </div>
      )}

      {/* Tổng quan tiền lương */}
      <div className="py-kpis mb-4">
        <div className="py-kpi py-kpi--ok">
          <span className="py-kpi-k">Tổng thu nhập</span>
          <div className="py-kpi-v">
            {formatVND(slip.totalIncome)}
          </div>
        </div>
        <div className="py-kpi py-kpi--danger">
          <span className="py-kpi-k">Tổng khấu trừ</span>
          <div className="py-kpi-v">
            {formatVND(slip.totalDeduction)}
          </div>
        </div>
        <div className="py-kpi py-kpi--navy">
          <span className="py-kpi-k">Thực lĩnh (Net)</span>
          <div className="py-kpi-v">
            {formatVND(slip.netSalary)}
          </div>
        </div>
      </div>

      {/* Nội dung danh sách khoản mục */}
      <div className="space-y-4">
        {items.length === 0 ? (
          <div className="py-12 text-center text-[var(--calm-ink-muted)] text-sm space-y-2">
            <Info size={32} className="mx-auto text-[var(--calm-ink-subtle)]" />
            <p>Chưa có khoản lương nào được tính cho nhân viên này.</p>
            {!slip.hasSalaryProfile && (
              <p className="text-xs text-[var(--calm-warning-text)]">
                Hãy import hồ sơ lương cho nhân viên này trước.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="py-table-wrap rounded-[8px] border border-[var(--calm-line)]">
              <table className="py-table">
                <thead>
                  <tr>
                    <th>Tên khoản mục</th>
                    <th>Nhóm</th>
                    <th className="py-r">Số tiền</th>
                    <th className="py-c">Nguồn tính</th>
                    {isPeriodDraft && <th className="py-r">Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const isOverridden = !!it.isManualOverride;
                    return (
                      <tr key={it.id}>
                        <td>
                          <div className="font-medium text-[var(--calm-ink)]">{it.name}</div>
                          {it.overrideNote && (
                            <div className="text-[11px] text-[var(--calm-warning-text)] italic mt-0.5">
                              Ghi chú sửa: {it.overrideNote}
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`calm-chip ${
                              it.group === 'INCOME'
                                ? 'calm-chip--ok'
                                : it.group === 'DEDUCTION'
                                ? 'calm-chip--danger'
                                : 'calm-chip--info'
                            }`}
                          >
                            {it.group === 'INCOME' ? 'Thu nhập' : it.group === 'DEDUCTION' ? 'Khấu trừ' : 'Khác'}
                          </span>
                        </td>
                        <td className="py-r py-amt text-[var(--calm-ink)]">
                          {formatVND(it.amount)}
                        </td>
                        <td className="py-c">
                          {isOverridden ? (
                            <span className="calm-chip calm-chip--ok">
                              <Sparkles size={10} className="align-middle" /> Đã chỉnh tay
                            </span>
                          ) : (
                            <span className="calm-chip calm-chip--mute">
                              Tự động
                            </span>
                          )}
                        </td>
                        {isPeriodDraft && (
                          <td className="py-r">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEdit(it)}
                                className="calm-btn calm-btn--sm h-8"
                                title="Chỉnh sửa số tiền"
                              >
                                <Edit2 size={12} /> Sửa
                              </button>
                              {isOverridden && (
                                <button
                                  type="button"
                                  onClick={() => handleResetOverride(it)}
                                  disabled={resettingItemId === it.id}
                                  className="py-iconbtn"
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
              <div className="py-card py-card--pad py-card--sunken text-[var(--calm-ink-muted)] text-xs text-center">
                Kỳ lương đã phát hành hoặc đã thu hồi, không thể sửa tay các khoản mục.
              </div>
            )}
          </div>
        )}

        {/* Form Modal con chỉnh sửa khoản */}
        {editingItem && (
          <div className="py-modal-bg" style={{ zIndex: 6100 }}>
            <div className="absolute inset-0" onClick={cancelEdit} />
            <div className="py-modal py-modal--md relative z-10">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--calm-line)]">
                <h3 className="font-semibold text-[var(--calm-ink)] text-sm">
                  Sửa khoản: <span className="text-[var(--calm-navy)]">{editingItem.name}</span>
                </h3>
                <button onClick={cancelEdit} className="text-[var(--calm-ink-muted)] hover:text-[var(--calm-ink)]">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveOverride} className="space-y-4">
                <div>
                  <label className="py-lbl">
                    Số tiền mới (VNĐ) <span className="text-[var(--calm-danger-text)]">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    required
                    className="py-inp"
                  />
                  <div className="py-note mt-1">
                    Định dạng: {formatVND(parseFloat(editAmount) || 0)}
                  </div>
                </div>

                <div>
                  <label className="py-lbl">
                    Lý do / Ghi chú chỉnh sửa
                  </label>
                  <input
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="VD: Điều chỉnh theo thỏa thuận..."
                    className="py-inp"
                  />
                </div>

                <div className="py-alert py-alert--info text-[11px]">
                  Khoản này sẽ được đánh dấu <strong>&quot;Đã chỉnh tay&quot;</strong>. Khi nhập lại bảng chấm công, hệ thống sẽ giữ nguyên giá trị này mà không ghi đè.
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={cancelEdit}
                    disabled={submitting}
                    className="calm-btn"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="calm-btn calm-btn--primary"
                  >
                    {submitting ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
