/* Lucian UX/UI Prompt #008 · MIT License (c) 2026 Seokwoooo · Copy button that turns into a check */
'use client';

import React, { useState, useRef, useCallback } from 'react';
import './lucian-008.css';

interface LucianCopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  size?: 'sm' | 'md';
}

/**
 * Lucian UX/UI #008 - Copy Button that turns into a check
 * Nút sao chép chuyển đổi mượt mà giữa icon hai ô vuông và dấu tích nét vẽ xanh,
 * kèm bong bóng thông báo "Đã chép!" nảy nhẹ phía trên.
 */
export function LucianCopyButton({
  text,
  label = 'Sao chép',
  copiedLabel = 'Đã chép!',
  className = '',
  size = 'md',
}: LucianCopyButtonProps) {
  const [isCopied, setIsCopied] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleCopy = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback cho môi trường không có clipboard API
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-9999px';
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }

      setIsCopied(true);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        setIsCopied(false);
      }, 1800);
    } catch {
      // Bỏ qua lỗi sao chép
    }
  }, [text]);

  const btnStyle = size === 'sm' ? { width: '30px', height: '30px', borderRadius: '8px' } : undefined;

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`u008-btn ${isCopied ? 'is-copied' : ''} ${className}`}
      style={btnStyle}
      aria-label={isCopied ? copiedLabel : label}
      title={isCopied ? copiedLabel : label}
    >
      <svg className="u008-cp" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
        <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
      </svg>
      <svg className="u008-ok" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5.5 12.5l4.2 4.2L18.5 8" />
      </svg>
      <span className="u008-tip" role="status" aria-live="polite">
        {isCopied ? copiedLabel : ''}
      </span>
    </button>
  );
}

interface LucianCodeCopyBoxProps {
  code: string;
  label?: string;
  className?: string;
}

/**
 * Khung hiển thị mã kèm hiệu ứng quét sáng (gleam) khi nhấn sao chép
 */
export function LucianCodeCopyBox({
  code,
  label = 'Sao chép lệnh',
  className = '',
}: LucianCodeCopyBoxProps) {
  const [isCopied, setIsCopied] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleCopy = useCallback(async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
      }
      setIsCopied(true);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        setIsCopied(false);
      }, 1800);
    } catch {
      // Ignored
    }
  }, [code]);

  return (
    <div className={`u008-box ${isCopied ? 'is-copied' : ''} ${className}`}>
      <code className="u008-code">{code}</code>
      <button
        type="button"
        onClick={handleCopy}
        className={`u008-btn ${isCopied ? 'is-copied' : ''}`}
        aria-label={label}
      >
        <svg className="u008-cp" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
          <path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
        </svg>
        <svg className="u008-ok" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5.5 12.5l4.2 4.2L18.5 8" />
        </svg>
        <span className="u008-tip" role="status" aria-live="polite">
          {isCopied ? 'Đã chép!' : ''}
        </span>
      </button>
    </div>
  );
}
