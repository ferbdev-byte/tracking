'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';

interface Toast {
  id: string;
  title?: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType, title?: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info', title?: string) => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type, title }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-3 pointer-events-none w-full max-w-sm">
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isSuccess = toast.type === 'success';

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto overflow-hidden animate-fp-fade-up rounded-xl border backdrop-blur-xl shadow-[var(--fp-shadow-lg)] p-4 relative group flex items-start gap-3
                ${isError ? 'bg-[rgba(239,68,68,0.1)] border-[rgba(239,68,68,0.2)]' : 
                  isSuccess ? 'bg-[rgba(34,197,94,0.1)] border-[rgba(34,197,94,0.2)]' : 
                  'bg-[var(--fp-bg-panel)] border-[var(--fp-border)]'}
              `}
            >
              {/* Icon */}
              <div className="shrink-0 mt-0.5">
                {isError ? (
                  <AlertCircle size={20} className="text-red-500" />
                ) : isSuccess ? (
                  <CheckCircle2 size={20} className="text-green-500" />
                ) : (
                  <Info size={20} className="text-blue-500" />
                )}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0 pr-6">
                {toast.title && (
                  <h4 className={`font-bold text-sm mb-1 ${isError ? 'text-red-500' : isSuccess ? 'text-green-500' : 'text-[var(--fp-text-primary)]'}`}>
                    {toast.title}
                  </h4>
                )}
                <p className="text-sm text-[var(--fp-text-secondary)] leading-relaxed whitespace-pre-wrap">
                  {toast.message}
                </p>
              </div>

              {/* Close Button */}
              <button
                onClick={() => removeToast(toast.id)}
                className="absolute top-3 right-3 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X size={14} className="text-[var(--fp-text-muted)]" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
