'use client';
import { Play, Pause, RotateCcw, Maximize2 } from 'lucide-react';
import { RoutePoint, routeTimeLabel } from '../lib/routeTimeline';
export interface RouteReplayControlProps {
  routePoints: RoutePoint[]; currentIndex: number; currentTime: number; isPlaying: boolean; speed: 1 | 2 | 4 | 8;
  onTimeChange: (time: number) => void; onTogglePlay: () => void; onSpeedChange: (speed: 1 | 2 | 4 | 8) => void;
  onReset: () => void; onFitRoute?: () => void; missingInterval?: boolean; loading?: boolean; error?: string | null; truncated?: boolean; selectedDate?: string;
}
export default function RouteReplayControl({ routePoints, currentIndex, currentTime, isPlaying, speed, onTimeChange, onTogglePlay, onSpeedChange, onReset, onFitRoute, missingInterval, loading, error, truncated, selectedDate }: RouteReplayControlProps) {
  const shell = 'absolute bottom-4 left-1/2 -translate-x-1/2 z-[1000] w-[calc(100%-24px)] max-w-2xl rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900/95 pointer-events-auto';
  if (loading) return <div className={shell} role="status"><p className="text-sm text-slate-600 dark:text-slate-300">Đang tải hành trình…</p></div>;
  if (error) return <div className={shell} role="alert"><p className="text-sm font-semibold text-red-600">Chưa tải được hành trình</p><p className="text-xs text-slate-500">{error}</p></div>;
  if (!routePoints.length) return <div className={shell}><p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Chưa có hành trình để xem lại</p><p className="mt-1 text-xs text-slate-500">Chọn ngày khác hoặc chờ điểm GPS mới. Chỉ hiển thị dữ liệu được ghi nhận trong giờ làm việc.</p></div>;
  const first = routePoints[0][2], last = routePoints[routePoints.length - 1][2];
  const point = routePoints[Math.min(currentIndex, routePoints.length - 1)];
  return <section className={shell} aria-label="Xem lại hành trình">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onTogglePlay} disabled={routePoints.length < 2} aria-label={isPlaying ? 'Tạm dừng hành trình' : 'Xem lại hành trình'} className="flex min-h-10 items-center gap-2 rounded-xl bg-orange-600 px-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-40">{isPlaying ? <Pause size={16}/> : <Play size={16}/>}<span>{isPlaying ? 'Tạm dừng' : 'Xem lại'}</span></button>
        <button type="button" onClick={onReset} aria-label="Về đầu hành trình" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><RotateCcw size={16}/></button>
        <span className="font-mono text-lg font-bold text-slate-800 dark:text-slate-100">{routeTimeLabel(currentTime)}</span>
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-500">Tốc độ xem<select aria-label="Tốc độ xem lại" value={speed} onChange={event => onSpeedChange(Number(event.target.value) as 1|2|4|8)} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{([1,2,4,8] as const).map(value => <option key={value} value={value}>{value} phút / giây</option>)}</select></label>
    </div>
    {missingInterval && <p role="status" className="mb-2 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800">Không có điểm GPS tại {routeTimeLabel(currentTime)}. Không suy đoán vị trí trong khoảng này.</p>}
    <input type="range" min={first} max={last === first ? first + 1 : last} step={1000} value={currentTime} disabled={first === last} onChange={event => onTimeChange(Number(event.target.value))} aria-label="Chọn giờ trên hành trình" aria-valuetext={routeTimeLabel(currentTime)} className="block h-2 w-full cursor-pointer accent-orange-600" />
    <div className="mt-2 flex justify-between text-[11px] text-slate-500"><span>Bắt đầu {routeTimeLabel(first)}</span><span>Ghi nhận cuối {routeTimeLabel(last)}</span></div>
    <div className="mt-2 flex items-start justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800">
      <details><summary className="cursor-pointer">Chi tiết GPS</summary><p className="mt-1">{selectedDate} · Giờ Việt Nam · Điểm {currentIndex + 1}/{routePoints.length.toLocaleString('vi-VN')}{truncated ? ' · Dữ liệu đã giới hạn, chưa phải toàn bộ hành trình' : ''}</p><p>Ghi nhận gần nhất {routeTimeLabel(point[2])} · Tốc độ: {point[3] == null ? 'Chưa có' : Math.round(point[3] * 3.6) + ' km/h'} · Sai số: {point[4] == null ? 'Chưa có' : '±' + Math.round(point[4]) + ' m'}</p></details>
      {onFitRoute && <button type="button" onClick={onFitRoute} className="flex shrink-0 items-center gap-1 font-semibold text-orange-600"><Maximize2 size={12}/>Xem toàn bộ</button>}
    </div>
  </section>;
}
