'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { operationalFetch } from '@/lib/operationalCache';
import { LucianBloomSkeleton } from './LucianBloomSkeleton';
import LucianEmptySearchState from './LucianEmptySearchState';
import './lucian-095.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface BarChartItem {
  key: string;
  label: string;
  fullName: string;
  value: number;
}

interface PeriodDataset {
  periodKey: 'today' | 'week' | 'month';
  title: string;
  compareLabel: string;
  items: BarChartItem[];
}

interface LucianBarChartProps {
  checkins?: Array<{
    deviceTime?: string;
    time?: string;
    createdAt?: string;
  }>;
  isLoading?: boolean;
}

/**
 * Format số lượng checkin / giờ công
 */
function formatValueDisplay(val: number, isHours = false): string {
  if (isHours) return `${val.toFixed(1)}h`;
  return `${val} lượt`;
}

/**
 * Lấy ngày theo giờ Việt Nam (UTC+7) định dạng YYYY-MM-DD
 */
function getTodayVN(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  return formatter.format(new Date());
}

/**
 * Lucian UX/UI 095 - Morphing Bar Chart
 * Hỗ trợ chuyển đổi mượt mà giữa các kỳ Hôm nay (theo giờ GMT+7),
 * Tuần (7 ngày) và Tháng (từng ngày trong tháng).
 */
