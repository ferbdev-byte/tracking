'use client';

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  FileSpreadsheet,
  ShieldAlert,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Ban,
  X,
  Landmark,
  RefreshCw,
  Tags,
} from 'lucide-react';
import { getUserInfo, canViewPayroll } from '@/lib/auth';
import { formatVND } from '@/lib/payrollApi';
import {
  getFundTransactions,
  getFundRecipients,
  getFundCategories,
  getFundProofUrl,
  voidFundTransaction,
  getCurrentWeekRangeGMT7,
  toDateStringGMT7,
  getFundUserName,
  FundCategory,
  FundListResult,
  FundTransaction,
  FundTransactionType,
  FundUserSummary,
} from '@/lib/fundApi';
import { downloadFundExcel } from '@/lib/fundExporter';
import { useToast } from '@/components/providers/ToastProvider';
import { useSocket } from '@/components/providers/SocketProvider';
import FundTransactionModal from '@/components/fund/FundTransactionModal';
import FundCategoryManagerModal from '@/components/fund/FundCategoryManagerModal';

const emptySubscribe = () => () => {};

const inputClass =
  'px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)]';

function formatDateTimeVN(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** Tháng hiện tại (offset = -1: tháng trước) theo giờ Việt Nam */
function getMonthRangeGMT7(offset = 0): { from: string; to: string } {
  const today = toDateStringGMT7(new Date());
  const [ty, tm] = today.split('-').map(Number);
  const first = new Date(Date.UTC(ty, tm - 1 + offset, 1));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(lastDay).padStart(2, '0')}` };
}

const RANGE_PRESETS: Array<{ label: string; get: () => { from: string; to: string } }> = [
  { label: 'Tuần này', get: () => getCurrentWeekRangeGMT7() },
  { label: 'Tuần trước', get: () => getCurrentWeekRangeGMT7(new Date(Date.now() - 7 * 86400000)) },
  { label: 'Tháng này', get: () => getMonthRangeGMT7() },
  { label: 'Tháng trước', get: () => getMonthRangeGMT7(-1) },
];

function MatchBadge({ tx }: { tx: FundTransaction }) {
  if (tx.voidedAt) {
    return <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-400 border border-slate-500/20">Đã hủy</span>;
  }
  if (tx.isMatched === true) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
        <CheckCircle2 size={12} /> Khớp
      </span>
    );
  }
  if (tx.isMatched === false) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/30 font-semibold">
        <AlertCircle size={12} /> Lệch {formatVND(tx.mismatchAmount)}
      </span>
    );
  }
  return <span className="text-[11px] text-[var(--fp-text-muted)]">Chưa nhập số dư NH</span>;
}

export default function FundPage() {
  const { showToast } = useToast();
  const { socket } = useSocket();

  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const userInfo = isHydrated ? getUserInfo() : null;
  const canAccess = isHydrated ? canViewPayroll(userInfo?.role) : false;
  // Quản lý hạng mục: chỉ SUPER_ADMIN (khớp requirePayrollAdmin ở backend)
  const isSuperAdmin = userInfo?.role === 'SUPER_ADMIN';

  const [range, setRange] = useState(() => getCurrentWeekRangeGMT7());
  const [filterType, setFilterType] = useState<FundTransactionType | 'ALL'>('ALL');
  const [filterCategoryId, setFilterCategoryId] = useState<string>('ALL');
  const [onlyMismatch, setOnlyMismatch] = useState(false);
  const [categories, setCategories] = useState<FundCategory[]>([]);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);

  const [data, setData] = useState<FundListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<FundUserSummary[]>([]);

  const [modalType, setModalType] = useState<FundTransactionType | null>(null);
  const [exporting, setExporting] = useState(false);

  const [proofTx, setProofTx] = useState<{ id: string; url: string | null; error?: string } | null>(null);
  const [voidTarget, setVoidTarget] = useState<FundTransaction | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidSubmitting, setVoidSubmitting] = useState(false);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await getFundTransactions({
        from: range.from,
        to: range.to,
        type: filterType === 'ALL' ? undefined : filterType,
        categoryId: filterCategoryId === 'ALL' ? undefined : filterCategoryId,
      });
      setData(result);
    } catch (err) {
      setError((err as Error).message || 'Lỗi khi tải sổ quỹ');
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to, filterType, filterCategoryId]);

  // Lấy cả hạng mục đã ẩn để lọc/hiển thị khoản cũ; form nhập tự bỏ hạng mục ẩn
  const fetchCategories = useCallback(async () => {
    try {
      setCategories(await getFundCategories(true));
    } catch {
      setCategories([]);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    if (!canAccess) {
      setLoading(false);
      return;
    }
    void fetchData();
  }, [isHydrated, canAccess, fetchData]);

  useEffect(() => {
    if (!isHydrated || !canAccess) return;
    getFundRecipients()
      .then(setRecipients)
      .catch(() => setRecipients([]));
    void fetchCategories();
  }, [isHydrated, canAccess, fetchCategories]);

  // Realtime: người khác ghi/hủy khoản → tải lại im lặng
  useEffect(() => {
    if (!socket || !canAccess) return;
    const handleFundEvent = () => {
      void fetchData(true);
    };
    socket.on('fund_transaction', handleFundEvent);
    return () => {
      socket.off('fund_transaction', handleFundEvent);
    };
  }, [socket, canAccess, fetchData]);

  const openProof = useCallback(async (id: string) => {
    setProofTx({ id, url: null });
    try {
      const result = await getFundProofUrl(id);
      setProofTx({ id, url: result.url });
    } catch (err) {
      setProofTx({ id, url: null, error: (err as Error).message || 'Không thể tải ảnh chứng từ' });
    }
  }, []);

  // Link từ file Excel: /fund?tx=<id> mở thẳng ảnh chứng từ
  useEffect(() => {
    if (!isHydrated || !canAccess) return;
    const txId = new URLSearchParams(window.location.search).get('tx');
    if (txId) void openProof(txId);
  }, [isHydrated, canAccess, openProof]);

  const summary = data?.summary;
  const visibleItems = (onlyMismatch ? data?.items.filter((tx) => tx.isMatched === false) : data?.items) || [];
  const bankDiff = summary ? summary.lastBankDiff : null;

  const categoryTotals = summary?.totalsByCategory ?? [];

  const filterCategoryOptions = useMemo(
    () => categories.filter((c) => filterType === 'ALL' || c.type === filterType),
    [categories, filterType]
  );

  const handleCreated = (tx: FundTransaction, keepOpen = false) => {
    if (!keepOpen) setModalType(null);
    const sign = tx.type === 'IN' ? '+' : '−';
    if (tx.isMatched === false) {
      showToast(`Đã lưu ${sign}${formatVND(tx.amount)} nhưng LỆCH ngân hàng ${formatVND(tx.mismatchAmount)}`, 'error', 'Số dư chưa khớp');
    } else {
      showToast(`Đã lưu ${sign}${formatVND(tx.amount)}. Số dư còn ${formatVND(tx.balanceAfter)}`, 'success', 'Đã ghi sổ quỹ');
    }
    void fetchData(true);
  };

  const handleVoid = async () => {
    if (!voidTarget) return;
    if (voidReason.trim().length < 3) {
      showToast('Vui lòng nhập lý do hủy (ít nhất 3 ký tự)', 'error');
      return;
    }
    setVoidSubmitting(true);
    try {
      await voidFundTransaction(voidTarget.id, voidReason.trim());
      showToast('Đã hủy giao dịch, số dư đã được tính lại', 'success');
      setVoidTarget(null);
      setVoidReason('');
      void fetchData(true);
    } catch (err) {
      showToast((err as Error).message || 'Không thể hủy giao dịch', 'error');
    } finally {
      setVoidSubmitting(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      // Xuất toàn bộ khoản trong kỳ (bỏ qua bộ lọc loại/hạng mục) để đối chiếu đủ
      const full = await getFundTransactions({ from: range.from, to: range.to });
      await downloadFundExcel(full, range, `${window.location.origin}/fund`);
      showToast('Đã xuất file Excel đối chiếu', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Không thể xuất Excel', 'error');
    } finally {
      setExporting(false);
    }
  };

  if (isHydrated && !canAccess) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center" style={{ background: 'var(--fp-bg-base)' }}>
        <div
          className="p-8 rounded-2xl max-w-md w-full flex flex-col items-center shadow-2xl"
          style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
        >
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-4">
            <ShieldAlert size={36} />
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Quyền truy cập bị từ chối</h2>
          <p className="text-[var(--fp-text-muted)] text-sm mb-6 leading-relaxed">
            Sổ quỹ thu chi chỉ dành cho tài khoản
            <span className="text-[var(--fp-accent)] font-semibold"> Kế toán (ACCOUNTANT) hoặc Quản trị cấp cao (SUPER_ADMIN)</span>.
          </p>
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl font-medium text-sm text-white transition-all shadow-lg"
            style={{ background: 'var(--fp-accent)' }}
          >
            Quay lại Bảng điều khiển
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 p-4 md:p-6 overflow-y-auto" style={{ background: 'var(--fp-bg-base)' }}>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              <span className="p-2.5 rounded-xl bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] border border-[var(--fp-accent)]/20">
                <Wallet size={26} />
              </span>
              Thu chi
            </h1>
            <p className="text-[var(--fp-text-secondary)] mt-1 text-sm">
              Mỗi khoản chi ghi kèm ảnh chứng từ và số dư ngân hàng để đối chiếu khớp.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setIsCategoryManagerOpen(true)}
                className="px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 transition-all text-[var(--fp-text-secondary)] hover:text-white border border-[var(--fp-border)]"
                style={{ background: 'var(--fp-surface)' }}
              >
                <Tags size={18} /> Hạng mục
              </button>
            )}
            <button
              type="button"
              onClick={() => setModalType('OUT')}
              className="px-4 py-2.5 rounded-xl font-semibold text-sm text-white flex items-center gap-2 transition-all shadow-lg active:scale-95 bg-rose-600 hover:bg-rose-500"
            >
              <ArrowUpCircle size={18} /> CHI
            </button>
            <button
              type="button"
              onClick={() => setModalType('IN')}
              className="px-4 py-2.5 rounded-xl font-semibold text-sm text-white flex items-center gap-2 transition-all shadow-lg active:scale-95 bg-emerald-600 hover:bg-emerald-500"
            >
              <ArrowDownCircle size={18} /> THU
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 transition-all disabled:opacity-60"
              style={{ background: 'rgba(99,102,241,0.2)', border: '1px solid rgba(99,102,241,0.3)', color: '#a5b4fc' }}
            >
              <FileSpreadsheet size={18} /> {exporting ? 'Đang xuất...' : 'Xuất Excel'}
            </button>
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl" style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}>
            <div className="text-xs text-[var(--fp-text-muted)] flex items-center gap-1.5"><Wallet size={14} /> Số dư hệ thống</div>
            <div className="text-xl font-bold text-white mt-1 tabular-nums">{summary ? formatVND(summary.currentBalance) : '—'}</div>
          </div>
          <div
            className="p-4 rounded-2xl"
            style={{
              background: 'var(--fp-surface)',
              border: `1px solid ${bankDiff ? 'rgba(244,63,94,0.4)' : 'var(--fp-border)'}`,
            }}
          >
            <div className="text-xs text-[var(--fp-text-muted)] flex items-center gap-1.5"><Landmark size={14} /> Số dư ngân hàng gần nhất</div>
            <div className="text-xl font-bold text-white mt-1 tabular-nums">
              {summary?.lastBankBalance != null ? formatVND(summary.lastBankBalance) : '—'}
            </div>
            {bankDiff !== null && (
              <div className={`text-xs mt-1 font-semibold ${bankDiff === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {bankDiff === 0 ? 'Khớp với hệ thống' : `Lệch ${formatVND(bankDiff)}`}
              </div>
            )}
          </div>
          <div className="p-4 rounded-2xl" style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}>
            <div className="text-xs text-[var(--fp-text-muted)]">Thu / Chi trong kỳ</div>
            <div className="text-sm font-semibold text-emerald-400 mt-1 tabular-nums">+{summary ? formatVND(summary.totalIn) : '—'}</div>
            <div className="text-sm font-semibold text-rose-400 tabular-nums">−{summary ? formatVND(summary.totalOut) : '—'}</div>
          </div>
          <button
            type="button"
            onClick={() => setOnlyMismatch((v) => !v)}
            disabled={!summary?.rangeMismatchCount && !onlyMismatch}
            aria-pressed={onlyMismatch}
            title={summary?.rangeMismatchCount ? 'Bấm để chỉ xem các khoản lệch trong kỳ' : undefined}
            className="p-4 rounded-2xl text-left enabled:hover:border-rose-400 transition-colors"
            style={{
              background: 'var(--fp-surface)',
              border: `1px solid ${onlyMismatch ? 'rgb(251,113,133)' : summary?.rangeMismatchCount ? 'rgba(244,63,94,0.4)' : 'var(--fp-border)'}`,
            }}
          >
            <div className="text-xs text-[var(--fp-text-muted)]">{onlyMismatch ? 'Đang lọc khoản lệch · bấm để bỏ' : 'Khoản lệch trong kỳ'}</div>
            <div className={`text-xl font-bold mt-1 ${summary?.rangeMismatchCount ? 'text-rose-400' : 'text-emerald-400'}`}>
              {summary ? summary.rangeMismatchCount : '—'}
            </div>
            {summary && summary.mismatchCount !== summary.rangeMismatchCount && (
              <div className="text-xs text-[var(--fp-text-muted)] mt-0.5">Toàn bộ sổ: {summary.mismatchCount}</div>
            )}
          </button>
        </div>

        {categoryTotals.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {categoryTotals.map(({ categoryId, name, type, total }) => (
              <span
                key={categoryId}
                className="text-xs px-3 py-1.5 rounded-full border border-[var(--fp-border)] text-[var(--fp-text-secondary)]"
                style={{ background: 'var(--fp-surface)' }}
              >
                {name}:{' '}
                <b className={`tabular-nums ${type === 'IN' ? 'text-emerald-300' : 'text-white'}`}>{formatVND(total)}</b>
              </span>
            ))}
          </div>
        )}

        {/* Filters */}
        <div
          className="p-4 rounded-2xl flex flex-wrap items-end gap-3"
          style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
        >
          <div>
            <label className="block text-xs text-[var(--fp-text-muted)] mb-1">Từ ngày</label>
            <input
              type="date"
              value={range.from}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--fp-text-muted)] mb-1">Đến ngày</label>
            <input
              type="date"
              value={range.to}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {RANGE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setRange(preset.get())}
                className={`${inputClass} hover:border-[var(--fp-accent)]`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs text-[var(--fp-text-muted)] mb-1">Loại</label>
            <select
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value as FundTransactionType | 'ALL');
                setFilterCategoryId('ALL');
              }}
              className={inputClass}
            >
              <option value="ALL">Tất cả</option>
              <option value="OUT">CHI</option>
              <option value="IN">THU</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[var(--fp-text-muted)] mb-1">Hạng mục</label>
            <select value={filterCategoryId} onChange={(e) => setFilterCategoryId(e.target.value)} className={inputClass}>
              <option value="ALL">Tất cả</option>
              {filterCategoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.type === 'IN' ? 'Thu · ' : 'Chi · '}
                  {c.name}
                  {c.isActive === false ? ' (đã ẩn)' : ''}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => fetchData()}
            className="ml-auto p-2 rounded-lg text-[var(--fp-text-muted)] hover:text-white transition-colors"
            title="Tải lại"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Transactions */}
        <div className="rounded-2xl overflow-hidden" style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead>
                <tr className="text-left text-xs text-[var(--fp-text-muted)] border-b border-[var(--fp-border)]">
                  <th className="px-4 py-3 font-medium">Ngày giờ</th>
                  <th className="px-4 py-3 font-medium">Hạng mục</th>
                  <th className="px-4 py-3 font-medium">Nội dung</th>
                  <th className="px-4 py-3 font-medium text-right">Số tiền</th>
                  <th className="px-4 py-3 font-medium text-right">Số dư HT</th>
                  <th className="px-4 py-3 font-medium text-right">Số dư NH</th>
                  <th className="px-4 py-3 font-medium">Đối chiếu</th>
                  <th className="px-4 py-3 font-medium text-center">Ảnh</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {loading && !data && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-[var(--fp-text-muted)]">Đang tải sổ quỹ...</td>
                  </tr>
                )}
                {data && onlyMismatch && visibleItems.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-[var(--fp-text-muted)]">Không có khoản lệch nào trong kỳ này.</td>
                  </tr>
                )}
                {data && data.items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-[var(--fp-text-muted)]">
                      Chưa có khoản thu chi nào trong kỳ này.
                      {summary && summary.currentBalance === 0 && (
                        <div className="mt-1 text-xs">Lần đầu dùng: bấm THU → hạng mục “Số dư đầu kỳ” để nhập số tiền đang có.</div>
                      )}
                    </td>
                  </tr>
                )}
                {visibleItems.map((tx) => {
                  const isVoided = Boolean(tx.voidedAt);
                  const isOut = tx.type === 'OUT';
                  return (
                    <tr
                      key={tx.id}
                      className={`border-b border-[var(--fp-border)] last:border-0 ${
                        isVoided ? 'opacity-50' : tx.isMatched === false ? 'bg-rose-500/5' : ''
                      }`}
                    >
                      <td className="px-4 py-3 text-[var(--fp-text-secondary)] whitespace-nowrap">
                        {formatDateTimeVN(tx.transactionDate)}
                        <div className="text-[11px] text-[var(--fp-text-muted)]">{getFundUserName(tx.creator)}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`text-xs font-semibold ${isOut ? 'text-rose-300' : 'text-emerald-300'}`}>
                          {isOut ? 'CHI' : 'THU'}
                        </span>
                        <div className="text-xs text-[var(--fp-text-secondary)]">{tx.categoryLabel}</div>
                      </td>
                      <td className="px-4 py-3 text-white max-w-[260px]">
                        {(tx.recipientName || tx.recipient) && (
                          <div className="text-xs text-[var(--fp-accent)]">{tx.recipientName || getFundUserName(tx.recipient)}</div>
                        )}
                        <div className={isVoided ? 'line-through' : ''}>{tx.description}</div>
                        {isVoided && <div className="text-[11px] text-slate-400 mt-0.5">Hủy: {tx.voidReason} ({getFundUserName(tx.voider)})</div>}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                          isVoided ? 'line-through text-slate-400' : isOut ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {isOut ? '−' : '+'}
                        {formatVND(tx.amount)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-white whitespace-nowrap">
                        {isVoided || tx.balanceAfter === null ? '—' : formatVND(tx.balanceAfter)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[var(--fp-text-secondary)] whitespace-nowrap">
                        {tx.bankBalanceAfter === null ? '—' : formatVND(tx.bankBalanceAfter)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <MatchBadge tx={tx} />
                      </td>
                      <td className="px-4 py-3 text-center">
                        {tx.hasProof && (
                          <button
                            type="button"
                            onClick={() => openProof(tx.id)}
                            className="p-1.5 rounded-lg text-[var(--fp-text-muted)] hover:text-white hover:bg-white/5 transition-colors"
                            title="Xem ảnh chứng từ"
                          >
                            <ImageIcon size={16} />
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!isVoided && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget(tx);
                              setVoidReason('');
                            }}
                            className="p-1.5 rounded-lg text-[var(--fp-text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                            title="Hủy khoản này"
                          >
                            <Ban size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <FundTransactionModal
        open={modalType !== null}
        initialType={modalType || 'OUT'}
        currentBalance={summary?.currentBalance ?? 0}
        recipients={recipients}
        categories={categories}
        onClose={() => setModalType(null)}
        onCreated={handleCreated}
      />

      <FundCategoryManagerModal
        open={isCategoryManagerOpen}
        categories={categories}
        onClose={() => setIsCategoryManagerOpen(false)}
        onChanged={() => void fetchCategories()}
      />

      {/* Xem ảnh chứng từ */}
      {proofTx && (
        <div
          className="fixed inset-0 z-[3200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setProofTx(null)}
        >
          <div className="relative max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setProofTx(null)}
              className="absolute -top-10 right-0 text-white/80 hover:text-white p-1"
            >
              <X size={24} />
            </button>
            {proofTx.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={proofTx.url} alt="Ảnh chứng từ" className="w-full max-h-[80vh] object-contain rounded-xl bg-black" />
            ) : (
              <div className="p-10 text-center rounded-xl text-[var(--fp-text-secondary)]" style={{ background: 'var(--fp-surface)' }}>
                {proofTx.error || 'Đang tải ảnh...'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hủy giao dịch */}
      {voidTarget && (
        <div className="fixed inset-0 z-[3200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            className="w-full max-w-md rounded-2xl shadow-2xl p-6"
            style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
          >
            <h3 className="text-lg font-bold text-white mb-1">Hủy khoản này?</h3>
            <p className="text-sm text-[var(--fp-text-secondary)] mb-4">
              {voidTarget.type === 'OUT' ? 'CHI' : 'THU'} {formatVND(voidTarget.amount)} · {voidTarget.description}
              <br />
              Khoản bị hủy vẫn nằm trong lịch sử nhưng không còn tính vào số dư.
            </p>
            <textarea
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Lý do hủy (bắt buộc), VD: nhập sai số tiền"
              className={`${inputClass} w-full resize-none`}
            />
            <div className="pt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                disabled={voidSubmitting}
                className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--fp-text-secondary)] hover:text-white"
              >
                Không
              </button>
              <button
                type="button"
                onClick={handleVoid}
                disabled={voidSubmitting}
                className="px-5 py-2 rounded-lg text-sm font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60"
              >
                {voidSubmitting ? 'Đang hủy...' : 'Hủy khoản'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
