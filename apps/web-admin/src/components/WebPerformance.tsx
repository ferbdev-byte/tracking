'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useReportWebVitals } from 'next/web-vitals';

const report: Parameters<typeof useReportWebVitals>[0] = ({ name, value, rating }) => {
  // Production retains warnings; omit URLs, DOM targets and account information.
  console.warn('[PERF] web-vital', JSON.stringify({ name, value, rating }));
};

export default function WebPerformance() {
  useReportWebVitals(report);
  const pathname = usePathname();
  const lastClick = useRef(0);
  useEffect(() => {
    const clicked = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (link && link.origin === location.origin && link.pathname !== location.pathname) lastClick.current = performance.now();
    };
    document.addEventListener('click', clicked, true);
    return () => document.removeEventListener('click', clicked, true);
  }, []);
  useEffect(() => {
    if (document.hidden) return;
    const started = performance.now();
    const clicked = lastClick.current;
    lastClick.current = 0;
    let previous = started;
    let clickToFrameMs: number | null = null;
    let longTasks = 0, longestTaskMs = 0;
    const frameTimes: number[] = [];
    let observer: PerformanceObserver | undefined;
    try {
      observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) { longTasks++; longestTaskMs = Math.max(longestTaskMs, entry.duration); }
      });
      observer.observe({ type: 'longtask' });
    } catch { observer = undefined; }
    let raf: number;
    const sample = (now: number) => {
      if (document.hidden) { observer?.disconnect(); return; }
      if (clickToFrameMs === null && clicked) clickToFrameMs = now - clicked;
      frameTimes.push(now - previous);
      previous = now;
      if (now - started >= 2000) {
        observer?.disconnect();
        frameTimes.sort((a, b) => a - b);
        console.warn('[PERF] route-window', JSON.stringify({ clickToFrameMs, frames: frameTimes.length,
          p95FrameMs: frameTimes[Math.max(0, Math.ceil(frameTimes.length * 0.95) - 1)],
          longTasks: observer ? longTasks : null, longestTaskMs: observer ? longestTaskMs : null }));
        return;
      }
      raf = requestAnimationFrame(sample);
    };
    raf = requestAnimationFrame(sample);
    return () => { cancelAnimationFrame(raf); observer?.disconnect(); };
  }, [pathname]);
  return null;
}
