import { memo } from 'react';
import { Camera, MapPin } from 'lucide-react';
import { StatusDot } from './DashboardUI';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';
import { Geofence, findGeofenceForPoint } from '../../lib/geoUtils';
import { Chip } from '../calm/Chip';
import { StateBlock } from '../calm/StateBlock';
import '../calm/dashboard/calm-dashboard.css';

/**
 * DB-150…156 · tab "Hoạt động" của panel trái (Calm). Nút đóng cũ gộp vào chuyển tab (DB-012/150 GỘP);
 * `onClose` giữ trong props để tương thích nhưng không render nút X.
 */
export const ActivityFeed = memo(function ActivityFeed({
  isOpen,
  activities,
  employees = [],
  geofences = [],
  onSelectCheckin,
  onSelectEmployee,
  isLoading = false,
}: {
  isOpen: boolean;
  onClose?: () => void;
  activities: any[];
  employees?: EmployeeDetail[];
  geofences?: Geofence[];
  onSelectCheckin: (id: string) => void;
  onSelectEmployee?: (id: string) => void;
  isLoading?: boolean;
}) {
  if (!isOpen) return null;

  return (
    <div className="calm-db-panel-body">
      {/* Feed header */}
      <div className="calm-db-sechead">
        <span className="calm-sec" aria-label="Hoạt động gần đây">Hoạt động</span>
        {isLoading ? (
          <span className="calm-small">Đang tải...</span>
        ) : activities.length > 0 ? (
          <Chip tone="mute">{activities.length}</Chip>
        ) : null}
      </div>

      {/* Feed items */}
      {isLoading ? (
        <div className="calm-skeleton-row" aria-busy="true">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span className="calm-tile-dot" style={{ background: 'var(--calm-surface-sunken)' }} aria-hidden="true" />
              <span className="calm-alert-sk" style={{ width: `${55 + (i % 3) * 12}%` }} />
            </div>
          ))}
        </div>
      ) : activities.length > 0 ? (
        <ul className="calm-feed">
          {activities.slice(0, 25).map((act) => {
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
            const locationTone = matchedGeofence ? 'ok' : isOutside ? 'warn' : 'mute';

            return (
              <li key={act.id} className="calm-feed-item">
                <StatusDot
                  status={
                    act.type === 'START_SHIFT'
                      ? 'LIVE'
                      : act.type === 'END_SHIFT'
                      ? 'OFFLINE'
                      : 'RECENT'
                  }
                />
                <span className="calm-feed-main">
                  {/* Employee name (Clickable) */}
                  <button
                    type="button"
                    onClick={() => onSelectEmployee?.(act.userId)}
                    className="calm-feed-name"
                  >
                    {displayName}
                  </button>

                  {/* Event & Location */}
                  <span className="calm-feed-text">
                    {act.type === 'CHECK_IN' && (
                      <>
                        <span style={{ color: 'var(--calm-navy)', fontWeight: 600 }}>Check-in</span>
                        <Chip tone={locationTone}>
                          <MapPin size={11} aria-hidden="true" style={{ verticalAlign: '-1px', marginRight: 3 }} />
                          {locationLabel}
                        </Chip>
                        {act.hasPhoto && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectCheckin(act.id);
                            }}
                            aria-label="Xem ảnh check-in"
                            className="calm-btn calm-btn--sm calm-feed-photo"
                          >
                            <Camera size={12} aria-hidden="true" />
                            Ảnh
                          </button>
                        )}
                      </>
                    )}

                    {act.type === 'START_SHIFT' && (
                      <span style={{ color: 'var(--calm-success-text)', fontWeight: 500 }}>Bắt đầu ca</span>
                    )}
                    {act.type === 'END_SHIFT' && (
                      <span style={{ fontWeight: 500 }}>Kết thúc ca</span>
                    )}
                    {act.type === 'GEOFENCE_VIOLATION' && (
                      <span style={{ color: 'var(--calm-danger-text)', fontWeight: 500 }}>Vượt rào Geofence</span>
                    )}
                  </span>
                </span>

                {/* Timestamp */}
                <span className="calm-small calm-amt">
                  {act.timestamp
                    ? new Date(act.timestamp).toLocaleTimeString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : ''}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="calm-db-center">
          <StateBlock
            kind="empty"
            title="Chưa có hoạt động"
            message="Hôm nay chưa có hoạt động check-in hoặc vào ca nào."
          />
        </div>
      )}
    </div>
  );
});
