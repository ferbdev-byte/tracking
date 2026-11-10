'use client';

import { memo, useRef } from 'react';
import { LucianRollingNumber } from '../ui/LucianRollingNumber';
import { useGSAP, animateStagger } from '@/lib/motion';
import TiltCard from '../ui/TiltCard';
import '../calm/dashboard/calm-dashboard.css';

export type KpiCategory = 'CHECKED_IN' | 'LIVE' | 'STALE' | 'OFFLINE';

interface TileDef {
  key: KpiCategory;
  name: string;
  title: string;
  label: string;
  dot?: string;
  /** Viền nhấn khi số > 0 (Trễ tín hiệu: hổ phách, Ngoại tuyến: đỏ). */
  alertClass?: 'is-warn' | 'is-danger';
}

const TILES: ReadonlyArray<TileDef> = [
  { key: 'CHECKED_IN', name: 'Vào ca', title: 'Lọc nhân viên vào ca', label: 'Số nhân viên vào ca' },
  { key: 'LIVE', name: 'Trực tuyến', title: 'Lọc nhân viên trực tuyến', label: 'Số nhân viên GPS trực tuyến', dot: 'var(--calm-success-text)' },
  { key: 'STALE', name: 'Trễ tín hiệu', title: 'Lọc nhân viên trễ tín hiệu', label: 'Số nhân viên trễ tín hiệu', dot: 'var(--calm-warning-text)', alertClass: 'is-warn' },
  { key: 'OFFLINE', name: 'Ngoại tuyến', title: 'Lọc nhân viên ngoại tuyến', label: 'Số nhân viên ngoại tuyến', dot: 'var(--calm-danger-text)', alertClass: 'is-danger' },
];

/** Tên thẻ số theo mã bộ lọc (chip gợi ý bỏ lọc dùng lại, để không hiện mã CHECKED_IN / STALE). */
export function kpiTileName(key: string): string | undefined {
  return TILES.find((tile) => tile.key === key)?.name;
}

/**
 * DB-KPI · 4 thẻ lọc giảm nhấn (Calm): cùng aria-pressed / title / nhãn số / hover → banner 3D như hôm nay.
 */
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
  const containerRef = useRef<HTMLElement>(null);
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

  const counts: Record<KpiCategory, number> = {
    CHECKED_IN: countCheckedIn,
    LIVE: countLive,
    STALE: countStale,
    OFFLINE: countOffline,
  };

  return (
    <section
      ref={containerRef}
      className="calm-db-kpis calm-grid-4 select-none"
      aria-label="Chỉ số theo dõi"
      aria-busy={loading ? true : undefined}
    >
      {TILES.map((tile) => {
        const count = counts[tile.key];
        const pressed = currentFilter === tile.key;
        const wrapClass = [
          'kpi-card-wrapper calm-tile-wrap',
          hoveredKpi === tile.key ? 'is-hover' : tile.alertClass && count > 0 ? tile.alertClass : '',
        ].filter(Boolean).join(' ');
        return (
          <div key={tile.key} className={wrapClass}>
            <TiltCard maxTilt={3} className="h-full">
              <button
                type="button"
                aria-pressed={pressed}
                title={tile.title}
                className="calm-tile"
                onClick={() => onFilterChange(pressed ? 'ALL' : tile.key)}
                onMouseEnter={() => onHoverKpi?.(tile.key)}
                onMouseLeave={() => onHoverKpi?.(null)}
                onFocus={() => onHoverKpi?.(tile.key)}
                onBlur={() => onHoverKpi?.(null)}
              >
                <span className="calm-tile-name calm-small">
                  {tile.dot && (
                    <span
                      className="calm-tile-dot"
                      style={{ background: tile.dot, visibility: tile.alertClass && count === 0 ? 'hidden' : undefined }}
                      aria-hidden="true"
                    />
                  )}
                  {tile.name}
                </span>
                {loading ? (
                  <span className="calm-tile-sk" aria-hidden="true" />
                ) : (
                  <LucianRollingNumber value={count} label={tile.label} className="calm-tile-num" />
                )}
              </button>
            </TiltCard>
          </div>
        );
      })}
    </section>
  );
});
