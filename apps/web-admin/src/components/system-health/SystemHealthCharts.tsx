'use client';

import React from 'react';
import { barWidth, type CacheChartDatum, type RouteChartDatum } from '../calm/sys/systemHealthLogic';
import '../calm/sys/calm-sys.css';

interface SystemHealthChartsProps {
  loading: boolean;
  totalRequests: number;
  routeChartData: RouteChartDatum[];
  cacheChartData: CacheChartDatum[];
}

/**
 * Biểu đồ /system-health (SY-112, SY-113) theo Calm Enterprise: thanh ngang `div`, không thư viện
 * (coverage-05 quyết định 7). Dữ liệu, nhãn (18 ký tự cuối), "Tổng requests", thông điệp rỗng giữ nguyên;
 * số đo hiện ngay cạnh thanh nên không mất tooltip của Recharts.
 */
export default function SystemHealthCharts({ loading, totalRequests, routeChartData, cacheChartData }: SystemHealthChartsProps) {
  const maxLatency = Math.max(0, ...routeChartData.map((r) => Math.max(r.p50, r.p95)));

  return (
    <section className="sys-charts" aria-label="Biểu đồ">
      {/* Chart 1: Latency p50 / p95 for Top Routes */}
      <div className="sys-card sys-card--pad sys-stack" style={{ gap: 10 }}>
        <div className="sys-row">
          <h2 className="sys-card-title">Độ trễ API Routes (p50 / p95 ms)</h2>
          <span className="sys-leg"><i style={{ background: 'var(--calm-navy)' }} aria-hidden="true" />p50 (Trung vị)</span>
          <span className="sys-leg"><i style={{ background: 'var(--calm-border-control)' }} aria-hidden="true" />p95 (95th%)</span>
        </div>
        <div className="sys-caption">
          So sánh thời gian phản hồi trung vị và phân vị thứ 95 của các route phổ biến · Tổng requests: <span className="sys-mono" style={{ fontSize: 12 }}>{totalRequests || 0}</span>
        </div>
        {loading ? (
          <div className="sys-sk-stack" aria-hidden="true">
            <div className="sys-sk" style={{ width: '90%' }} /><div className="sys-sk" style={{ width: '70%' }} /><div className="sys-sk" style={{ width: '80%' }} /><div className="sys-sk" style={{ width: '60%' }} />
          </div>
        ) : routeChartData.length === 0 ? (
          <div className="sys-cell-empty">Chưa có dữ liệu gọi API để vẽ biểu đồ</div>
        ) : (
          <div className="sys-stack" role="list" aria-label="Độ trễ theo route">
            {routeChartData.map((r) => (
              <div key={r.fullName} className="sys-brow" role="listitem">
                <span className="sys-code sys-truncate" title={`${r.fullName} · ${r.requests} request`} style={{ background: 'transparent', padding: 0 }}>{r.name}</span>
                <div className="sys-stack" style={{ gap: 3 }}>
                  <div className="sys-bar" aria-hidden="true"><span style={{ width: barWidth(r.p50, maxLatency), background: 'var(--calm-navy)' }} /></div>
                  <div className="sys-bar" aria-hidden="true"><span style={{ width: barWidth(r.p95, maxLatency), background: 'var(--calm-border-control)' }} /></div>
                </div>
                <span className="sys-mono sys-nowrap" style={{ fontSize: 12, textAlign: 'right' }} aria-label={`p50 ${r.p50} ms, p95 ${r.p95} ms`}>{r.p50} / {r.p95}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Chart 2: In-Memory Caches Hits vs Misses */}
      <div className="sys-card sys-card--pad sys-stack" style={{ gap: 10 }}>
        <div className="sys-row">
          <h2 className="sys-card-title">Hiệu suất Bộ nhớ đệm (Cache)</h2>
          <span className="sys-leg"><i style={{ background: 'var(--calm-success-text)' }} aria-hidden="true" />Trúng (Hits)</span>
          <span className="sys-leg"><i style={{ background: 'var(--calm-danger-text)' }} aria-hidden="true" />Trượt (Misses)</span>
        </div>
        <div className="sys-caption">Số lần trúng (Hits) và trượt (Misses) trong RAM</div>
        {loading ? (
          <div className="sys-sk-stack" aria-hidden="true">
            <div className="sys-sk" style={{ width: '90%' }} /><div className="sys-sk" style={{ width: '70%' }} /><div className="sys-sk" style={{ width: '80%' }} />
          </div>
        ) : cacheChartData.length === 0 ? (
          <div className="sys-cell-empty">Chưa có dữ liệu cache</div>
        ) : (
          <div className="sys-stack" role="list" aria-label="Hiệu suất cache">
            {cacheChartData.map((c) => {
              const total = c.hits + c.misses;
              return (
                <div key={c.name} className="sys-brow" role="listitem">
                  <span title={`Tỷ lệ trúng ${c.ratio}`}>{c.name}</span>
                  <div className="sys-bar sys-bar--stack" aria-hidden="true">
                    <span style={{ width: total ? `${(c.hits / total) * 100}%` : '0%', background: 'var(--calm-success-text)' }} />
                    <span style={{ width: total ? `${(c.misses / total) * 100}%` : '0%', background: 'var(--calm-danger-text)' }} />
                  </div>
                  <span className="sys-mono sys-nowrap" style={{ fontSize: 12, textAlign: 'right' }} aria-label={`${c.hits} trúng, ${c.misses} trượt`}>{c.hits} / {c.misses}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
