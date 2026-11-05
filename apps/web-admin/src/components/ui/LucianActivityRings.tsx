'use client';

import React, { useState, useMemo } from 'react';
import {
  DEFAULT_ATTENDANCE_TARGET_PERCENT,
  DEFAULT_ON_TIME_TARGET_PERCENT,
  DEFAULT_LIVE_SIGNAL_TARGET_PERCENT,
  formatKpiTargetLabel,
} from '@/config/kpiTargets';
import './lucian-099.css';

interface RingData {
  name: string;
  color: string;
  actualRate: number; // 0 - 100
  targetRate: number; // 0 - 100
  radius: number;
  actualText: string;
  sourceDescription: string;
}

interface LucianActivityRingsProps {
  countCheckedIn: number;
  countLive: number;
  eligibleEmployeesCount: number;
  onTimeCheckinCount: number;
  excludedLeaveCount?: number;
  excludedInactiveCount?: number;
}

/**
 * Lucian UX/UI 099 - Activity Rings
 * 3 vòng chỉ số hiệu suất hoạt động trong ngày:
 * 1. Chuyên cần (Mẫu số loại trừ tài khoản ngừng hoạt động & nhân viên nghỉ phép được duyệt hôm nay)
 * 2. Đúng giờ (Nguồn: Tỷ lệ vào ca đúng giờ hôm nay từ check-in thực tế)
 * 3. Tín hiệu GPS (Tỷ lệ nhân viên đang trong ca duy trì kết nối trực tuyến)
 */
