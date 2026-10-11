'use client';

import { Play, Pause, RotateCcw, Maximize2, AlertTriangle, MapPin, Gauge } from 'lucide-react';

export interface RouteReplayControlProps {
  routePoints: [number, number, number, number | null, number | null][]; // [lat, lng, timeMs, speed, accuracy]
  currentIndex: number;
  isPlaying: boolean;
  speed: 1 | 2 | 4 | 8;
  onIndexChange: (index: number) => void;
  onTogglePlay: () => void;
  onSpeedChange: (speed: 1 | 2 | 4 | 8) => void;
  onReset: () => void;
  onFitRoute?: () => void;
  loading?: boolean;
  error?: string | null;
  truncated?: boolean;
  selectedDate?: string;
}

export default function RouteReplayControl({
  routePoints,
  currentIndex,
  isPlaying,
  speed,
  onIndexChange,
  onTogglePlay,
  onSpeedChange,
  onReset,
  onFitRoute,
  loading = false,
  error = null,
  truncated = false,
  selectedDate,
}: RouteReplayControlProps) {
  // 1. Loading Skeleton
  if (loading) {
    return (
      <div 
        role="status"
        aria-label="Đang tải dữ liệu lộ trình"
        className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[1000] w-[94%] max-w-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 animate-pulse pointer-events-auto"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700"></div>
            <div className="space-y-1.5">
              <div className="h-4 w-32 bg-slate-200 dark:bg-slate-700 rounded"></div>
              <div className="h-3 w-20 bg-slate-200 dark:bg-slate-700 rounded"></div>
            </div>
          </div>
          <div className="h-7 w-28 bg-slate-200 dark:bg-slate-700 rounded-lg"></div>
        </div>
        <div className="h-2 w-full bg-slate-200 dark:bg-slate-700 rounded-full"></div>
      </div>
    );
  }

  // 2. Error state
  if (error) {
    return (
      <div 
        role="alert"
        className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[1000] w-[94%] max-w-2xl bg-rose-50/95 dark:bg-rose-950/90 backdrop-blur-md rounded-2xl shadow-xl border border-rose-200 dark:border-rose-900 p-4 pointer-events-auto text-rose-800 dark:text-rose-200 flex items-center justify-between text-xs"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-900/50 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
            <AlertTriangle size={18} />
          </div>
          <div>
            <p className="font-bold text-sm">Lỗi tải lộ trình GPS</p>
            <p className="opacity-90">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  // 3. Empty state
  if (!routePoints || routePoints.length === 0) {
    return (
      <div 
        className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[1000] w-[94%] max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-4 pointer-events-auto text-center"
      >
        <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-2 text-slate-400">
          <MapPin size={20} />
        </div>
        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Không có dữ liệu lộ trình GPS</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {selectedDate ? `Chưa có điểm tọa độ nào ghi nhận trong ngày ${selectedDate}` : 'Chưa có điểm tọa độ nào ghi nhận'}
        </p>
      </div>
    );
  }

  const totalPoints = routePoints.length;
  const safeIndex = Math.min(Math.max(0, currentIndex), totalPoints - 1);
  const currentPoint = routePoints[safeIndex];

  // Giờ Việt Nam format
  const currentTimeStr = new Date(currentPoint[2]).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const startTimeStr = new Date(routePoints[0][2]).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const endTimeStr = new Date(routePoints[totalPoints - 1][2]).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const speedKmh = currentPoint[3] != null ? Math.round(Number(currentPoint[3]) * 3.6) : 0;
  const accuracyMeters = currentPoint[4] != null ? Math.round(Number(currentPoint[4])) : null;
  const isLowAccuracy = accuracyMeters != null && accuracyMeters > 100;

  return (
    <div 
      className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[1000] w-[94%] max-w-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200/90 dark:border-slate-800 p-4 pointer-events-auto transition-all select-none"
    >
      {/* Top Header: Clock, Metrics & Speed Selection */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        {/* Left: Play/Pause, Reset & Live Clock */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Tạm dừng replay' : 'Phát lộ trình'}
            className="w-10 h-10 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md hover:shadow-lg transition-transform active:scale-95 shrink-0"
          >
            {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Về điểm bắt đầu"
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
            title="Quay lại đầu lộ trình"
          >
            <RotateCcw size={16} />
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-black font-mono tracking-tight text-slate-900 dark:text-slate-100">
                {currentTimeStr}
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 uppercase">
                GMT+7
              </span>
            </div>
            <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              Điểm {safeIndex + 1} / {totalPoints.toLocaleString()} {truncated && <span className="text-amber-500 font-bold">(tối đa 20k)</span>}
            </p>
          </div>
        </div>

        {/* Right: Metric Chips & Speed Options */}
        <div className="flex items-center gap-2">
          {/* Speed chip */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold">
            <Gauge size={13} className="text-blue-500" />
            <span>{speedKmh} km/h</span>
          </div>

          {/* Accuracy chip */}
          {accuracyMeters != null && (
            <div 
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                isLowAccuracy 
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800' 
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
              title={isLowAccuracy ? 'Độ chính xác GPS kém (>100m)' : 'Bán kính sai số GPS'}
            >
              <span>±{accuracyMeters}m</span>
              {isLowAccuracy && <span className="text-[10px] uppercase font-black">KÉM</span>}
            </div>
          )}

          {/* Speed Pills */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
            {([1, 2, 4, 8] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeedChange(s)}
                className={`px-2 py-1 rounded-md text-[11px] font-black transition-all ${
                  speed === s
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          {/* Fit Bounds Button */}
          {onFitRoute && (
            <button
              type="button"
              onClick={onFitRoute}
              aria-label="Căn vừa toàn tuyến"
              title="Căn vừa toàn bộ lộ trình"
              className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
            >
              <Maximize2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Timeline Slider with Start and End Timestamps */}
      <div className="space-y-1">
        <input
          type="range"
          min={0}
          max={totalPoints - 1}
          value={safeIndex}
          onChange={(e) => onIndexChange(Number(e.target.value))}
          aria-label="Thanh trượt thời gian lộ trình"
          className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-600 focus:outline-none"
        />
        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 dark:text-slate-500 font-mono">
          <span>Xuất phát: {startTimeStr}</span>
          <span>Kết thúc: {endTimeStr}</span>
        </div>
      </div>
    </div>
  );
}
