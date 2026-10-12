'use client';

import React from 'react';
import { HardDrive } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';

interface SystemHealthChartsProps {
  loading: boolean;
  totalRequests: number;
  routeChartData: Array<{
    name: string;
    fullName: string;
    p50: number;
    p95: number;
    requests: number;
  }>;
  cacheChartData: Array<{
    name: string;
    hits: number;
    misses: number;
    ratio: string;
  }>;
}

export default function SystemHealthCharts({
  loading,
  totalRequests,
  routeChartData,
  cacheChartData,
}: SystemHealthChartsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Chart 1: Latency p50 / p95 for Top Routes */}
      <div className="p-4 sm:p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm flex flex-col lg:col-span-2">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-sm text-[var(--fp-text-primary)]">
              Độ trễ API Routes (p50 / p95 ms)
            </h3>
            <p className="text-xs text-[var(--fp-text-muted)]">
              So sánh thời gian phản hồi trung vị và phân vị thứ 95 của các route phổ biến
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--fp-text-muted)]">
            Tổng requests: {totalRequests || 0}
          </span>
        </div>

        <div className="h-64 w-full">
          {loading ? (
            <div className="h-full bg-[var(--fp-border)]/30 rounded-xl animate-pulse" />
          ) : routeChartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[var(--fp-text-muted)]">
              Chưa có dữ liệu gọi API để vẽ biểu đồ
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={routeChartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <XAxis
                  dataKey="name"
                  stroke="#888888"
                  fontSize={11}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                />
                <YAxis stroke="#888888" fontSize={11} tickLine={false} unit="ms" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--fp-bg-panel)',
                    borderColor: 'var(--fp-border)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="p50" name="p50 (Trung vị)" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="p95" name="p95 (95th%)" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Chart 2: In-Memory Caches Hits vs Misses */}
      <div className="p-4 sm:p-5 rounded-2xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-sm flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-sm text-[var(--fp-text-primary)]">
              Hiệu suất Bộ nhớ đệm (Cache)
            </h3>
            <p className="text-xs text-[var(--fp-text-muted)]">
              Số lần trúng (Hits) và trượt (Misses) trong RAM
            </p>
          </div>
          <HardDrive size={18} className="text-[var(--fp-text-muted)]" />
        </div>

        <div className="h-64 w-full">
          {loading ? (
            <div className="h-full bg-[var(--fp-border)]/30 rounded-xl animate-pulse" />
          ) : cacheChartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[var(--fp-text-muted)]">
              Chưa có dữ liệu cache
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cacheChartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <XAxis dataKey="name" stroke="#888888" fontSize={11} tickLine={false} />
                <YAxis stroke="#888888" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--fp-bg-panel)',
                    borderColor: 'var(--fp-border)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="hits" name="Trúng (Hits)" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="misses" name="Trượt (Misses)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
