'use client';
import { Play, Pause, RotateCcw, Maximize2 } from 'lucide-react';
import { RoutePoint, routeTimeLabel } from '../lib/routeTimeline';
import './calm/dashboard/calm-dashboard.css';
export interface RouteReplayControlProps {
  routePoints: RoutePoint[]; currentIndex: number; currentTime: number; isPlaying: boolean; speed: 1 | 2 | 4 | 8;
  onTimeChange: (time: number) => void; onTogglePlay: () => void; onSpeedChange: (speed: 1 | 2 | 4 | 8) => void;
  onReset: () => void; onFitRoute?: () => void; missingInterval?: boolean; loading?: boolean; error?: string | null; truncated?: boolean; selectedDate?: string;
}
/** DB-330…337 · dock phát lại tuyến (Calm): cùng nhãn / aria / trạng thái như hôm nay. */
export default function RouteReplayControl({ routePoints, currentIndex, currentTime, isPlaying, speed, onTimeChange, onTogglePlay, onSpeedChange, onReset, onFitRoute, missingInterval, loading, error, truncated, selectedDate }: RouteReplayControlProps) {
  if (loading) return <div className="calm-dock" role="status"><p style={{ margin: 0 }} className="calm-small">Đang tải hành trình…</p></div>;
  if (error) return <div className="calm-dock" role="alert"><p style={{ margin: 0, fontWeight: 600, color: 'var(--calm-danger-text)' }}>Chưa tải được hành trình</p><p style={{ margin: 0 }} className="calm-small">{error}</p></div>;
  if (!routePoints.length) return <div className="calm-dock"><p style={{ margin: 0, fontWeight: 600 }}>Chưa có hành trình để xem lại</p><p style={{ margin: '4px 0 0' }} className="calm-small">Chọn ngày khác hoặc chờ điểm GPS mới. Chỉ hiển thị dữ liệu được ghi nhận trong giờ làm việc.</p></div>;
  const first = routePoints[0][2], last = routePoints[routePoints.length - 1][2];
  const point = routePoints[Math.min(currentIndex, routePoints.length - 1)];
  return <section className="calm-dock" aria-label="Xem lại hành trình">
    <div className="calm-dock-row">
      <div className="calm-dock-left">
        <button type="button" onClick={onReset} aria-label="Về đầu hành trình" className="calm-icon-btn"><RotateCcw size={16} aria-hidden="true"/></button>
        <button type="button" onClick={onTogglePlay} disabled={routePoints.length < 2} aria-label={isPlaying ? 'Tạm dừng hành trình' : 'Xem lại hành trình'} className="calm-btn calm-btn--primary">{isPlaying ? <Pause size={16} aria-hidden="true"/> : <Play size={16} aria-hidden="true"/>}<span>{isPlaying ? 'Tạm dừng' : 'Xem lại'}</span></button>
        <span className="calm-dock-time" aria-label="Giờ phát lại">{routeTimeLabel(currentTime)}</span>
        {onFitRoute && <button type="button" onClick={onFitRoute} className="calm-btn calm-btn--sm" aria-label="Xem toàn bộ hành trình trên bản đồ"><Maximize2 size={12} aria-hidden="true"/>Xem toàn bộ</button>}
      </div>
      <label className="calm-dock-speed">Tốc độ xem<select aria-label="Tốc độ xem lại" value={speed} onChange={event => onSpeedChange(Number(event.target.value) as 1|2|4|8)} className="calm-input">{([1,2,4,8] as const).map(value => <option key={value} value={value}>{value} phút / giây</option>)}</select></label>
    </div>
    {missingInterval && <p role="status" className="calm-dock-gap">Không có điểm GPS tại {routeTimeLabel(currentTime)}. Không suy đoán vị trí trong khoảng này.</p>}
    <input type="range" min={first} max={last === first ? first + 1 : last} step={1000} value={currentTime} disabled={first === last} onChange={event => onTimeChange(Number(event.target.value))} aria-label="Chọn giờ trên hành trình" aria-valuetext={routeTimeLabel(currentTime)} className="calm-dock-range" />
    <div className="calm-dock-caption"><span>Bắt đầu {routeTimeLabel(first)}</span><span>Ghi nhận cuối {routeTimeLabel(last)}</span></div>
    <div className="calm-dock-foot">
      <details><summary>Chi tiết GPS</summary><p style={{ margin: '4px 0 0' }}>{selectedDate} · Giờ Việt Nam · Điểm {currentIndex + 1}/{routePoints.length.toLocaleString('vi-VN')}{truncated ? ' · Dữ liệu đã giới hạn, chưa phải toàn bộ hành trình' : ''}</p><p style={{ margin: 0 }}>Ghi nhận gần nhất {routeTimeLabel(point[2])} · Tốc độ: {point[3] == null ? 'Chưa có' : Math.round(point[3] * 3.6) + ' km/h'} · Sai số: {point[4] == null ? 'Chưa có' : '±' + Math.round(point[4]) + ' m'}</p></details>
    </div>
  </section>;
}
