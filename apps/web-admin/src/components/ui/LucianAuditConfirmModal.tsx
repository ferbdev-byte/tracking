'use client';

import React, { useState, useEffect } from 'react';
import { AlertTriangle, ShieldAlert, History, Loader2 } from 'lucide-react';
import './lucian-110.css';

interface LucianAuditConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
  title: string;
  description: string;
  actionType?: 'danger' | 'warning';
  actionName: string;
  targetIdentifier?: string;
  confirmLabel?: string;
}

/**
 * Lucian UX/UI 110 - Audit-Logged Confirmation Modal
 * Hộp thoại xác nhận thao tác quan trọng, bắt buộc xác nhận và ghi nhận nhật ký kiểm toán (Audit Log).
 */
export function LucianAuditConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  actionType = 'danger',
  confirmLabel = 'Xác nhận thực hiện',
}: LucianAuditConfirmModalProps) {
  const [reason, setReason] = useState('');
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [countdown, setCountdown] = useState(3);

  // Đếm ngược 3 giây an toàn khi mở modal
  useEffect(() => {
    if (!isOpen) return;

    let timer: NodeJS.Timeout | null = null;
    let count = 3;

    timer = setInterval(() => {
      count -= 1;
      setCountdown(count);
      if (count <= 0 && timer) {
        clearInterval(timer);
      }
    }, 1000);

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAction = async () => {
    if (countdown > 0 || !confirmedCheck) return;
    setIsSubmitting(true);

    try {
      // Thực hiện hành động chính
      await onConfirm(reason.trim());
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="u110-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="u110-modal"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="u110-title"
        aria-describedby="u110-desc"
      >
        {/* Header */}
        <div className="u110-header">
          <div className={`u110-icon-box ${actionType}`}>
            {actionType === 'danger' ? <ShieldAlert size={22} /> : <AlertTriangle size={22} />}
          </div>
          <div>
            <h3 id="u110-title" className="u110-title">{title}</h3>
            <p id="u110-desc" className="u110-desc">{description}</p>
          </div>
        </div>

        {/* Body */}
        <div className="u110-body">
          <div className="u110-audit-notice">
            <History size={16} className="shrink-0" />
            <span>Thao tác nhạy cảm: Máy chủ hệ thống sẽ tự động ghi nhật ký kiểm toán (Audit Log) phía server cho hành động này.</span>
          </div>

          <div className="u110-input-group">
            <label htmlFor="u110-reason" className="u110-label">
              Lý do xác nhận <span className="text-[var(--fp-text-muted)] font-normal">(ghi chú xác nhận, không lưu vào DB)</span>
            </label>
            <textarea
              id="u110-reason"
              className="u110-textarea"
              placeholder="Nhập ghi chú xác nhận (VD: Điều chuyển công tác, Xóa tài khoản thử nghiệm...)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <label className="u110-confirm-check">
            <input
              type="checkbox"
              checked={confirmedCheck}
              onChange={(e) => setConfirmedCheck(e.target.checked)}
              disabled={isSubmitting}
              className="w-4 h-4 rounded text-rose-500 focus:ring-0"
            />
            <span>Tôi đã kiểm tra kỹ thông tin và chịu trách nhiệm về thao tác này</span>
          </label>
        </div>

        {/* Footer */}
        <div className="u110-footer">
          <button
            type="button"
            className="u110-btn cancel"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            className={`u110-btn ${actionType === 'danger' ? 'confirm-danger' : 'confirm-warning'}`}
            onClick={handleAction}
            disabled={isSubmitting || !confirmedCheck || countdown > 0}
          >
            {isSubmitting ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Đang ghi nhận...
              </>
            ) : countdown > 0 ? (
              `Chờ xác nhận (${countdown}s)`
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default LucianAuditConfirmModal;