export const LucianBarChart = React.memo(function LucianBarChart({
  checkins = [],
  isLoading = false,
}: LucianBarChartProps) {
  const [activePeriod, setActivePeriod] = useState<'today' | 'week' | 'month'>('today');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  // Dữ liệu từ API reports summary cho tuần và tháng
  const [reportsData, setReportsData] = useState<{
    weekTrends: Array<{ date: string; workHours: number; lateCount: number }>;
    monthTrends: Array<{ date: string; workHours: number; lateCount: number }>;
  } | null>(null);
  const [isReportsLoading, setIsReportsLoading] = useState(false);

  // 1. Dữ liệu Hôm nay (Check-in gom theo giờ Asia/Ho_Chi_Minh)
  const todayDataset = useMemo<PeriodDataset>(() => {
    const hourCounts: Record<number, number> = {};
    for (let h = 6; h <= 18; h++) {
      hourCounts[h] = 0;
    }

    let minH = 24;
    let maxH = 0;

    for (const chk of checkins) {
      const t = chk.deviceTime || chk.time || chk.createdAt;
      if (!t) continue;
      const d = new Date(t);
      if (isNaN(d.getTime())) continue;

      // Giờ Việt Nam chuẩn xác (UTC+7)
      const vnHr = (d.getUTCHours() + 7) % 24;
      hourCounts[vnHr] = (hourCounts[vnHr] || 0) + 1;
      if (vnHr < minH) minH = vnHr;
      if (vnHr > maxH) maxH = vnHr;
    }

    const startHour = Math.min(6, minH);
    const endHour = Math.max(18, maxH);

    const items: BarChartItem[] = [];
    for (let h = startHour; h <= endHour; h++) {
      const hStr = h.toString().padStart(2, '0');
      items.push({
        key: `hour_${h}`,
        label: `${hStr}h`,
        fullName: `Khung giờ ${hStr}:00`,
        value: hourCounts[h] || 0,
      });
    }

    return {
      periodKey: 'today',
      title: 'Hôm nay (theo giờ GMT+7)',
      compareLabel: 'so với giờ trước',
      items,
    };
  }, [checkins]);

  // Fetch dữ liệu báo cáo cho tuần và tháng khi người dùng chuyển tab
  const fetchReportsSummary = useCallback(async () => {
    if (reportsData || isReportsLoading) return;
    setIsReportsLoading(true);

    try {
      const todayStr = getTodayVN();
      const now = new Date(todayStr + 'T00:00:00+07:00');

      // Tính ngày đầu tuần (Thứ 2)
      const day = now.getDay();
      const diffToMonday = day === 0 ? 6 : day - 1;
      const monday = new Date(now.getTime() - diffToMonday * 86400000);
      const weekFromStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(monday);

      // Tính ngày đầu tháng (01)
      const parts = todayStr.split('-');
      const monthFromStr = `${parts[0]}-${parts[1]}-01`;

      const [weekRes, monthRes] = await Promise.all([
        operationalFetch(`${API_URL}/api/v1/admin/reports/summary?from=${weekFromStr}&to=${todayStr}&groupBy=user`, undefined, 30000).catch(() => null),
        operationalFetch(`${API_URL}/api/v1/admin/reports/summary?from=${monthFromStr}&to=${todayStr}&groupBy=user`, undefined, 30000).catch(() => null),
      ]);

      let wTrends: Array<{ date: string; workHours: number; lateCount: number }> = [];
      let mTrends: Array<{ date: string; workHours: number; lateCount: number }> = [];

      if (weekRes && weekRes.ok) {
        const json = await weekRes.json();
        const data = json.data || json;
        if (Array.isArray(data.dailyTrends)) wTrends = data.dailyTrends;
      }

      if (monthRes && monthRes.ok) {
        const json = await monthRes.json();
        const data = json.data || json;
        if (Array.isArray(data.dailyTrends)) mTrends = data.dailyTrends;
      }

      setReportsData({ weekTrends: wTrends, monthTrends: mTrends });
    } catch (err) {
      console.warn('[LucianBarChart] Lỗi tải dữ liệu reports:', err);
    } finally {
      setIsReportsLoading(false);
    }
  }, [reportsData, isReportsLoading]);

  useEffect(() => {
    if (activePeriod === 'week' || activePeriod === 'month') {
      void fetchReportsSummary();
    }
  }, [activePeriod, fetchReportsSummary]);

  // 2. Dữ liệu Tuần (7 ngày gần nhất)
  const weekDataset = useMemo<PeriodDataset>(() => {
    const raw = reportsData?.weekTrends || [];
    const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

    const items: BarChartItem[] = raw.map((d) => {
      const dateObj = new Date(d.date + 'T00:00:00+07:00');
      const dayOfWeek = isNaN(dateObj.getTime()) ? '' : DAY_LABELS[dateObj.getDay()];
      const dayDate = d.date.slice(8);
      return {
        key: `week_${d.date}`,
        label: dayOfWeek || dayDate,
        fullName: `Ngày ${d.date} (${dayOfWeek})`,
        value: d.workHours || 0,
      };
    });

    return {
      periodKey: 'week',
      title: 'Tuần này (tổng giờ làm việc)',
      compareLabel: 'so với ngày trước',
      items,
    };
  }, [reportsData]);

  // 3. Dữ liệu Tháng (từng ngày trong tháng)
  const monthDataset = useMemo<PeriodDataset>(() => {
    const raw = reportsData?.monthTrends || [];
    const items: BarChartItem[] = raw.map((d) => {
      const dayStr = d.date.slice(8);
      return {
        key: `month_${d.date}`,
        label: dayStr,
        fullName: `Ngày ${d.date}`,
        value: d.workHours || 0,
      };
    });

    return {
      periodKey: 'month',
      title: 'Tháng này (từng ngày trong tháng)',
      compareLabel: 'so với ngày trước',
      items,
    };
  }, [reportsData]);

  // Dataset hiện tại theo period đang chọn
  const currentDataset = useMemo(() => {
    if (activePeriod === 'week') return weekDataset;
    if (activePeriod === 'month') return monthDataset;
    return todayDataset;
  }, [activePeriod, weekDataset, monthDataset, todayDataset]);

  const items = currentDataset.items;
  const isCurrentlyLoading = isLoading || (activePeriod !== 'today' && isReportsLoading);

  // Tính Max, Average và Total
  const { maxVal, avgVal, totalVal } = useMemo(() => {
    if (items.length === 0) return { maxVal: 1, avgVal: 0, totalVal: 0 };
    const values = items.map((i) => i.value);
    const sum = values.reduce((a, b) => a + b, 0);
    const mx = Math.max(...values, 1);
    const avg = sum / items.length;
    return { maxVal: mx, avgVal: avg, totalVal: sum };
  }, [items]);

  // Vị trí active
  const activeIndex = hoveredIndex ?? pinnedIndex;
  const activeItem = activeIndex !== null && items[activeIndex] ? items[activeIndex] : null;

  // Tính chênh lệch so với kỳ/cột trước
  const diffInfo = useMemo(() => {
    if (activeIndex === null || activeIndex === 0) return null;
    const prev = items[activeIndex - 1];
    const curr = items[activeIndex];
    if (!prev || !curr) return null;
    const diff = curr.value - prev.value;
    const isUp = diff >= 0;
    return {
      text: `${isUp ? '+' : ''}${activePeriod === 'today' ? diff : diff.toFixed(1)} ${currentDataset.compareLabel}`,
      isUp,
    };
  }, [activeIndex, items, activePeriod, currentDataset]);

  const chartRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  // Cập nhật vị trí Tooltip
  const [tipStyle, setTipStyle] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const updateTipPosition = useCallback((idx: number) => {
    if (!chartRef.current) return;
    const barsContainer = chartRef.current.querySelector('.u095-bars');
    if (!barsContainer) return;
    const barEl = barsContainer.children[idx] as HTMLElement | undefined;
    if (!barEl) return;

    const barRect = barEl.getBoundingClientRect();
    const chartRect = chartRef.current.getBoundingClientRect();
    const cx = barRect.left - chartRect.left + barRect.width / 2;
    const itemHeight = barEl.querySelector('i')?.clientHeight || 0;
    const cy = chartRef.current.clientHeight - 24 - itemHeight - 32;

    setTipStyle({
      x: Math.max(8, Math.min(chartRef.current.clientWidth - 110, cx - 45)),
      y: Math.max(-6, cy),
    });
  }, []);

  const handleBarHover = (idx: number) => {
    setHoveredIndex(idx);
    updateTipPosition(idx);
  };

  const handleBarLeave = () => {
    setHoveredIndex(null);
  };

  const handleBarClick = (idx: number) => {
    setPinnedIndex((prev) => (prev === idx ? null : idx));
    updateTipPosition(idx);
  };

  // Keyboard navigation cho accessible chart bars
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight' && idx < items.length - 1) {
      e.preventDefault();
      setPinnedIndex(idx + 1);
      updateTipPosition(idx + 1);
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      setPinnedIndex(idx - 1);
      updateTipPosition(idx - 1);
    }
  };

  const isHours = activePeriod !== 'today';

  if (isCurrentlyLoading) {
    return (
      <div className="u095 min-h-[220px]">
        <div className="flex items-center justify-between mb-4">
          <LucianBloomSkeleton className="w-2/5 h-5" rounded="md" />
          <LucianBloomSkeleton className="w-24 h-7" rounded="md" />
        </div>
        <div className="flex-1 flex items-end gap-2 pt-8 pb-4">
          {[40, 65, 30, 85, 50, 70, 95, 45, 60, 75, 35, 55].map((h, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1">
              <LucianBloomSkeleton className="w-full" style={{ height: `${h}%` }} rounded="sm" />
              <LucianBloomSkeleton className="w-4/5 h-2.5" rounded="sm" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const isEmpty = items.length === 0 || totalVal === 0;

  return (
    <div
      className={`u095 ${activeIndex !== null ? 'has' : ''}`}
      role="region"
      aria-label={`Biểu đồ lưu lượng: ${currentDataset.title}`}
    >
      {/* Header */}
      <div className="u095-h">
        <div>
          <div className="u095-top">
            <span className="u095-lab">
              {activeItem ? activeItem.fullName : currentDataset.title}
            </span>
            {diffInfo && (
              <span className={`u095-dl ${!diffInfo.isUp ? 'dn' : ''}`}>
                {diffInfo.text}
              </span>
            )}
          </div>
          <div className="u095-v">
            {activeItem
              ? formatValueDisplay(activeItem.value, isHours)
              : formatValueDisplay(totalVal, isHours)}
          </div>
        </div>

        {/* Segmented Period Tabs */}
        <div className="u095-seg" role="group" aria-label="Chọn kỳ báo cáo">
          <button
            type="button"
            aria-pressed={activePeriod === 'today'}
            onClick={() => {
              setActivePeriod('today');
              setPinnedIndex(null);
            }}
          >
            Hôm nay
          </button>
          <button
            type="button"
            aria-pressed={activePeriod === 'week'}
            onClick={() => {
              setActivePeriod('week');
              setPinnedIndex(null);
            }}
          >
            Tuần
          </button>
          <button
            type="button"
            aria-pressed={activePeriod === 'month'}
            onClick={() => {
              setActivePeriod('month');
              setPinnedIndex(null);
            }}
          >
            Tháng
          </button>
        </div>
      </div>

      {/* Chart Stage or Empty State */}
      {isEmpty ? (
        <div className="py-6">
          <LucianEmptySearchState
            title="Chưa có dữ liệu trong kỳ"
            description={
              activePeriod === 'today'
                ? 'Chưa ghi nhận lượt check-in thực tế nào hôm nay. Biểu đồ sẽ tự động hiển thị khi nhân viên gửi chấm công.'
                : 'Chưa có bản ghi tổng hợp công trong khoảng thời gian này.'
            }
          />
        </div>
      ) : (
        <div className="u095-ch" ref={chartRef}>
          {/* Grid lines */}
          <div className="u095-grid" aria-hidden="true">
            {[0, 1, 2, 3].map((k) => (
              <div
                key={k}
                className="u095-gl"
                style={{ bottom: `${(k / 3) * 100}%` }}
              >
                <span>{Math.round((maxVal * k) / 3)}</span>
              </div>
            ))}
          </div>

          {/* Average Line */}
          {avgVal > 0 && (
            <div
              className="u095-avg"
              style={{ '--a': avgVal / maxVal } as React.CSSProperties}
              aria-hidden="true"
            >
              <span>TB: {isHours ? avgVal.toFixed(1) : Math.round(avgVal)}</span>
            </div>
          )}

          {/* Morphing Bars */}
          <div className="u095-bars" role="group" aria-label="Danh sách cột dữ liệu">
            {items.map((item, idx) => {
              const heightRatio = maxVal > 0 ? (item.value / maxVal).toFixed(3) : '0';
              const isSelected = activeIndex === idx;

              return (
                <button
                  key={item.key}
                  type="button"
                  className={`u095-b ${isSelected ? 'on' : ''} ${pinnedIndex === idx ? 'pin' : ''}`}
                  style={
                    {
                      '--h': heightRatio,
                      '--pad': items.length > 15 ? '1.5px' : '3.5px',
                    } as React.CSSProperties
                  }
                  aria-label={`${item.fullName}: ${formatValueDisplay(item.value, isHours)}`}
                  onPointerEnter={() => handleBarHover(idx)}
                  onPointerLeave={handleBarLeave}
                  onClick={() => handleBarClick(idx)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                >
                  <i />
                  <em>{item.label}</em>
                </button>
              );
            })}
          </div>

          {/* Tooltip */}
          {activeItem && (
            <div
              ref={tipRef}
              className="u095-tip"
              style={
                {
                  '--tx': `${tipStyle.x}px`,
                  '--ty': `${tipStyle.y}px`,
                } as React.CSSProperties
              }
              aria-hidden="true"
            >
              <span>{formatValueDisplay(activeItem.value, isHours)}</span>
              {diffInfo && (
                <small className={!diffInfo.isUp ? 'dn' : ''}>
                  {diffInfo.text}
                </small>
              )}
            </div>
          )}
        </div>
      )}

      {/* Screen reader accessible data table */}
      <table className="sr-only">
        <caption>Dữ liệu biểu đồ {currentDataset.title}</caption>
        <thead>
          <tr>
            <th scope="col">Mốc thời gian</th>
            <th scope="col">Giá trị</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.key}>
              <td>{item.fullName}</td>
              <td>{formatValueDisplay(item.value, isHours)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});
