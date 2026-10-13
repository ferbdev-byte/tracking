'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';

import LucianStackingToast, { LucianToastItem, LucianToastType } from '../ui/LucianStackingToast';

export type ToastType = LucianToastType;

export interface ToastContextType {
  showToast: (message: string, type?: ToastType, title?: string, actionLabel?: string, onAction?: () => void) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<LucianToastItem[]>([]);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', title?: string, actionLabel?: string, onAction?: () => void) => {
      const id = Math.random().toString(36).substring(2, 11);
      setToasts((prev) => [{ id, message, type, title, actionLabel, onAction }, ...prev]);
    },
    []
  );

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <LucianStackingToast toasts={toasts} onDismiss={removeToast} />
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
