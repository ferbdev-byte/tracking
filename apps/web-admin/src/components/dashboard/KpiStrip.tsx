'use client';

import { memo, useRef } from 'react';
import { LucianRollingNumber } from '../ui/LucianRollingNumber';
import { useGSAP, animateStagger } from '@/lib/motion';
import TiltCard from '../ui/TiltCard';

export const KpiStrip = memo(function KpiStrip({
  countCheckedIn,
  countLive,
  countStale,
  countOffline,
  currentFilter,
  onFilterChange,
  loading = false,
}: {
  countCheckedIn: number;
  countLive: number;
  countStale: number;
  countOffline: number;
  currentFilter: string;
  onFilterChange: (filter: string) => void;
  loading?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasAnimatedRef = useRef<boolean>(false);

  useGSAP(() => {
    if (!hasAnimatedRef.current && containerRef.current) {
      hasAnimatedRef.current = true;
      animateStagger('.kpi-card', { duration: 0.32 }, 0.04);
    }
  }, { scope: containerRef });

  return (
    <div ref={containerRef} className="grid grid-cols-4 border-b border-[var(--fp-border)] shrink-0 w-full bg-[var(--fp-bg-base)]">
      {/* Vào ca */}
      <TiltCard
        maxTilt={5}
        className="h-full"
      >
        <button 
          type="button"
          aria-pressed={currentFilter === 'CHECKED_IN'}
          title="Lọc nhân viên vào ca"
          className={`kpi-card text-left transition-all relative outline-none focus-visible:ring-1 focus-visible:ring-[var(--fp-accent)] cursor-pointer w-full h-full p-3.5 ${
            currentFilter === 'CHECKED_IN'
              ? 'bg-[var(--fp-bg-hover)] ring-2 ring-inset ring-[var(--fp-accent)] shadow-sm'
              : 'hover:bg-[var(--fp-bg-hover)]/40'
          }`} 
          onClick={() => onFilterChange(currentFilter === 'CHECKED_IN' ? 'ALL' : 'CHECKED_IN')}
        >
          <span className="kpi-label">Vào ca</span>
          {loading ? (
            <span className="h-6 w-10 my-0.5 rounded bg-slate-200 dark:bg-slate-700/60 animate-pulse inline-block" />
          ) : (
            <LucianRollingNumber
              value={countCheckedIn}
              label="Số nhân viên vào ca"
              className="kpi-number text-[var(--fp-text-primary)]"
            />
          )}
          {currentFilter === 'CHECKED_IN' && (
            <span className="absolute bottom-0 left-3 right-3 h-1 bg-[var(--fp-accent)] rounded-t-full" />
          )}
        </button>
      </TiltCard>

      {/* Trực tuyến */}
      <TiltCard
        maxTilt={5}
        className="h-full"
      >
        <button 
          type="button"
          aria-pressed={currentFilter === 'LIVE'}
          title="Lọc nhân viên trực tuyến"
          className={`kpi-card text-left transition-all relative outline-none focus-visible:ring-1 focus-visible:ring-emerald-500 cursor-pointer w-full h-full p-3.5 ${
            currentFilter === 'LIVE'
              ? 'bg-[var(--fp-live)]/15 ring-2 ring-inset ring-[var(--fp-live)] shadow-sm'
              : 'hover:bg-[var(--fp-live)]/5'
          }`} 
          onClick={() => onFilterChange(currentFilter === 'LIVE' ? 'ALL' : 'LIVE')}
        >
          <span className="kpi-label text-[var(--fp-live)] flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Trực tuyến
          </span>
          {loading ? (
            <span className="h-6 w-10 my-0.5 rounded bg-slate-200 dark:bg-slate-700/60 animate-pulse inline-block" />
          ) : (
            <LucianRollingNumber
              value={countLive}
              label="Số nhân viên GPS trực tuyến"
              className="kpi-number text-[var(--fp-live)]"
            />
          )}
          {currentFilter === 'LIVE' && (
            <span className="absolute bottom-0 left-3 right-3 h-1 bg-[var(--fp-live)] rounded-t-full" />
          )}
        </button>
      </TiltCard>

      {/* Trễ tín hiệu */}
      <TiltCard
        maxTilt={5}
        glowColor={countStale > 0 ? 'rgba(234, 179, 8, 0.22)' : undefined}
        className="h-full"
      >
        <button 
          type="button"
          aria-pressed={currentFilter === 'STALE'}
          title="Lọc nhân viên trễ tín hiệu"
          className={`kpi-card text-left transition-all relative outline-none focus-visible:ring-1 focus-visible:ring-amber-500 cursor-pointer w-full h-full p-3.5 ${
            currentFilter === 'STALE'
              ? 'bg-[var(--fp-stale)]/15 ring-2 ring-inset ring-[var(--fp-stale)] shadow-sm'
              : 'hover:bg-[var(--fp-stale)]/5'
          } ${countStale > 0 ? 'border-r border-amber-500/20' : ''}`} 
          onClick={() => onFilterChange(currentFilter === 'STALE' ? 'ALL' : 'STALE')}
        >
          <span className="kpi-label text-[var(--fp-stale)] flex items-center gap-1.5">
            {countStale > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />}
            Trễ tín hiệu
          </span>
          {loading ? (
            <span className="h-6 w-10 my-0.5 rounded bg-slate-200 dark:bg-slate-700/60 animate-pulse inline-block" />
          ) : (
            <LucianRollingNumber
              value={countStale}
              label="Số nhân viên trễ tín hiệu"
              className="kpi-number text-[var(--fp-stale)]"
            />
          )}
          {currentFilter === 'STALE' && (
            <span className="absolute bottom-0 left-3 right-3 h-1 bg-[var(--fp-stale)] rounded-t-full" />
          )}
        </button>
      </TiltCard>

      {/* Ngoại tuyến */}
      <TiltCard
        maxTilt={5}
        glowColor={countOffline > 0 ? 'rgba(239, 68, 68, 0.18)' : undefined}
        className="h-full"
      >
        <button 
          type="button"
          aria-pressed={currentFilter === 'OFFLINE'}
          title="Lọc nhân viên ngoại tuyến"
          className={`kpi-card text-left transition-all relative outline-none focus-visible:ring-1 focus-visible:ring-slate-500 cursor-pointer w-full h-full p-3.5 ${
            currentFilter === 'OFFLINE'
              ? 'bg-[var(--fp-offline)]/15 ring-2 ring-inset ring-[var(--fp-offline)] shadow-sm'
              : 'hover:bg-[var(--fp-offline)]/5'
          } ${countOffline > 0 ? 'border-l border-rose-500/20' : ''}`} 
          onClick={() => onFilterChange(currentFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
        >
          <span className="kpi-label text-[var(--fp-offline)] flex items-center gap-1.5">
            {countOffline > 0 && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
            Ngoại tuyến
          </span>
          {loading ? (
            <span className="h-6 w-10 my-0.5 rounded bg-slate-200 dark:bg-slate-700/60 animate-pulse inline-block" />
          ) : (
            <LucianRollingNumber
              value={countOffline}
              label="Số nhân viên ngoại tuyến"
              className="kpi-number text-[var(--fp-offline)]"
            />
          )}
          {currentFilter === 'OFFLINE' && (
            <span className="absolute bottom-0 left-3 right-3 h-1 bg-[var(--fp-offline)] rounded-t-full" />
          )}
        </button>
      </TiltCard>
    </div>
  );
});
