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

export default function PeriodTrendsBarChart({ dailyTrends }: PeriodTrendsBarChartProps) {
  if (!dailyTrends || dailyTrends.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-[var(--fp-text-muted)]">
        Chưa có dữ liệu theo ngày
      </div>
    );
  }

  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={dailyTrends}
          margin={{ top: 10, right: 10, left: -15, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--fp-border)"
            opacity={0.3}
            vertical={false}
          />
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: 'var(--fp-text-muted)' }}
            tickFormatter={formatDateVN}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: 'var(--fp-text-muted)' }}
            unit="h"
          />
          <Tooltip
            content={({ active, payload }) => {
              if (active && payload && payload.length) {
                const dayData = payload[0].payload;
                return (
                  <div
                    className="p-3 rounded-lg border text-xs space-y-1.5 shadow-xl"
                    style={{
                      background: 'var(--fp-bg-elevated, #0f172a)',
                      borderColor: 'var(--fp-border)',
                      color: 'white',
                    }}
                  >
                    <p className="font-semibold text-sm border-b border-[var(--fp-border)] pb-1 mb-1">
                      {formatDateFullVN(dayData.date)}
                    </p>
                    <div className="flex justify-between items-center gap-4 text-blue-400">
                      <span>Giờ làm việc:</span>
                      <span className="font-bold">{dayData.workHours}h</span>
                    </div>
                    <div className="flex justify-between items-center gap-4 text-amber-400">
                      <span>Tăng ca (OT):</span>
                      <span className="font-bold">{dayData.overtimeHours}h</span>
                    </div>
                    <div className="flex justify-between items-center gap-4 text-rose-400">
                      <span>Số lượt trễ:</span>
                      <span className="font-bold">{dayData.lateCount}</span>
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
            fill="#3b82f6"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
          />
          <Bar
            dataKey="overtimeHours"
            name="Tăng ca"
            fill="#f59e0b"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