export const LucianActivityRings = React.memo(function LucianActivityRings({
  countCheckedIn,
  countLive,
  eligibleEmployeesCount,
  onTimeCheckinCount,
  excludedLeaveCount = 0,
  excludedInactiveCount = 0,
}: LucianActivityRingsProps) {
  const [hoveredRing, setHoveredRing] = useState<number | null>(null);

  // 1. Tỷ lệ chuyên cần (nhất quán: cả tử số và mẫu số đều đã loại trừ nhân viên nghỉ phép được duyệt & ngừng hoạt động)
  const safeCheckedIn = Math.min(countCheckedIn, eligibleEmployeesCount);
  const attendanceRate = useMemo(() => {
    if (eligibleEmployeesCount <= 0) return 0;
    return Math.min(100, Math.round((safeCheckedIn / eligibleEmployeesCount) * 100));
  }, [safeCheckedIn, eligibleEmployeesCount]);

  // 2. Tỷ lệ đúng giờ (từ check-in thực tế hôm nay)
  const onTimeRate = useMemo(() => {
    if (countCheckedIn <= 0) return 0;
    return Math.min(100, Math.round((onTimeCheckinCount / countCheckedIn) * 100));
  }, [onTimeCheckinCount, countCheckedIn]);

  // 3. Tỷ lệ GPS trực tuyến
  const liveRate = useMemo(() => {
    if (countCheckedIn <= 0) return 0;
    return Math.min(100, Math.round((countLive / countCheckedIn) * 100));
  }, [countLive, countCheckedIn]);

  const rings: RingData[] = useMemo(() => [
    {
      name: 'Chuyên cần',
      color: '#3b82f6', // Blue
      actualRate: attendanceRate,
      targetRate: DEFAULT_ATTENDANCE_TARGET_PERCENT,
      radius: 56,
      actualText: `${safeCheckedIn}/${eligibleEmployeesCount} (${attendanceRate}%)`,
      sourceDescription: 'Tỷ lệ nhân viên vào ca hôm nay trên tổng số đủ điều kiện làm việc',
    },
    {
      name: 'Đúng giờ',
      color: '#10b981', // Emerald
      actualRate: onTimeRate,
      targetRate: DEFAULT_ON_TIME_TARGET_PERCENT,
      radius: 42,
      actualText: `${onTimeCheckinCount}/${Math.max(1, countCheckedIn)} (${onTimeRate}%)`,
      sourceDescription: 'Nguồn: Tỷ lệ vào ca đúng giờ hôm nay từ check-in thực tế',
    },
    {
      name: 'Tín hiệu GPS',
      color: '#0F766E', // Teal (no violet: taste-skill)
      actualRate: liveRate,
      targetRate: DEFAULT_LIVE_SIGNAL_TARGET_PERCENT,
      radius: 28,
      actualText: `${countLive}/${Math.max(1, countCheckedIn)} (${liveRate}%)`,
      sourceDescription: 'Tỷ lệ duy trì kết nối GPS trực tuyến trong ca làm việc',
    },
  ], [
    attendanceRate,
    safeCheckedIn,
    countCheckedIn,
    eligibleEmployeesCount,
    onTimeRate,
    onTimeCheckinCount,
    liveRate,
    countLive,
  ]);

  const STROKE_WIDTH = 11;

  return (
    <div
      className={`u099 ${hoveredRing !== null ? 'has' : ''}`}
      role="region"
      aria-label="Vòng hoạt động KPI trong ngày"
    >
      <div className="u099-h">
        <b>Vòng hoạt động hôm nay</b>
        <span className="u099-dt">Theo dữ liệu thời gian thực</span>
      </div>

      <div className="u099-top">
        {/* SVG Rings */}
        <svg
          className="u099-rg"
          viewBox="0 0 140 140"
          aria-hidden="true"
        >
          {rings.map((ring, idx) => {
            const circumference = 2 * Math.PI * ring.radius;
            const progress = Math.min(1, ring.actualRate / 100);
            const dashLength = progress * circumference;
            const isHovered = hoveredRing === idx;

            return (
              <g
                key={ring.name}
                className={`u099-r ${isHovered ? 'on' : ''}`}
                style={{ '--c': ring.color } as React.CSSProperties}
              >
                {/* Track background */}
                <circle
                  className="t"
                  cx="70"
                  cy="70"
                  r={ring.radius}
                  stroke={ring.color}
                  strokeWidth={STROKE_WIDTH}
                />
                {/* Progress bar */}
                <circle
                  className="p"
                  cx="70"
                  cy="70"
                  r={ring.radius}
                  stroke={ring.color}
                  strokeWidth={STROKE_WIDTH}
                  strokeDasharray={`${dashLength.toFixed(2)} ${circumference.toFixed(2)}`}
                />
              </g>
            );
          })}
        </svg>

        {/* Legend / Metrics list */}
        <div className="u099-lg" role="group" aria-label="Chi tiết 3 vòng hoạt động">
          {rings.map((ring, idx) => {
            const isHovered = hoveredRing === idx;

            return (
              <button
                key={ring.name}
                type="button"
                className={`u099-it ${isHovered ? 'on' : ''}`}
                style={{ '--c': ring.color } as React.CSSProperties}
                onPointerEnter={() => setHoveredRing(idx)}
                onPointerLeave={() => setHoveredRing(null)}
                aria-label={`${ring.name}: ${ring.actualText}, ${formatKpiTargetLabel(ring.targetRate)}`}
              >
                <small>
                  <i aria-hidden="true" />
                  <span>{ring.name}</span>
                </small>
                <b>
                  <span>{ring.actualText}</span>
                  <span className="text-xs opacity-75">
                    {formatKpiTargetLabel(ring.targetRate)}
                  </span>
                </b>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ghi chú về mẫu số loại trừ */}
      <div className="u099-note">
        <p>
          * Mẫu số tổng nhân viên đã tự động loại trừ {excludedInactiveCount} tài khoản ngừng hoạt động
          {excludedLeaveCount > 0 ? ` và ${excludedLeaveCount} nhân viên nghỉ phép được duyệt hôm nay` : ''}.
        </p>
        <p className="mt-0.5 opacity-80">
          * Các chỉ số mục tiêu ({DEFAULT_ATTENDANCE_TARGET_PERCENT}% / {DEFAULT_ON_TIME_TARGET_PERCENT}% / {DEFAULT_LIVE_SIGNAL_TARGET_PERCENT}%) là giá trị mặc định, chưa phải mục tiêu chính thức.
        </p>
      </div>
    </div>
  );
});
