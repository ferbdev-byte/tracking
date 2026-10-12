'use client';

import React, { useMemo } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity, Clock } from 'lucide-react';

interface BentoChartProps {
  data?: any[];
  checkins?: any[];
  isLoading?: boolean;
}

export const BentoChart = React.memo(function BentoChart({ data, checkins, isLoading = false }: BentoChartProps) {
  // Aggregate real checkins by Vietnam hour (UTC+7)
  const chartData = useMemo(() => {
    // If pre-formatted data is passed and non-empty, use it
    if (data && data.length > 0) return data;

    // Use real checkins list
    const sourceList = Array.isArray(checkins) ? checkins : [];
    if (sourceList.length === 0) return [];

    // Bucket by Vietnam hour (0-23)
    const hourCounts: Record<number, number> = {};
    for (let h = 6; h <= 18; h++) {
      hourCounts[h] = 0;
    }

    let minHourWithData = 24;
    let maxHourWithData = 0;

    for (const chk of sourceList) {
      const t = chk.deviceTime || chk.time || chk.createdAt;
      if (!t) continue;
      const d = new Date(t);
      if (isNaN(d.getTime())) continue;

      // Vietnam hour = UTC+7
      const vnHr = (d.getUTCHours() + 7) % 24;
      hourCounts[vnHr] = (hourCounts[vnHr] || 0) + 1;
      if (vnHr < minHourWithData) minHourWithData = vnHr;
      if (vnHr > maxHourWithData) maxHourWithData = vnHr;
    }

    // Determine range: default from 06:00 to 18:00 or extended if data outside
    const startHour = Math.min(6, minHourWithData);
    const endHour = Math.max(18, maxHourWithData);

    const result = [];
    for (let h = startHour; h <= endHour; h++) {
      result.push({
        time: `${h.toString().padStart(2, '0')}:00`,
        checkins: hourCounts[h] || 0,
      });
    }

    return result;
  }, [data, checkins]);

  const totalCheckins = useMemo(() => {
    if (!checkins || checkins.length === 0) return 0;
    return checkins.length;
  }, [checkins]);

  return (
    <div
      className="h-full w-full flex flex-col bg-[var(--fp-bg-panel)] rounded-2xl border border-[var(--fp-border)] overflow-hidden shadow-[var(--fp-shadow-md)] animate-fp-fade-up"
      style={{ animationDelay: '0.2s' }}
    >
      <div className="p-3.5 border-b border-[var(--fp-border)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity size={16} className="text-[var(--fp-accent)]" />
          <h3 className="font-bold text-[var(--fp-text-primary)] text-sm">Lưu lượng Check-in</h3>
        </div>
        {isLoading ? (
          <span className="text-[10px] font-semibold text-[var(--fp-text-muted)] animate-pulse">
            Đang tải...
          </span>
        ) : totalCheckins > 0 ? (
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
            {totalCheckins} lượt hôm nay
          </span>
        ) : (
          <span className="text-[11px] text-[var(--fp-text-muted)]">Giờ Việt Nam (GMT+7)</span>
        )}
      </div>

      <div className="flex-1 p-3 flex flex-col justify-center min-h-[160px]">
        {isLoading ? (
          <div className="w-full h-full flex flex-col justify-end p-2 gap-2 animate-pulse">
            <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-700/50 mb-auto" />
            <div className="w-full h-24 rounded-lg bg-slate-200/40 dark:bg-slate-700/20 flex items-end p-2 gap-2">
              {[35, 60, 25, 80, 45, 65, 85, 40, 55, 70, 30].map((h, i) => (
                <div key={i} className="flex-1 rounded-t bg-slate-300/80 dark:bg-slate-600/40" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        ) : chartData.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-4">
            <div className="w-10 h-10 rounded-full bg-slate-500/10 text-[var(--fp-text-muted)] flex items-center justify-center mb-2">
              <Clock size={18} />
            </div>
            <p className="text-xs font-semibold text-[var(--fp-text-secondary)]">Chưa có lượt check-in hôm nay</p>
            <p className="text-[11px] text-[var(--fp-text-muted)] mt-1 max-w-[220px]">
              Biểu đồ sẽ tự động vẽ lưu lượng theo khung giờ thực khi có nhân viên gửi check-in.
            </p>
          </div>
        ) : (
          <div className="w-full h-full -ml-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCheckins" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="time"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: 'var(--fp-text-muted)' }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: 'var(--fp-text-muted)' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--fp-bg-elevated)',
                    borderColor: 'var(--fp-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  itemStyle={{ color: '#3b82f6' }}
                  labelStyle={{ color: 'var(--fp-text-primary)', fontWeight: 'bold' }}
                  formatter={(value: any) => [`${value} lượt`, 'Check-in']}
                  labelFormatter={(label) => `Khung giờ ${label}`}
                />
                <Area
                  type="monotone"
                  dataKey="checkins"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorCheckins)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
});

export default BentoChart;
