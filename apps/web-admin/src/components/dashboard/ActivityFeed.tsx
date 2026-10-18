import { memo } from 'react';
import { Activity, X, Camera, MapPin } from 'lucide-react';
import { StatusDot } from './DashboardUI';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';
import { Geofence, getPointNameForCoordinates, findGeofenceForPoint } from '../../lib/geoUtils';
import EmptyState3D from '../ui/EmptyState3D';


export const ActivityFeed = memo(function ActivityFeed({
  isOpen,
  onClose,
  activities,
  employees = [],
  geofences = [],
  onSelectCheckin,
  onSelectEmployee,
  isLoading = false,
}: {
  isOpen: boolean;
  onClose: () => void;
  activities: any[];
  employees?: EmployeeDetail[];
  geofences?: Geofence[];
  onSelectCheckin: (id: string) => void;
  onSelectEmployee?: (id: string) => void;
  isLoading?: boolean;
}) {
  if (!isOpen) return null;

  return (
    <div
      className="w-full h-full flex-col overflow-hidden bg-[var(--fp-bg-panel)]/95 animate-fp-fade-up flex"
      style={{ animationDelay: '0.1s' }}
      aria-label="Hoạt động gần đây"
    >
      {/* Feed header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10 shrink-0">
        <Activity size={15} className="text-[var(--fp-accent)] ekg-monitor" aria-hidden="true" />
        <span className="text-[13px] font-extrabold text-[#e8eef8] uppercase tracking-wider">
          Hoạt động
        </span>
        {isLoading ? (
          <span className="ml-auto text-[10px] font-semibold text-[var(--fp-text-muted)] animate-pulse">
            Đang tải...
          </span>
        ) : activities.length > 0 ? (
          <span className="ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-500/10 text-green-500 border border-green-500/25">
            {activities.length}
          </span>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hoạt động"
          title="Đóng hoạt động"
          className="ml-2 p-1 rounded-md text-[var(--fp-text-muted)] hover:bg-[var(--fp-bg-hover)] hover:text-[var(--fp-text-primary)] transition-colors active:scale-95 focus:outline-none focus:ring-1 focus:ring-[var(--fp-accent)]"
        >
          <X size={14} />
        </button>
      </div>

      {/* Feed items */}
      <div className={`flex-1 ${!isLoading && activities.length === 0 ? 'overflow-hidden flex flex-col justify-center' : 'overflow-y-auto'}`}>
        {isLoading ? (
          <div className="divide-y divide-white/5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-start gap-2.5 px-4 py-3 animate-pulse">
                <div className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700 shrink-0 mt-1" />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-700/60" />
                  <div className="h-3 w-36 rounded bg-slate-200 dark:bg-slate-700/40" />
                </div>
                <div className="h-3 w-10 rounded bg-slate-200 dark:bg-slate-700/40 shrink-0" />
              </div>
            ))}
          </div>
        ) : activities.length > 0 ? (
          activities.slice(0, 25).map((act) => {
            const emp = employees.find((e) => e.id === act.userId);
            const realName =
              emp?.fullName ||
              emp?.name ||
              (act.userName && act.userName !== 'User' && act.userName !== 'Nhân viên'
                ? act.userName
                : 'Nhân viên');
            const code = emp?.employeeCode ? ` (${emp.employeeCode.toUpperCase()})` : '';
            const displayName = `${realName}${code}`;

            const lat = act.latitude ?? act.lat;
            const lng = act.longitude ?? act.lng;
            const hasCoords = lat != null && lng != null && !(lat === 0 && lng === 0);
            const matchedGeofence = hasCoords ? findGeofenceForPoint(lat, lng, geofences) : null;
            const locationLabel = matchedGeofence 
              ? matchedGeofence.name 
              : hasCoords 
              ? 'Ngoài vùng' 
              : 'Không có GPS';
            const isOutside = hasCoords && !matchedGeofence;

            return (
              <div key={act.id} className="activity-item hover:bg-white/[0.03] transition-colors">
                <StatusDot
                  status={
                    act.type === 'START_SHIFT'
                      ? 'LIVE'
                      : act.type === 'END_SHIFT'
                      ? 'OFFLINE'
                      : 'RECENT'
                  }
                />
                <div className="flex-1 min-w-0">
                  {/* Employee name (Clickable) */}
                  <button
                    type="button"
                    onClick={() => onSelectEmployee?.(act.userId)}
                    className="text-sm font-bold text-[#e8eef8] truncate leading-snug hover:text-blue-400 text-left transition-colors block w-full"
                  >
                    {displayName}
                  </button>

                  {/* Event & Location */}
                  <div className="text-[13px] text-slate-400 leading-snug mt-0.5 flex flex-wrap items-center gap-1">
                    {act.type === 'CHECK_IN' && (
                      <>
                        <span className="text-blue-400 font-semibold">Check-in</span>
                        <span className="inline-flex items-center gap-0.5">
                          · <MapPin size={11} className={isOutside ? 'text-amber-400 inline shrink-0' : 'text-emerald-400 inline shrink-0'} />
                          <span className={isOutside ? 'text-amber-300 font-medium' : 'text-emerald-300 font-medium'}>
                            {locationLabel}
                          </span>
                        </span>
                        {act.hasPhoto && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectCheckin(act.id);
                            }}
                            aria-label="Xem ảnh check-in"
                            className="ml-1 inline-flex items-center gap-1 text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded text-xs cursor-pointer select-none hover:bg-blue-500/20 hover:text-blue-300 transition-colors"
                          >
                            <Camera size={11} aria-hidden="true" />
                            Ảnh
                          </button>
                        )}
                      </>
                    )}

                    {act.type === 'START_SHIFT' && (
                      <span className="text-green-500 font-medium">Bắt đầu ca</span>
                    )}
                    {act.type === 'END_SHIFT' && (
                      <span className="text-slate-400 font-medium">Kết thúc ca</span>
                    )}
                    {act.type === 'GEOFENCE_VIOLATION' && (
                      <span className="text-rose-400 font-medium">Vượt rào Geofence</span>
                    )}
                  </div>
                </div>

                {/* Timestamp */}
                <p className="text-xs text-slate-400 shrink-0 tabular-nums leading-snug">
                  {act.timestamp
                    ? new Date(act.timestamp).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : ''}
                </p>
              </div>
            );
          })
        ) : (
          <EmptyState3D
            icon={<Activity size={24} />}
            title="Chưa có hoạt động"
            description="Hôm nay chưa có hoạt động check-in hoặc vào ca nào."
            className="h-full flex-1"
          />
        )}

      </div>
    </div>
  );

});
