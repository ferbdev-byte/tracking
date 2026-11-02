'use client';

import React, { useState } from 'react';
import { X, Plus, Eye, EyeOff, AlertCircle, Tags } from 'lucide-react';
import { createFundCategory, updateFundCategory, FundCategory, FundTransactionType } from '@/lib/fundApi';

const inputClass =
  'w-full px-3 py-2 bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg text-white text-sm focus:outline-none focus:border-[var(--fp-accent)]';

interface FundCategoryManagerModalProps {
  open: boolean;
  categories: FundCategory[]; // gồm cả hạng mục đã ẩn
  onClose: () => void;
  onChanged: () => void;
}

export default function FundCategoryManagerModal({ open, categories, onClose, onChanged }: FundCategoryManagerModalProps) {
  const [newNames, setNewNames] = useState<Record<FundTransactionType, string>>({ IN: '', OUT: '' });
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setError(null);
    onClose();
  };

  const handleAdd = async (type: FundTransactionType) => {
    const name = newNames[type].trim();
    if (!name) return;
    setError(null);
    setBusyKey(`add_${type}`);
    try {
      await createFundCategory({ type, name });
      setNewNames((prev) => ({ ...prev, [type]: '' }));
      onChanged();
    } catch (err) {
      setError((err as Error).message || 'Không thể thêm hạng mục');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggle = async (category: FundCategory) => {
    setError(null);
    setBusyKey(category.id);
    try {
      await updateFundCategory(category.id, { isActive: category.isActive === false });
      onChanged();
    } catch (err) {
      setError((err as Error).message || 'Không thể cập nhật hạng mục');
    } finally {
      setBusyKey(null);
    }
  };

  const renderColumn = (type: FundTransactionType) => {
    const list = categories.filter((c) => c.type === type);
    const isOut = type === 'OUT';
    return (
      <div className="space-y-2">
        <h4 className={`text-sm font-semibold ${isOut ? 'text-rose-300' : 'text-emerald-300'}`}>
          {isOut ? 'Hạng mục CHI' : 'Hạng mục THU'}
        </h4>
        <ul className="space-y-1.5">
          {list.map((c) => {
            const hidden = c.isActive === false;
            return (
              <li
                key={c.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-base)]"
              >
                <span className={`text-sm ${hidden ? 'text-[var(--fp-text-muted)] line-through' : 'text-white'}`}>{c.name}</span>
                <button
                  type="button"
                  onClick={() => handleToggle(c)}
                  disabled={busyKey === c.id}
                  className="p-1 rounded text-[var(--fp-text-muted)] hover:text-white disabled:opacity-50"
                  title={hidden ? 'Hiện lại' : 'Ẩn (khoản cũ vẫn giữ nguyên)'}
                >
                  {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </li>
            );
          })}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void handleAdd(type);
          }}
        >
          <input
            type="text"
            value={newNames[type]}
            onChange={(e) => setNewNames((prev) => ({ ...prev, [type]: e.target.value }))}
            placeholder={isOut ? 'VD: Xăng xe' : 'VD: Hoàn ứng'}
            maxLength={60}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={!newNames[type].trim() || busyKey === `add_${type}`}
            className="px-3 rounded-lg text-white bg-[var(--fp-accent)] disabled:opacity-50 shrink-0"
            title="Thêm hạng mục"
          >
            <Plus size={16} />
          </button>
        </form>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[3200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl p-6"
        style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}
      >
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--fp-border)]">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-lg bg-[var(--fp-accent)]/10 text-[var(--fp-accent)]">
              <Tags size={20} />
            </span>
            <h3 className="text-lg font-bold text-white">Hạng mục thu chi</h3>
          </div>
          <button type="button" onClick={handleClose} className="text-[var(--fp-text-muted)] hover:text-white p-1 rounded-lg">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {renderColumn('OUT')}
          {renderColumn('IN')}
        </div>
        <p className="mt-4 text-xs text-[var(--fp-text-muted)]">
          Hạng mục đã dùng không xóa được, chỉ ẩn đi để không hiện khi nhập mới. Các khoản cũ vẫn giữ nguyên hạng mục.
        </p>
      </div>
    </div>
  );
}
