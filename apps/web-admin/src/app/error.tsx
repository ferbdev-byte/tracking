'use client';

import { useEffect } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: ErrorProps) {
  useEffect(() => {
    // Log runtime exception for monitoring
    console.error('[WebAdmin Error Boundary]:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[var(--fp-bg-base)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md p-6 sm:p-8 rounded-3xl bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] shadow-[var(--fp-shadow-xl)] text-center flex flex-col items-center">
        {/* Warning Icon Glow */}
        <div className="w-16 h-16 rounded-2xl bg-orange-500/10 border border-orange-500/20 text-orange-400 flex items-center justify-center mb-5 shadow-[0_0_20px_rgba(249,115,22,0.15)]">
          <AlertTriangle size={32} />
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-[var(--fp-text-primary)] tracking-tight">
          Đã xảy ra sự cố hiển thị
        </h1>

        <p className="text-sm text-[var(--fp-text-muted)] mt-2 leading-relaxed">
          Ứng dụng gặp gián đoạn tạm thời khi tải dữ liệu cho trang này. Vui lòng tải lại trang hoặc quay lại Bảng điều khiển.
        </p>

        {error?.message && (
          <div className="mt-4 p-3 rounded-xl bg-black/40 border border-[var(--fp-border)] text-left w-full overflow-hidden">
            <span className="text-[11px] font-mono text-zinc-400 block truncate">
              {error.message}
            </span>
            {error.digest && (
              <span className="text-[10px] font-mono text-zinc-500 block mt-1">
                Digest: {error.digest}
              </span>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full mt-6">
          <button
            onClick={() => reset()}
            className="w-full sm:flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold bg-[var(--fp-accent)] hover:opacity-90 text-white transition-all text-sm shadow-sm cursor-pointer"
          >
            <RotateCcw size={15} />
            <span>Thử tải lại</span>
          </button>

          <button
            onClick={() => {
              window.location.href = '/';
            }}
            className="w-full sm:flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold bg-[var(--fp-bg-hover)] hover:bg-[var(--fp-border)] text-[var(--fp-text-primary)] border border-[var(--fp-border)] transition-all text-sm cursor-pointer"
          >
            <Home size={15} />
            <span>Về Trang chủ</span>
          </button>
        </div>
      </div>
    </div>
  );
}
