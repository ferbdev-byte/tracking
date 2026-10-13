'use client';

import React, { useMemo } from 'react';
import {
  DEFAULT_ON_TIME_TARGET_PERCENT,
  formatKpiTargetLabel,
} from '@/config/kpiTargets';
import './lucian-163.css';

interface LucianBulletGaugeProps {
  /**
   * Tỷ lệ đúng giờ trung bình trong kỳ (%) lấy từ API reports summary overview.onTimeRate
   */
  actualRate: number;
  periodLabel?: string;
  targetRate?: number;
}

/**
 * Lucian UX/UI 163 - Bullet Chart Gauge Target
 * Đo lường tỷ lệ đúng giờ trung bình trong kỳ thực tế so với mục tiêu KPI chuẩn.
 */
export const LucianBulletGauge = React.memo(function LucianBulletGauge({
  actualRate,
  periodLabel = 'trong kỳ',
  targetRate = DEFAULT_ON_TIME_TARGET_PERCENT,
}: LucianBulletGaugeProps) {
  // Chuẩn hóa tỷ lệ hiển thị
  const safeActual = Math.max(0, Math.min(100, actualRate));
  const safeTarget = Math.max(0, Math.min(100, targetRate));

  const diff = safeActual - safeTarget;
  const isTargetAchieved = diff >= 0;
  const attainmentPercent = safeTarget > 0 ? ((safeActual / safeTarget) * 100).toFixed(1) : '100.0';

  const diffText = useMemo(() => {
    const sign = diff >= 0 ? '+' : '';
    return `${sign}${diff.toFixed(1)}% vs mục tiêu`;
  }, [diff]);

  return (
    <div
      className="u163"
      role="region"
      aria-label={`Thước đo tỷ lệ đúng giờ ${periodLabel}: Thực tế ${safeActual.toFixed(1)}%, ${formatKpiTargetLabel(safeTarget)}`}
    >
      <div className="actual-label">
        <span>Tỷ lệ đúng giờ ({periodLabel})</span>
        <b>{safeActual.toFixed(1)}%</b>
      </div>

      {/* Bullet bar */}
      <div className="bullet" aria-hidden="true">
        {/* Actual bar */}
        <div
          className="actual"
          style={{ width: `${safeActual}%` }}
        />
        {/* Target line */}
        <div
          className="target"
          style={{ left: `${safeTarget}%` }}
          data-value={safeTarget}
        />
      </div>

      {/* Ticks */}
      <div className="ticks" aria-hidden="true">
        <small>0%</small>
        <small>50%</small>
        <small>75%</small>
        <small>100%</small>
      </div>

      {/* Status info */}
      <div className="status" aria-live="polite">
        <span className={`status-tag ${isTargetAchieved ? 'up' : 'down'}`}>
          {diffText} · Đạt {attainmentPercent}%
        </span>
        <span className="font-semibold text-xs">
          {formatKpiTargetLabel(safeTarget)}
        </span>
      </div>

      {/* Chú thích mục tiêu mặc định */}
      <div className="u163-note">
        * {formatKpiTargetLabel(safeTarget)} là giá trị mặc định, chưa phải mục tiêu chính thức.
      </div>
    </div>
  );
});
