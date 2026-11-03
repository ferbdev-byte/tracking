'use client';

import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import '../calm/hr/calm-hr.css';

function formatDateVN(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return dateStr;
}

function formatDateFullVN(dateStr: string): string {
  if (!dateStr || !dateStr.includes('-')) return dateStr;
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

interface PeriodTrendsBarChartProps {
  dailyTrends: Array<{
    date: string;
    workHours: number;
    overtimeHours: number;
    lateCount: number;
  }>;
}

/** Màu token Calm (LR-109): navy cho giờ làm, warning-text cho OT; `fill` hex là fallback, CSS `.hr-trend-*` ghi đè bằng token. */
const WORK_FILL = '#1B2F5B';
const OT_FILL = '#8A4B00';

/** LR-110: Recharts BarChart 2 cột theo ngày, tooltip ngày DD/MM/YYYY + 3 dòng, rỗng "Chưa có dữ liệu theo ngày". */
export default function PeriodTrendsBarChart({ dailyTrends }: PeriodTrendsBarChartProps) {
  if (!dailyTrends || dailyTrends.length === 0) {
    return (
      <div className="hr-trend-empty">
        Chưa có dữ liệu theo ngày
      </div>
    );
  }

  return (
    <div className="hr-trend">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={dailyTrends}
          margin={{ top: 10, right: 10, left: -15, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--calm-line)"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: 'var(--calm-ink-subtle)' }}
            tickFormatter={formatDateVN}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: 'var(--calm-ink-subtle)' }}
            unit="h"
          />
          <Tooltip
            cursor={{ fill: 'var(--calm-surface-sunken)' }}
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const dayData = payload[0].payload;
                return (
                  <div className="hr-trend-tip">
                    <p className="hr-trend-tip-date" style={{ margin: 0 }}>
                      {formatDateFullVN(dayData.date)}
                    </p>
                    <div className="hr-trend-tip-row" style={{ color: 'var(--calm-navy)' }}>
                      <span>Giờ làm việc:</span>
                      <strong>{dayData.workHours}h</strong>
                    </div>
                    <div className="hr-trend-tip-row" style={{ color: 'var(--calm-warning-text)' }}>
                      <span>Tăng ca (OT):</span>
                      <strong>{dayData.overtimeHours}h</strong>
                    </div>
                    <div className="hr-trend-tip-row" style={{ color: 'var(--calm-danger-text)' }}>
                      <span>Số lượt trễ:</span>
                      <strong>{dayData.lateCount}</strong>
                    </div>
                  </div>
                );
              }
              return null;
            }}
          />
          <Bar
            dataKey="workHours"
            name="Giờ làm việc"
            fill={WORK_FILL}
            className="hr-trend-work"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
          />
          <Bar
            dataKey="overtimeHours"
            name="Tăng ca"
            fill={OT_FILL}
            className="hr-trend-ot"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
