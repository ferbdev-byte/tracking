'use client';

import React, { useState, useCallback } from 'react';
import { Copy, Check } from 'lucide-react';
import { useToast } from '@/components/providers/ToastProvider';
import './lucian-109.css';

interface LucianCodeCopyWidgetProps {
  code: string;
  language?: string;
  title?: string;
  className?: string;
}

/**
 * [CUSTOM-BUILT COMPONENT / MÃ TỰ VIẾT]
 * Component sao chép nhanh khối code hoặc đoạn text với phản hồi micro-interaction mượt mà.
 * Lưu ý: Đây là mã tự phát triển cho FieldPulse, không phải mã gốc từ thư viện Lucian UX/UI.
 */
export function LucianCodeCopyWidget({
  code,
  language = 'json',
  title = 'Dữ liệu kỹ thuật',
  className = '',
}: LucianCodeCopyWidgetProps) {
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      showToast('Đã sao chép vào bộ nhớ tạm', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Không thể sao chép dữ liệu', 'error');
    }
  }, [code, showToast]);

  return (
    <div className={`u109-container ${className}`} role="region" aria-label={title}>
      <div className="u109-header">
        <span>{title} {language && <span className="opacity-60 font-mono">({language})</span>}</span>
        <button
          type="button"
          onClick={handleCopy}
          className={`u109-copy-btn ${copied ? 'copied' : ''}`}
          aria-label={copied ? 'Đã sao chép' : 'Sao chép mã'}
        >
          {copied ? <Check size={13} strokeWidth={2.5} /> : <Copy size={13} />}
          <span>{copied ? 'Đã chép!' : 'Sao chép'}</span>
        </button>
      </div>
      <pre className="u109-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface LucianInlineCopyPillProps {
  text: string;
  displayLabel?: string;
  tooltip?: string;
}

/**
 * Lucian UX/UI 109 - Inline Copy Pill
 * Sao chép nhanh giá trị ngắn (ID, UUID, GPS, Token)
 */
export function LucianInlineCopyPill({
  text,
  displayLabel,
  tooltip = 'Click để sao chép',
}: LucianInlineCopyPillProps) {
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast(`Đã chép: ${displayLabel || text}`, 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Không thể sao chép', 'error');
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`u109-inline-pill ${copied ? 'copied' : ''}`}
      title={copied ? 'Đã sao chép!' : tooltip}
      aria-label={`Sao chép ${displayLabel || text}`}
    >
      <span>{displayLabel || text}</span>
      {copied ? <Check size={11} strokeWidth={2.5} /> : <Copy size={11} />}
    </button>
  );
}

export default LucianCodeCopyWidget;
