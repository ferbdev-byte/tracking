'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import './calm-primitives.css';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Chiều rộng desktop (340–440 px cho chi tiết bản ghi; 540 cho ngăn thông báo). */
  width?: number;
  closeLabel?: string;
  className?: string;
}

/**
 * Drawer phải (desktop) / sheet đáy (mobile) cho chi tiết bản ghi (Calm Enterprise · Drawer).
 * `role="dialog" aria-modal`; Esc và nút Đóng đóng; focus đi vào drawer khi mở và trả về phần tử trước đó khi đóng.
 * Render tại chỗ (không portal) để giữ token của khung `.fp-calm`; tự mang class `fp-calm` phòng khi dùng ngoài khung.
 */
export function Drawer({ open, onClose, title, children, footer, width = 440, closeLabel = 'Đóng', className = '' }: DrawerProps) {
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
    const firstFocusable = panel?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    (firstFocusable ?? panel)?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const previous = restoreFocusRef.current;
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className={`calm-drawer-root fp-calm${className ? ` ${className}` : ''}`}>
      <div className="calm-drawer-backdrop" onClick={onClose} aria-hidden="true" />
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
          <button type="button" className="calm-drawer-close" onClick={onClose} aria-label={closeLabel}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="calm-drawer-body">{children}</div>
        {footer && <div className="calm-drawer-footer">{footer}</div>}
      </div>
    </div>
  );
}

export default Drawer;
