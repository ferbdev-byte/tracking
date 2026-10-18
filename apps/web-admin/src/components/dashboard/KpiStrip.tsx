'use client';

import { memo, useRef } from 'react';
import { LucianRollingNumber } from '../ui/LucianRollingNumber';
import { useGSAP, animateStagger } from '@/lib/motion';
import TiltCard from '../ui/TiltCard';

export type KpiCategory = 'CHECKED_IN' | 'LIVE' | 'STALE' | 'OFFLINE';

export const KpiStrip = memo(function KpiStrip({
  countCheckedIn,
  countLive,
  countStale,
  countOffline,
  currentFilter,
  onFilterChange,
  hoveredKpi,
  onHoverKpi,
  loading = false,
}: {
  countCheckedIn: number;
  countLive: number;
  countStale: number;
  countOffline: number;
  currentFilter: string;
  onFilterChange: (filter: string) => void;
  hoveredKpi?: KpiCategory | null;
  onHoverKpi?: (category: KpiCategory | null) => void;
  loading?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasAnimatedRef = useRef<boolean>(false);

  useGSAP(
    () => {
      if (!hasAnimatedRef.current && containerRef.current) {
        hasAnimatedRef.current = true;
        animateStagger('.kpi-card-wrapper', { duration: 0.32 }, 0.04);
      }
    },
    { scope: containerRef }
  );

  return (
    <div
      ref={containerRef}
      className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 w-full select-none"
    >
      {/* 1. Vào ca */}
      <div className={`kpi-card-wrapper rounded-xl overflow-hidden border bg-[var(--fp-bg-panel)] shadow-sm transition-all ${
        hoveredKpi === 'CHECKED_IN' ? 'border-[var(--fp-accent)] shadow-md ring-1 ring-[var(--fp-accent)]/30' : 'border-[var(--fp-border)] hover:border-[var(--fp-border-strong)]'
      }`}>
        <TiltCard maxTilt={5} className="h-full rounded-xl">
          <button
            type="button"
            aria-pressed={currentFilter === 'CHECKED_IN'}
            title="Lọc nhân viên vào ca"
            className={`text-left transition-all relative outline-none focus-visible:ring-1 focus-visible:ring-[var(--fp-accent)] cursor-pointer w-full h-full p-3 flex flex-col justify-between ${
              currentFilter === 'CHECKED_IN'
                ? 'bg-[var(--fp-bg-hover)] ring-2 ring-inset ring-[var(--fp-accent)]'
                : 'hover:bg-[var(--fp-bg-hover)]/40'
            }`}
            onClick={() => onFilterChange(currentFilter === 'CHECKED_IN' ? 'ALL' : 'CHECKED_IN')}
            onMouseEnter={() => onHoverKpi?.('CHECKED_IN')}
            onMouseLeave={() => onHoverKpi?.(null)}
            onFocus={() => onHoverKpi?.('CHECKED_IN')}
            onBlur={() => onHoverKpi?.(null)}
          >
            <span className="kpi-label text-xs font-semibold text-[var(--fp-text-muted)] uppercase tracking-wider">
              Vào ca
            </span>
            <div className="mt-1 flex items-baseline justify-between">
              {loading ? (
                <span className="h-6 w-10 my-0.5 rounded bg-slate-700/50 animate-pulse inline-block" />
              ) : (
                <LucianRollingNumber
                  value={countCheckedIn}
                  label="Số nhân viên vào ca"
                  className="kpi-number text-xl font-black text-[var(--fp-text-primary)]"
                />
              )}
            </div>
            {currentFilter === 'CHECKED_IN' && (
              <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[var(--fp-accent)] rounded-full" />
            )}
          </button>
        </TiltCard>
      </div>

      {/* 2. Trực tuyến */}
      <div className={`kpi-card-wrapper rounded-xl overflow-hidden border bg-[var(--fp-bg-panel)] shadow-sm transition-all ${
        hoveredKpi === 'LIVE' ? 'border-emerald-500 shadow-md ring-1 ring-emerald-500/30' : 'border-[var(--fp-border)] hover:border-[var(--fp-border-strong)]'
      }`}>
        <TiltCard maxTilt={5} className="h-full rounded-xl">
          <button
            type="button"
            aria-pressed={currentFilter === 'LIVE'}
            title="Lọc nhân viên trực tuyến"
            className={`text-left transition-all relative outline-none focus-visible:ring-1 focus-visible:ring-emerald-500 cursor-pointer w-full h-full p-3 flex flex-col justify-between ${
              currentFilter === 'LIVE'
                ? 'bg-emerald-500/10 ring-2 ring-inset ring-emerald-500'
                : 'hover:bg-emerald-500/5'
            }`}
            onClick={() => onFilterChange(currentFilter === 'LIVE' ? 'ALL' : 'LIVE')}
            onMouseEnter={() => onHoverKpi?.('LIVE')}
            onMouseLeave={() => onHoverKpi?.(null)}
            onFocus={() => onHoverKpi?.('LIVE')}
            onBlur={() => onHoverKpi?.(null)}
          >
            <span className="kpi-label text-xs font-semibold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Trực tuyến
            </span>
            <div className="mt-1 flex items-baseline justify-between">
              {loading ? (
                <span className="h-6 w-10 my-0.5 rounded bg-slate-700/50 animate-pulse inline-block" />
              ) : (
                <LucianRollingNumber
                  value={countLive}
                  label="Số nhân viên GPS trực tuyến"
                  className="kpi-number text-xl font-black text-emerald-400"
                />
              )}
            </div>
            {currentFilter === 'LIVE' && (
              <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-emerald-500 rounded-full" />
            )}
          </button>
        </TiltCard>
      </div>

      {/* 3. Trễ tín hiệu */}
      <div
        className={`kpi-card-wrapper rounded-xl overflow-hidden border bg-[var(--fp-bg-panel)] shadow-sm transition-all ${
          hoveredKpi === 'STALE'
            ? 'border-amber-400 shadow-md ring-1 ring-amber-400/40'
            : countStale > 0
            ? 'border-amber-500/40 shadow-[inset_0_0_12px_rgba(245,158,11,0.12)]'
            : 'border-[var(--fp-border)] hover:border-[var(--fp-border-strong)]'
        }`}
      >
        <TiltCard
          maxTilt={5}
          glowColor={countStale > 0 ? 'rgba(234, 179, 8, 0.15)' : undefined}
          className="h-full rounded-xl"
        >
          <button
            type="button"
            aria-pressed={currentFilter === 'STALE'}
            title="Lọc nhân viên trễ tín hiệu"
            className={`text-left transition-all relative outline-none focus-visible:ring-1 focus-visible:ring-amber-500 cursor-pointer w-full h-full p-3 flex flex-col justify-between ${
              currentFilter === 'STALE'
                ? 'bg-amber-500/10 ring-2 ring-inset ring-amber-500'
                : 'hover:bg-amber-500/5'
            }`}
            onClick={() => onFilterChange(currentFilter === 'STALE' ? 'ALL' : 'STALE')}
            onMouseEnter={() => onHoverKpi?.('STALE')}
            onMouseLeave={() => onHoverKpi?.(null)}
            onFocus={() => onHoverKpi?.('STALE')}
            onBlur={() => onHoverKpi?.(null)}
          >
            <span className="kpi-label text-xs font-semibold text-amber-400 flex items-center gap-1.5 uppercase tracking-wider">
              {countStale > 0 && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />}
              Trễ tín hiệu
            </span>
            <div className="mt-1 flex items-baseline justify-between">
              {loading ? (
                <span className="h-6 w-10 my-0.5 rounded bg-slate-700/50 animate-pulse inline-block" />
              ) : (
                <LucianRollingNumber
                  value={countStale}
                  label="Số nhân viên trễ tín hiệu"
                  className="kpi-number text-xl font-black text-amber-400"
                />
              )}
            </div>
            {currentFilter === 'STALE' && (
              <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-amber-500 rounded-full" />
            )}
          </button>
        </TiltCard>
      </div>

      {/* 4. Ngoại tuyến */}
      <div
        className={`kpi-card-wrapper rounded-xl overflow-hidden border bg-[var(--fp-bg-panel)] shadow-sm transition-all ${
          hoveredKpi === 'OFFLINE'
            ? 'border-rose-400 shadow-md ring-1 ring-rose-400/40'
            : countOffline > 0
            ? 'border-rose-500/40 shadow-[inset_0_0_14px_rgba(244,63,94,0.14)]'
            : 'border-[var(--fp-border)] hover:border-[var(--fp-border-strong)]'
        }`}
      >
        <TiltCard
          maxTilt={5}
          glowColor={countOffline > 0 ? 'rgba(239, 68, 68, 0.15)' : undefined}
          className="h-full rounded-xl"
        >
          <button
            type="button"
            aria-pressed={currentFilter === 'OFFLINE'}
            title="Lọc nhân viên ngoại tuyến"
            className={`text-left transition-all relative outline-none focus-visible:ring-1 focus-visible:ring-rose-500 cursor-pointer w-full h-full p-3 flex flex-col justify-between ${
              currentFilter === 'OFFLINE'
                ? 'bg-rose-500/10 ring-2 ring-inset ring-rose-500'
                : 'hover:bg-rose-500/5'
            }`}
            onClick={() => onFilterChange(currentFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
            onMouseEnter={() => onHoverKpi?.('OFFLINE')}
            onMouseLeave={() => onHoverKpi?.(null)}
            onFocus={() => onHoverKpi?.('OFFLINE')}
            onBlur={() => onHoverKpi?.(null)}
          >
            <span className="kpi-label text-xs font-semibold text-rose-400 flex items-center gap-1.5 uppercase tracking-wider">
              {countOffline > 0 && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
              Ngoại tuyến
            </span>
            <div className="mt-1 flex items-baseline justify-between">
              {loading ? (
                <span className="h-6 w-10 my-0.5 rounded bg-slate-700/50 animate-pulse inline-block" />
              ) : (
                <LucianRollingNumber
                  value={countOffline}
                  label="Số nhân viên ngoại tuyến"
                  className="kpi-number text-xl font-black text-rose-400"
                />
              )}
            </div>
            {currentFilter === 'OFFLINE' && (
              <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-rose-500 rounded-full" />
            )}
          </button>
        </TiltCard>
      </div>
    </div>
  );
});
