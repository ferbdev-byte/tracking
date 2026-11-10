import { memo } from 'react';
import { AlertTriangle, WifiOff, RefreshCw, ChevronRight } from '@/icons';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';
import { Chip } from '../calm/Chip';
import { StateBlock } from '../calm/StateBlock';
import { idleTrackingLabel, trackingTone, trackingDotColor, type TrackingTone } from '../calm/dashboard/dashboardLogic';
import '../calm/dashboard/calm-dashboard.css';

/* ────────────────────────────────────────────────────────
   Utility helpers — NO business logic changes
   ──────────────────────────────────────────────────────── */

export function getLastSeenText(deviceTime?: string | null): string {
  if (!deviceTime) return 'Chưa có tín hiệu';
  const t = new Date(deviceTime).getTime();
  if (isNaN(t)) return 'Chưa có tín hiệu';
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'Vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h trước`;
  return 'Mất tín hiệu';
}

export function getTrackingBadge(status?: string, shiftStatus?: string): { label: string; className: string; tone: TrackingTone } {
  const tone = trackingTone(status);
  switch (status) {
    case 'LIVE':               return { label: 'Trực tuyến',    className: 'badge-live', tone };
    case 'RECENT':
    case 'BACKGROUND':         return { label: 'Gần đây',  className: 'badge-recent', tone };
    case 'OVERTIME':           return { label: 'Tăng ca',  className: 'badge-overtime', tone };
    case 'STALE':              return { label: 'Trễ tín hiệu',   className: 'badge-stale', tone };
    case 'GPS_STALE_HEARTBEAT_RECENT': return { label: 'Đợi GPS', className: 'badge-stale', tone };
    case 'OFFLINE':            return { label: 'Ngoại tuyến', className: 'badge-offline', tone };
    case 'NOT_TRACKING':       return { label: 'Mất GPS',  className: 'badge-nogps', tone };
    default:                   return { label: idleTrackingLabel(status, shiftStatus), className: 'badge-nogps', tone };
  }
}

const DOT_COLORS: Record<string, string> = {
  LIVE:    'var(--calm-success-text)',
  RECENT:  'var(--calm-navy)',
  STALE:   'var(--calm-warning-text)',
  OFFLINE: 'var(--calm-danger-text)',
};

/* ── Status dot ───────────────────────────────────────── */
export function StatusDot({ status }: { status?: string }) {
  const color = DOT_COLORS[status || ''] || 'var(--calm-ink-subtle)';
  const isLive = status === 'LIVE';
  return (
    <span className="calm-status-dot" aria-hidden="true">
      {isLive && <span className="is-ping animate-fp-ping" style={{ background: color }} />}
      <span style={{ background: color }} />
    </span>
  );
}

/* ── Employee Avatar ──────────────────────────────────── */
export function EmployeeAvatar({
  name, userId, status, isSelected, avatarUrl, size = 'md',
}: {
  name?: string; userId: string; status?: string; isSelected: boolean; avatarUrl?: string | null; size?: 'md' | 'lg';
}) {
  const initials = (name || userId).slice(0, 2).toUpperCase();
  const dot = trackingDotColor(status);

  return (
    <span className={`calm-av${isSelected ? ' is-on' : ''}${size === 'lg' ? ' calm-av--lg' : ''}`} aria-hidden="true">
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className="calm-av-img"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
      ) : initials}
      {/* Status indicator */}
      <span className="calm-av-dot" style={{ background: dot }} />
    </span>
  );
}

/* ── Employee Row ─────────────────────────────────────── */
export const EmployeeRow = memo(({
  m, emp, isAttention, now, isSelected, onSelectEmployee,
}: {
  m: any;
  emp?: EmployeeDetail;
  isAttention: boolean;
  now: number;
  isSelected: boolean;
  onSelectEmployee: (emp: EmployeeDetail) => void;
  index: number;
}) => {
  const badge = getTrackingBadge(m.trackingStatus, emp?.shift?.status);
  const staleMinutes = isAttention ? Math.floor((now - new Date(m.deviceTime).getTime()) / 60000) : 0;

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      className="calm-row"
      onClick={() => { if (emp) onSelectEmployee(emp); }}
    >
      <EmployeeAvatar
        name={m.userName}
        userId={m.userId}
        status={m.trackingStatus}
        isSelected={isSelected}
        avatarUrl={emp?.avatarUrl}
      />

      <span className="calm-row-main">
        <span className="calm-row-name">{m.userName || m.userId}</span>
        <span className="calm-row-sub calm-small">
          {m.department || 'Chưa phân phòng'}
          {m.team ? ` · ${m.team}` : ''}
          {` · ${getLastSeenText(m.deviceTime)}`}
        </span>
      </span>

      {isAttention ? (
        <Chip tone="warn">
          <AlertTriangle size={12} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
          {staleMinutes}m
        </Chip>
      ) : (
        <Chip tone={badge.tone}>{badge.label}</Chip>
      )}

      {/* Arrow hint on selected */}
      {isSelected && <ChevronRight size={16} className="calm-row-chev" aria-hidden="true" />}
    </button>
  );
});
EmployeeRow.displayName = 'EmployeeRow';

/* ── Connection Pill (không render trên dashboard — DB-H03 CHƯA CÓ UI, giữ export) ── */
export function ConnectionPill({ status }: { status: string }) {
  if (status === 'CONNECTED') {
    return <Chip tone="ok">Trực tuyến</Chip>;
  }
  if (status === 'RECONNECTING') {
    return (
      <Chip tone="warn">
        <RefreshCw size={10} className="animate-spin" aria-hidden="true" /> Đang kết nối
      </Chip>
    );
  }
  return (
    <Chip tone="danger">
      <WifiOff size={10} aria-hidden="true" /> Ngoại tuyến
    </Chip>
  );
}

/* ── Empty State ─────────────────────────────────────── */
export function EmptyState({ message }: { message: string }) {
  return <StateBlock kind="empty" title={message} />;
}
