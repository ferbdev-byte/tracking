'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import './calm-hr.css';

export interface HrDialogProps {
  open: boolean;
  title: React.ReactNode;
  children: React.ReactNode;
  actions: React.ReactNode;
  /** Gọi khi bấm X hoặc Esc; không đóng khi bấm nền (giữ như modal từ chối hôm nay). */
  onClose: () => void;
  closeLabel?: string;
  className?: string;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dùng chung cho màn Nhân sự (SH-SUP · GỘP LR-042/LR-050): `role="dialog" aria-modal aria-labelledby`,
 * Esc đóng, focus đi vào dialog khi mở và trả về phần tử trước đó khi đóng, Tab quay vòng trong dialog.
 * Render tại chỗ (không portal) để giữ token `.fp-calm`.
 */
export function HrDialog({ open, title, children, actions, onClose, closeLabel = 'Đóng', className = '' }: HrDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = (document.activeElement as HTMLElement | null) ?? null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>('textarea, input, select') ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!focusable.length) return;
      const firstEl = focusable[0];
      const lastEl = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === firstEl || !panel.contains(active))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && active === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    // Capture để Esc của dialog không rơi xuống Drawer chi tiết đang mở phía dưới.
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      const previous = restoreFocusRef.current;
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className={`hr-dialog-root fp-calm${className ? ` ${className}` : ''}`}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="hr-dialog">
        <div className="hr-dialog-head">
          <h2 id={titleId} className="hr-dialog-title">{title}</h2>
          <button type="button" className="calm-drawer-close" onClick={onClose} aria-label={closeLabel}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {children}
        <div className="hr-dialog-actions">{actions}</div>
      </div>
    </div>
  );
}

export default HrDialog;
