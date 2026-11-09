'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import '../calm-primitives.css';
import './org.css';

export interface FormDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Chiều rộng desktop (artboard ORG/ACC: 540 px). */
  width?: number;
  closeLabel?: string;
  /**
   * Esc đóng drawer. Mặc định `false` để giữ đúng hành vi modal hôm nay của /organization và /accounts
   * (chỉ X / Hủy đóng — OA-072, CLARIFY Q15 giữ hiện trạng). Bấm nền KHÔNG bao giờ đóng.
   */
  closeOnEscape?: boolean;
  /** Khi có, thân + chân drawer được bọc trong <form onSubmit>. */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
  /** Khóa nút X (đang gửi). */
  closeDisabled?: boolean;
  className?: string;
}

/**
 * Drawer phải (desktop) / sheet đáy (mobile) cho FORM của mảng Tổ chức. Dùng lại lớp CSS của primitive `Drawer`
 * (`calm-drawer-*`) nhưng không tự đóng khi Esc / bấm nền (giữ hành vi modal hiện tại).
 * `role="dialog" aria-modal`; focus đi vào ô đầu tiên khi mở, trả về phần tử trước đó khi đóng.
 */
export function FormDrawer({
  open,
  onClose,
  title,
  children,
  footer,
  width = 540,
  closeLabel = 'Đóng',
  closeOnEscape = false,
  onSubmit,
  closeDisabled = false,
  className = '',
}: FormDrawerProps) {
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
    const firstField = panel?.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea, button:not(.calm-drawer-close), [href], [tabindex]:not([tabindex="-1"])');
    (firstField ?? panel)?.focus();
    return () => {
      const previous = restoreFocusRef.current;
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open || !closeOnEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, closeOnEscape]);

  if (!open) return null;

  const body = (
    <>
      <div className="calm-drawer-body calm-org-drawer-body">{children}</div>
      {footer && <div className="calm-drawer-footer">{footer}</div>}
    </>
  );

  return (
    <div className={`calm-drawer-root fp-calm${className ? ` ${className}` : ''}`}>
      <div className="calm-drawer-backdrop" aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="calm-drawer"
        style={{ '--calm-drawer-width': `${width}px` } as React.CSSProperties}
      >
        <div className="calm-drawer-header">
          <h2 id={titleId} className="calm-drawer-title">{title}</h2>
          <button type="button" className="calm-drawer-close" onClick={onClose} aria-label={closeLabel} disabled={closeDisabled}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {onSubmit ? (
          <form className="calm-drawer-form" onSubmit={onSubmit}>
            {body}
          </form>
        ) : (
          body
        )}
      </div>
    </div>
  );
}

export default FormDrawer;
