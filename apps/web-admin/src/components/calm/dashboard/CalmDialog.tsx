'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { CalmPortal } from './CalmPortal';
import './calm-dashboard.css';

export interface CalmDialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Chiều rộng tối đa (px), mặc định 720. */
  width?: number;
  closeLabel?: string;
  /** Bấm nền để đóng (mặc định có). */
  closeOnBackdrop?: boolean;
  /** Esc để đóng (mặc định có). */
  closeOnEscape?: boolean;
  /** Phần tử phụ cạnh tiêu đề (chip đếm…). */
  titleExtra?: React.ReactNode;
  panelClassName?: string;
  /** Ref tới lớp phủ (cho animation GSAP của modal ảnh). */
  containerRef?: React.Ref<HTMLDivElement>;
}

/**
 * Modal dùng chung của mảng 02 (Bảng cảnh báo thông minh, Ảnh Check-in, Hồ Sơ Nhân Sự):
 * `role="dialog" aria-modal aria-labelledby`, nút X có aria-label, Esc / bấm nền tùy chọn,
 * focus đi vào modal khi mở và trả về phần tử trước đó khi đóng. Render qua CalmPortal (tại chỗ khi SSR/test).
 */
export function CalmDialog({
  open, onClose, title, children, footer, width = 720, closeLabel = 'Đóng',
  closeOnBackdrop = true, closeOnEscape = true, titleExtra, panelClassName = '', containerRef,
}: CalmDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = (document.activeElement as HTMLElement | null) ?? null;
    const panel = panelRef.current;
    const firstFocusable = panel?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    (firstFocusable ?? panel)?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape) {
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
  }, [open, closeOnEscape]);

  if (!open) return null;

  return (
    <CalmPortal>
      <div
        ref={containerRef}
        className="calm-overlay"
        onClick={closeOnBackdrop ? onClose : undefined}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={`calm-dlg${panelClassName ? ` ${panelClassName}` : ''}`}
          style={{ '--calm-dlg-width': `${width}px` } as React.CSSProperties}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="calm-dlg-head">
            <h2 id={titleId} className="calm-dlg-title">{title}{titleExtra}</h2>
            <button type="button" className="calm-icon-btn" onClick={onClose} aria-label={closeLabel}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="calm-dlg-body">{children}</div>
          {footer && <div className="calm-dlg-foot">{footer}</div>}
        </div>
      </div>
    </CalmPortal>
  );
}

export default CalmDialog;
