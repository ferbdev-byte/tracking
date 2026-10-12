'use client';

import { useEffect, useRef } from 'react';

interface UseVisibilityIntervalOptions {
  enabled?: boolean;
}

/**
 * Hook quản lý chu kỳ polling nhận biết Page Visibility:
 * - Khi tab ẩn (document.hidden): Tự động dừng interval để tiết kiệm CPU và network
 * - Khi quay lại tab (visible): Gọi callback ngay lập tức 1 lần rồi mới khởi động lại interval
 * - Lúc mount: Chỉ bật timer, KHÔNG gọi trùng callback (tránh double-fetch với initial load)
 * - Dọn dẹp sạch sẽ listener và timer khi unmount hoặc khi enabled = false
 */
export function useVisibilityInterval(
  callback: (isPeriodic?: boolean) => void | Promise<void>,
  delayMs: number | null,
  options?: UseVisibilityIntervalOptions
): void {
  const enabled = options?.enabled ?? true;
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || delayMs === null || delayMs <= 0) {
      return;
    }

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startTimer = () => {
      if (!intervalId) {
        intervalId = setInterval(() => {
          savedCallback.current(true);
        }, delayMs);
      }
    };

    const stopTimer = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    // Nếu tab đang hiển thị khi mount/enable, bắt đầu timer (không gọi callback ngay để tránh double-fetch)
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      startTimer();
    }

    let lastTriggerTime = 0;

    const handleActive = () => {
      const now = Date.now();
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        if (now - lastTriggerTime > 1000) {
          lastTriggerTime = now;
          savedCallback.current(false);
        }
        stopTimer();
        startTimer();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleActive();
      } else {
        stopTimer();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleActive);

    return () => {
      stopTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleActive);
    };
  }, [delayMs, enabled]);
}

