'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, AlertCircle, ArrowDownCircle, ArrowUpCircle, ImagePlus, CheckCircle2 } from 'lucide-react';
import {
  createFundTransaction,
  FundCategory,
  FundTransaction,
  FundTransactionType,
  FundUserSummary,
  getFundUserName,
} from '@/lib/fundApi';
import { formatVND } from '@/lib/payrollApi';

const inputClass =
  'w-full px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)]';
const labelClass = 'block text-xs font-medium text-[var(--fp-text-secondary)] mb-1.5';

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ACCEPTED_PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Giá trị cho input datetime-local theo giờ máy */
function nowForDateTimeInput(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
}

/** "2.000.000" -> 2000000; trả về null nếu rỗng */
function parseMoney(text: string): number | null {
  const digits = text.replace(/[^\d-]/g, '');
  if (!digits || digits === '-') return null;
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

function formatMoneyInput(text: string, allowNegative = false): string {
  const negative = allowNegative && text.trim().startsWith('-');
  const digits = text.replace(/\D/g, '');
  if (!digits) return negative ? '-' : '';
  return (negative ? '-' : '') + Number(digits).toLocaleString('vi-VN').replace(/,/g, '.');
}

interface FundTransactionModalProps {
  open: boolean;
  initialType: FundTransactionType;
  currentBalance: number;
  recipients: FundUserSummary[];
  categories: FundCategory[];
  onClose: () => void;
  /** keepOpen: người dùng bấm "Lưu & nhập tiếp", form đã tự xóa để nhập khoản kế tiếp */
  onCreated: (tx: FundTransaction, keepOpen: boolean) => void;
}

/** Hạng mục mặc định: hạng mục đầu tiên (theo thứ tự server) của loại tương ứng */
function firstCategoryId(categories: FundCategory[], type: FundTransactionType): string {
  return categories.find((c) => c.type === type && c.isActive !== false)?.id || '';
}

export default function FundTransactionModal({
  open,
  initialType,
  currentBalance,
  recipients,
  categories,
  onClose,
  onCreated,
}: FundTransactionModalProps) {
  const [type, setType] = useState<FundTransactionType>(initialType);
  const [categoryId, setCategoryId] = useState<string>(() => firstCategoryId(categories, initialType));
  const [amountText, setAmountText] = useState('');
  const [transactionDate, setTransactionDate] = useState(nowForDateTimeInput());
  const [recipientUserId, setRecipientUserId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [description, setDescription] = useState('');
  const [bankBalanceText, setBankBalanceText] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  // Reset form mỗi lần mở
  useEffect(() => {
    if (!open) return;
    setType(initialType);
    setCategoryId(firstCategoryId(categories, initialType));
    setAmountText('');
    setTransactionDate(nowForDateTimeInput());
    setRecipientUserId('');
    setRecipientName('');
    setDescription('');
    setBankBalanceText('');
    setProof(null);
    setError(null);
    // categories cố ý không nằm trong deps: chỉ reset khi mở form, không reset khi danh sách tải lại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialType]);

  // Esc đóng form (trừ khi đang lưu)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  useEffect(() => {
    if (!proof) {
      setProofPreview(null);
      return;
    }
    const url = URL.createObjectURL(proof);
    setProofPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [proof]);

  const typeCategories = categories.filter((c) => c.type === type && c.isActive !== false);
  const amount = parseMoney(amountText);

  // Danh sách hạng mục về sau khi form đã mở (lần đầu tạo hạng mục mặc định): chọn sẵn mục đầu tiên
  useEffect(() => {
    if (!open) return;
    const valid = categories.some((c) => c.id === categoryId && c.type === type && c.isActive !== false);
    if (!valid) setCategoryId(firstCategoryId(categories, type));
  }, [open, categories, categoryId, type]);
  const bankBalance = parseMoney(bankBalanceText);

  // Số dư dự kiến nếu đây là giao dịch mới nhất
  const expectedBalance = useMemo(() => {
    if (amount === null) return null;
    return type === 'IN' ? currentBalance + amount : currentBalance - amount;
  }, [amount, type, currentBalance]);

  const matchPreview =
    expectedBalance !== null && bankBalance !== null
      ? { matched: expectedBalance === bankBalance, diff: bankBalance - expectedBalance }
      : null;

  const handleTypeChange = (next: FundTransactionType) => {
    setType(next);
    setCategoryId(firstCategoryId(categories, next));
  };

  const handleProofChange = (file: File | null) => {
    setError(null);
    if (!file) {
      setProof(null);
      return;
    }
    if (!ACCEPTED_PROOF_TYPES.includes(file.type)) {
      setError('Ảnh chứng từ chỉ chấp nhận JPG, PNG hoặc WEBP');
      return;
    }
    if (file.size > MAX_PROOF_BYTES) {
      setError('Ảnh chứng từ vượt quá 5MB');
      return;
    }
    setProof(file);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    // Nút nào gửi form (Enter trong ô nhập = nút submit đầu tiên)
    const keepOpen = (e.nativeEvent as SubmitEvent).submitter?.dataset.keepOpen === 'true';

    if (!categoryId) {
      setError('Vui lòng chọn hạng mục');
      return;
    }
    if (amount === null || amount <= 0) {
      setError('Vui lòng nhập số tiền lớn hơn 0');
      return;
    }
    if (!description.trim()) {
      setError('Vui lòng nhập nội dung');
      return;
    }
    if (!proof) {
      setError('Vui lòng đính kèm ảnh chứng từ');
      return;
    }
    const txDate = new Date(transactionDate);
    if (isNaN(txDate.getTime())) {
      setError('Ngày giờ giao dịch không hợp lệ');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createFundTransaction({
        type,
        categoryId,
        amount,
        transactionDate: txDate.toISOString(),
        description: description.trim(),
        // Người nhận chỉ áp dụng cho khoản CHI (ô nhập bị ẩn khi chọn THU)
        recipientUserId: type === 'OUT' ? recipientUserId || null : null,
        recipientName: type === 'OUT' ? recipientName.trim() || null : null,
        bankBalanceAfter: bankBalance,
        proof,
      });
      if (keepOpen) {
        // Giữ loại, hạng mục, ngày giờ để nhập liền nhiều tin báo ngân hàng
        setAmountText('');
        setRecipientUserId('');
        setRecipientName('');
        setDescription('');
        setBankBalanceText('');
        setProof(null);
        amountInputRef.current?.focus();
      }
      onCreated(created, keepOpen);
    } catch (err) {
      setError((err as Error).message || 'Không thể ghi sổ quỹ');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const isOut = type === 'OUT';

  return (
    <div className="fixed inset-0 z-[3200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl p-6 relative"
        style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
        onPaste={(e) => {
          const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
          if (file) {
            e.preventDefault();
            handleProofChange(file);
          }
        }}
      >
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--fp-border)]">
          <div className="flex items-center gap-2.5">
            <span
              className={`p-2 rounded-lg ${isOut ? 'bg-rose-500/10 text-rose-400' : 'bg-emerald-500/10 text-emerald-400'}`}
            >
              {isOut ? <ArrowUpCircle size={20} /> : <ArrowDownCircle size={20} />}
            </span>
            <h3 className="text-lg font-bold text-white">{isOut ? 'Ghi khoản CHI' : 'Ghi khoản THU'}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="text-[var(--fp-text-muted)] hover:text-white p-1 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* THU / CHI */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)]">
            {(['OUT', 'IN'] as FundTransactionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeChange(t)}
                className={`py-2 rounded-lg text-sm font-semibold transition-all ${
                  type === t
                    ? t === 'OUT'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-[var(--fp-text-muted)] hover:text-white'
                }`}
              >
                {t === 'OUT' ? 'CHI' : 'THU'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                Hạng mục <span className="text-red-400">*</span>
              </label>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
                {typeCategories.length === 0 && <option value="">— Chưa có hạng mục —</option>}
                {typeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>
                Ngày giờ giao dịch <span className="text-red-400">*</span>
              </label>
              <input
                type="datetime-local"
                value={transactionDate}
                max={nowForDateTimeInput()}
                onChange={(e) => setTransactionDate(e.target.value)}
                className={inputClass}
                required
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>
              Số tiền (đ) <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              ref={amountInputRef}
              value={amountText}
              autoFocus
              onChange={(e) => setAmountText(formatMoneyInput(e.target.value))}
              placeholder="VD: 2.000.000"
              className={`${inputClass} text-base font-semibold tabular-nums`}
              required
            />
          </div>

          {isOut && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Chi cho nhân viên</label>
                <select value={recipientUserId} onChange={(e) => setRecipientUserId(e.target.value)} className={inputClass}>
                  <option value="">— Không chọn —</option>
                  {recipients.map((u) => (
                    <option key={u.id} value={u.id}>
                      {getFundUserName(u)}
                      {u.employeeCode ? ` (${u.employeeCode})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Hoặc tên người nhận</label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="VD: Cửa hàng vật tư"
                  maxLength={150}
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div>
            <label className={labelClass}>
              Nội dung <span className="text-red-400">*</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder={isOut ? 'VD: A mua đồ vật tư công trình' : 'VD: Chủ chuyển từ ACB'}
              className={`${inputClass} resize-none`}
              required
            />
          </div>

          {/* Đối chiếu số dư ngân hàng */}
          <div className="p-3 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-base)] space-y-2">
            <label className={labelClass}>Số dư ngân hàng sau giao dịch (theo thông báo biến động)</label>
            <input
              type="text"
              inputMode="numeric"
              value={bankBalanceText}
              onChange={(e) => setBankBalanceText(formatMoneyInput(e.target.value, true))}
              placeholder="VD: 81.000.000"
              className={`${inputClass} tabular-nums`}
            />
            <div className="text-xs text-[var(--fp-text-muted)] flex flex-wrap gap-x-4 gap-y-1">
              <span>
                Số dư hiện tại: <b className="text-white tabular-nums">{formatVND(currentBalance)}</b>
              </span>
              {expectedBalance !== null && (
                <span>
                  Số dư sau giao dịch: <b className="text-white tabular-nums">{formatVND(expectedBalance)}</b>
                </span>
              )}
            </div>
            {matchPreview && (
              <div
                className={`text-xs font-semibold flex items-center gap-1.5 ${
                  matchPreview.matched ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {matchPreview.matched ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                {matchPreview.matched
                  ? 'Khớp với ngân hàng'
                  : `Lệch ${formatVND(matchPreview.diff)} so với ngân hàng (vẫn lưu được, sẽ đánh dấu lệch)`}
              </div>
            )}
            <p className="text-[11px] text-[var(--fp-text-muted)]">
              Số dư dự kiến tính cho giao dịch mới nhất. Nếu ghi bù khoản cũ, hệ thống tự tính lại theo ngày giờ giao dịch.
            </p>
          </div>

          {/* Ảnh chứng từ */}
          <div>
            <label className={labelClass}>
              Ảnh chứng từ <span className="text-red-400">*</span>
            </label>
            <label
              className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-[var(--fp-border)] cursor-pointer hover:border-[var(--fp-accent)] transition-colors"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleProofChange(e.dataTransfer.files?.[0] || null);
              }}
            >
              {proofPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={proofPreview} alt="Ảnh chứng từ" className="w-16 h-16 object-cover rounded-lg" />
              ) : (
                <span className="w-16 h-16 rounded-lg bg-[var(--fp-bg-base)] flex items-center justify-center text-[var(--fp-text-muted)]">
                  <ImagePlus size={24} />
                </span>
              )}
              <span className="text-sm text-[var(--fp-text-secondary)]">
                {proof ? proof.name : 'Chọn, kéo thả hoặc dán (Ctrl+V) ảnh hóa đơn / màn hình chuyển khoản (JPG, PNG, WEBP · tối đa 5MB)'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleProofChange(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          {/* Lỗi đặt cạnh nút Lưu: form dài phải cuộn, đặt trên đầu sẽ không thấy */}
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--fp-text-secondary)] hover:text-white transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-keep-open="true"
              className="px-4 py-2 rounded-lg text-sm font-semibold text-[var(--fp-text-secondary)] border border-[var(--fp-border)] hover:text-white hover:border-[var(--fp-accent)] transition-colors disabled:opacity-60"
            >
              Lưu &amp; nhập tiếp
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-5 py-2 rounded-lg text-sm font-semibold text-white shadow-lg transition-all disabled:opacity-60 ${
                isOut ? 'bg-rose-600 hover:bg-rose-500' : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              {submitting ? 'Đang lưu...' : isOut ? 'Lưu khoản CHI' : 'Lưu khoản THU'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
