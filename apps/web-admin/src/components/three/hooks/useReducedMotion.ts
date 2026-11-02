'use client';

import { createContext, createElement, useContext, useState, useEffect, type ReactNode } from 'react';
import { checkPrefersReducedMotion } from '@/lib/gfx';

// Trang bọc trong ForceMotionProvider luôn chạy hiệu ứng, bỏ qua tùy chọn giảm chuyển động của OS.
const ForceMotionContext = createContext(false);

export function ForceMotionProvider({ children }: { children: ReactNode }) {
  return createElement(ForceMotionContext.Provider, { value: true }, children);
}

export function useForceMotion(): boolean {
  return useContext(ForceMotionContext);
}

export function useReducedMotion(): boolean {
  const forceMotion = useForceMotion();
  const [prefersReduced, setPrefersReduced] = useState(false);

  useEffect(() => {
    setPrefersReduced(checkPrefersReducedMotion());

    try {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      const listener = (event: MediaQueryListEvent) => {
        setPrefersReduced(event.matches);
      };

      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    } catch {
      // Fallback cho trình duyệt cũ
    }
  }, []);

  return !forceMotion && prefersReduced;
}
