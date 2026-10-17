'use client';

import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useGSAP, animateModalEnter, gsap, isReducedMotion } from '../lib/motion';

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
  const modalContainerRef = React.useRef<HTMLDivElement>(null);

  // Reset input when modal opens/closes
  React.useEffect(() => {
    if (open) {
      setMatchInput('');
    }
  }, [open]);

  useGSAP(() => {
    if (open && modalContainerRef.current) {
      const card = modalContainerRef.current.querySelector('.modal-card');
      if (card) animateModalEnter(card);
      if (isReducedMotion()) {
        gsap.set(modalContainerRef.current, { autoAlpha: 1, clearProps: 'opacity,visibility' });
      } else {
        gsap.fromTo(
          modalContainerRef.current,
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.2, ease: 'power2.out', overwrite: 'auto', clearProps: 'opacity,visibility' }
        );
      }
    }
  }, { scope: modalContainerRef, dependencies: [open] });

  if (!open) return null;

  const canConfirm = !requireMatch || matchInput === requireMatch;

  return (
    <div 
      ref={modalContainerRef}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
    >
      <div 
        className="modal-card w-full max-w-md bg-[var(--fp-bg-card)] border border-[var(--fp-border)] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg ${isDestructive ? 'bg-[var(--fp-offline-bg,rgba(239,68,68,0.1))] text-[var(--fp-offline,#ef4444)]' : 'bg-[var(--fp-accent-subtle)] text-[var(--fp-accent)]'}`}>
              <AlertTriangle size={18} strokeWidth={2.5} />
            </div>
            <h3 className="text-base font-bold text-[var(--fp-text-primary)]">{title}</h3>
          </div>
          <button 
            onClick={onCancel}
            className="p-1.5 text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-elevated)] rounded-lg transition-colors"
          >
            <X size={18} strokeWidth={2.5} />
          </button>
        </div>
        
        {/* Body */}
        <div className="p-6">
          <div className="text-[14px] text-[var(--fp-text-secondary)] leading-relaxed whitespace-pre-wrap">
            {message}
          </div>
          {requireMatch && (
            <div className="mt-4">
              <label className="block text-xs font-bold text-[var(--fp-text-primary)] mb-1.5 uppercase tracking-wider">
                Nhập <span className="text-[var(--fp-text-primary)] font-mono bg-[var(--fp-bg-elevated)] px-1 rounded">{requireMatch}</span> để xác nhận
              </label>
              <input
                type="text"
                value={matchInput}
                onChange={e => setMatchInput(e.target.value)}
                className="w-full bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-lg px-3 py-2 text-sm font-medium text-[var(--fp-text-primary)] focus:ring-2 focus:ring-[var(--fp-offline,#ef4444)] outline-none"
                placeholder={requireMatch}
                autoComplete="off"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
          <button 
            onClick={onCancel}
            className="px-4 py-2 text-[13px] font-bold text-[var(--fp-text-secondary)] hover:text-[var(--fp-text-primary)] hover:bg-[var(--fp-bg-elevated)] rounded-lg transition-colors"
          >
            {cancelText}
          </button>
          <button 
            disabled={!canConfirm}
            onClick={() => {
              if (canConfirm) {
                onConfirm();
                onCancel();
              }
            }}
            className={`px-4 py-2 text-[13px] font-bold rounded-lg transition-colors shadow-sm flex items-center gap-2 ${
              !canConfirm
                ? 'bg-[var(--fp-bg-elevated)] text-[var(--fp-text-muted)] cursor-not-allowed border border-[var(--fp-border)]'
                : isDestructive 
                  ? 'bg-[var(--fp-offline,#ef4444)] hover:bg-red-600 text-white shadow-red-500/20' 
                  : 'bg-[var(--fp-accent)] hover:bg-orange-600 text-white shadow-orange-500/20'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
