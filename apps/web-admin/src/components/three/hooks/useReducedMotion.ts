'use client';

import { useState, useEffect } from 'react';
import { checkPrefersReducedMotion } from '@/lib/gfx';

export function useReducedMotion(): boolean {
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

  return prefersReduced;
}
