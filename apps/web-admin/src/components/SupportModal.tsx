'use client';

import { X, BookOpen, MessageCircle, HelpCircle, Mail, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export default function SupportModal({ open, onClose }: { open: boolean, onClose: () => void }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!open || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex justify-center items-center p-4 sm:p-6 overflow-hidden">
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-sm animate-fp-fade-in"
        onClick={onClose}
      />
      
      <div className="relative w-full max-w-2xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-xl)] flex flex-col max-h-[90vh] overflow-hidden animate-fp-zoom-in shrink-0">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--fp-border)] bg-[var(--fp-bg-panel)] relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--fp-accent)]/10 to-transparent pointer-events-none" />
          <div className="flex items-center gap-3 relative z-10">
            <div className="w-10 h-10 rounded-xl bg-[var(--fp-accent)]/10 border border-[var(--fp-accent)]/30 flex items-center justify-center text-[var(--fp-accent)]">
              <HelpCircle size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--fp-text-primary)] leading-tight">Hỗ trợ & Tài liệu</h2>
              <p className="text-sm text-[var(--fp-text-muted)] mt-0.5">Trung tâm trợ giúp FieldPulse</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="relative z-10 w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto">
          
          <a href="#" className="flex flex-col p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] hover:border-[var(--fp-accent)]/50 hover:bg-[var(--fp-bg-hover)] transition-all group">
            <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <BookOpen size={24} />
            </div>
            <h3 className="font-bold text-[var(--fp-text-primary)] mb-1 flex items-center justify-between">
              Tài liệu hướng dẫn <ExternalLink size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
            </h3>
            <p className="text-sm text-[var(--fp-text-secondary)]">Xem cách thiết lập Geofence, đối soát check-in và quản lý nhân viên.</p>
          </a>

          <a href="#" className="flex flex-col p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] hover:border-[var(--fp-accent)]/50 hover:bg-[var(--fp-bg-hover)] transition-all group">
            <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <MessageCircle size={24} />
            </div>
            <h3 className="font-bold text-[var(--fp-text-primary)] mb-1 flex items-center justify-between">
              Chat với Hỗ trợ viên <ExternalLink size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
            </h3>
            <p className="text-sm text-[var(--fp-text-secondary)]">Live chat 24/7 với đội ngũ kỹ thuật của FieldPulse.</p>
          </a>

          <a href="mailto:support@fieldpulse.com" className="flex flex-col p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] hover:border-[var(--fp-accent)]/50 hover:bg-[var(--fp-bg-hover)] transition-all group md:col-span-2">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 shrink-0 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Mail size={24} />
              </div>
              <div>
                <h3 className="font-bold text-[var(--fp-text-primary)] mb-1">Gửi Email Yêu cầu (Ticketing)</h3>
                <p className="text-sm text-[var(--fp-text-secondary)]">Báo cáo lỗi phần mềm hoặc yêu cầu phát triển thêm tính năng riêng cho doanh nghiệp.</p>
                <div className="mt-2 text-[var(--fp-accent)] text-sm font-medium">support@fieldpulse.com</div>
              </div>
            </div>
          </a>

        </div>

      </div>
    </div>,
    document.body
  );
}
