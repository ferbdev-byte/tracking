'use client';
import { useEffect, useState } from 'react';
import { nextGpsBoundary } from '../lib/shiftPrivacy';

// Schedule the policy boundary itself; ordinary polling can run after the cutoff.
export function useTrackingPrivacyClock(refreshMs = 15000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      if (!document.hidden) timer = setTimeout(refresh, Math.min(refreshMs, nextGpsBoundary(time) - time));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [refreshMs]);
  return now;
}
