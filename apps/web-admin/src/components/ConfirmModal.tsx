'use client';

import React from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import '@/components/calm/dialogs/calm-dialogs.css';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean;
  requireMatch?: string; // If provided, user must type this exactly to confirm
}

/**
 * ConfirmModal dùng chung (SH-240; HR-LV, ORG-ACC, PY-DET, PY-IMP): confirm chạy onConfirm rồi onCancel; nền và Esc không đóng;
 * ô gõ xác nhận khớp chính xác (đặt lại mỗi lần mở); biến thể destructive đỏ. Giao diện Calm Enterprise, tự mang class fp-calm.
 */
export default function ConfirmModal({
  open,
  title,
  message,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  onConfirm,
  onCancel,
  isDestructive = false,
  requireMatch
}: ConfirmModalProps) {
  const [matchInput, setMatchInput] = React.useState('');
  const matchId = React.useId();
  const titleId = React.useId();

  // Reset input when modal opens/closes
  React.useEffect(() => {
    if (open) {
      setMatchInput('');
    }
  }, [open]);

  if (!open) return null;

  const canConfirm = !requireMatch || matchInput === requireMatch;

  return (
    <div className="fp-calm calm-dlg-root">
      <div
        className={`calm-dlg calm-dlg--sm${isDestructive ? ' calm-dlg--danger' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="calm-dlg-h">
          <span className={`calm-cfm-icon${isDestructive ? ' calm-cfm-icon--danger' : ''}`} aria-hidden="true">
            {isDestructive ? <AlertTriangle size={20} /> : <Info size={20} />}
          </span>
          <h2 id={titleId} className={`calm-dlg-title${isDestructive ? ' calm-dlg-title--danger' : ''}`}>{title}</h2>
          <button type="button" onClick={onCancel} className="calm-dlg-x" aria-label="Đóng hộp xác nhận">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="calm-dlg-b">
          <div className="calm-cfm-message">{message}</div>
          {requireMatch && (
            <div>
              <label className="calm-dlg-label" htmlFor={matchId}>
                Nhập <b className="calm-dlg-code">{requireMatch}</b> để xác nhận
              </label>
              <input
                id={matchId}
                type="text"
                value={matchInput}
                onChange={e => setMatchInput(e.target.value)}
                className="calm-dlg-input"
                placeholder={requireMatch}
                autoComplete="off"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="calm-dlg-f calm-dlg-f--end">
          <button type="button" onClick={onCancel} className="calm-dlg-btn">
            {cancelText}
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => {
              if (canConfirm) {
                onConfirm();
                onCancel();
              }
            }}
            className={`calm-dlg-btn ${isDestructive ? 'calm-dlg-btn--danger' : 'calm-dlg-btn--primary'}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
