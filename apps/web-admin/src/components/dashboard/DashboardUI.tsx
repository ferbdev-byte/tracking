import { memo } from 'react';
import { AlertTriangle, WifiOff, RefreshCw, Search, ChevronRight } from 'lucide-react';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';

/* ────────────────────────────────────────────────────────
   Utility helpers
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

export function getTrackingBadge(status?: string): { label: string; className: string } {
  switch (status) {
    case 'LIVE':               return { label: 'Trực tuyến',    className: 'badge-live' };
    case 'RECENT':             return { label: 'Gần đây',  className: 'badge-recent' };
    case 'STALE':              return { label: 'Trễ tín hiệu',   className: 'badge-stale' };
    case 'GPS_STALE_HEARTBEAT_RECENT': return { label: 'Đợi GPS', className: 'badge-stale' };
    case 'OFFLINE':            return { label: 'Ngoại tuyến', className: 'badge-offline' };
    case 'NOT_TRACKING':       return { label: 'Mất GPS',  className: 'badge-nogps' };
    default:                   return { label: 'Chưa vào ca',className: 'badge-nogps' };
  }
}

/* ── Status dot ───────────────────────────────────────── */
export function StatusDot({ status }: { status?: string }) {
  const colors: Record<string, string> = {
    LIVE:    'var(--fp-live)',
    RECENT:  'var(--fp-recent)',
    STALE:   'var(--fp-stale)',
    OFFLINE: 'var(--fp-offline)',
  };
  const color = colors[status || ''] || 'var(--fp-text-muted)';
  const isLive = status === 'LIVE';
  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      {isLive && (
        <span
          className="animate-fp-ping"
          style={{
            position: 'absolute', inset: 0, borderRadius: '50%',
            background: color, opacity: 0.5,
          }}
        />
      )}
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, position: 'relative', display: 'block', flexShrink: 0 }} />
    </span>
  );
}

/* ── Employee Avatar ──────────────────────────────────── */
export function EmployeeAvatar({
  name, userId, status, isSelected, avatarUrl,
}: {
  name?: string; userId: string; status?: string; isSelected: boolean; avatarUrl?: string | null;
}) {
  const initials = (name || userId).slice(0, 2).toUpperCase();
  const isLive = status === 'LIVE' || status === 'RECENT';

  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 10,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 14,
          fontWeight: 800,
          letterSpacing: '0.03em',
          overflow: 'hidden',
          color: isSelected ? 'white' : isLive ? 'var(--fp-text-primary)' : 'var(--fp-text-secondary)',
          background: isSelected
            ? 'var(--fp-accent)'
            : isLive
              ? 'linear-gradient(135deg, var(--fp-bg-elevated) 0%, var(--fp-accent) 100%)'
              : 'var(--fp-bg-panel)',
          boxShadow: isSelected ? '0 4px 12px var(--fp-accent-glow)' : undefined,
          userSelect: 'none',
        }}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt={name || userId}
            loading="lazy"
            decoding="async"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        ) : initials}
      </div>
      {/* Status indicator */}
      <span
        style={{
          position: 'absolute',
          bottom: -2,
          right: -2,
          width: 11,
          height: 11,
          borderRadius: '50%',
          border: '2px solid var(--fp-bg-panel)',
          background: status === 'LIVE' ? 'var(--fp-live)'
            : status === 'RECENT' ? 'var(--fp-recent)'
            : status === 'STALE' ? 'var(--fp-stale)'
            : 'var(--fp-offline)',
        }}
      />
    </div>
  );
}

/* ── Employee Row ─────────────────────────────────────── */
export const EmployeeRow = memo(({
  m, emp, isAttention, now, isSelected, onSelectEmployee, index
}: {
  m: any;
  emp?: EmployeeDetail;
  isAttention: boolean;
  now: number;
  isSelected: boolean;
  onSelectEmployee: (emp: EmployeeDetail) => void;
  index: number;
}) => {
  const badge = getTrackingBadge(m.trackingStatus);
  const staleMinutes = isAttention ? Math.floor((now - new Date(m.deviceTime).getTime()) / 60000) : 0;
  // Cap the animation delay so very long lists don't wait forever
  const animDelay = Math.min(index * 0.05, 1.5);

  return (
    <button
      type="button"
      className={`employee-row animate-fp-fade-up ${isSelected ? 'selected' : ''}`}
      style={{ animationDelay: `${0.2 + animDelay}s` }}
      onClick={() => { if (emp) onSelectEmployee(emp); }}
    >
      <EmployeeAvatar
        name={m.userName}
        userId={m.userId}
        status={m.trackingStatus}
        isSelected={isSelected}
        avatarUrl={emp?.avatarUrl}
      />

      <div className="flex-1 min-w-0 text-left">
        {/* Row 1: Name + Badge */}
        <div className="flex items-center justify-between gap-2 mb-[3px]">
          <p className={`text-[15px] font-bold truncate leading-snug ${isSelected ? 'text-[var(--fp-accent)]' : 'text-[var(--fp-text-primary)]'}`}>
            {m.userName || m.userId}
          </p>
          {isAttention ? (
            <span className="badge-attention shrink-0">
              <AlertTriangle size={10} aria-hidden="true" />
              {staleMinutes}m
            </span>
          ) : (
            <span className={`${badge.className} shrink-0`}>{badge.label}</span>
          )}
        </div>

        {/* Row 2: Department + Time */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-[var(--fp-text-secondary)] truncate">
            {m.department || 'Chưa phân phòng'}
            {m.team ? ` · ${m.team}` : ''}
          </p>
          <p className="text-xs text-[var(--fp-text-muted)] shrink-0 tabular-nums">
            {getLastSeenText(m.deviceTime)}
          </p>
        </div>
      </div>

      {/* Arrow hint on selected */}
      {isSelected && (
        <ChevronRight size={16} style={{ color: 'var(--fp-accent)', flexShrink: 0 }} aria-hidden="true" />
      )}
    </button>
  );
});
EmployeeRow.displayName = 'EmployeeRow';

/* ── Connection Pill ─────────────────────────────────── */
export function ConnectionPill({ status }: { status: string }) {
  if (status === 'CONNECTED') {
    return (
      <span className="conn-pill connected">
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--fp-live)] animate-[fp-ping_2s_infinite] shrink-0 inline-block" />
        Trực tuyến
      </span>
    );
  }
  if (status === 'RECONNECTING') {
    return (
      <span className="conn-pill reconnecting">
        <RefreshCw size={10} className="animate-spin" />
        Đang kết nối
      </span>
    );
  }
  return (
    <span className="conn-pill disconnected">
      <WifiOff size={10} />
      Ngoại tuyến
    </span>
  );
}

/* ── Empty State ─────────────────────────────────────── */
export function EmptyState({ message }: { message: string }) {
  return (
    <div className="py-10 px-6 flex flex-col items-center gap-3">
      <div className="w-[52px] h-[52px] rounded-full flex items-center justify-center bg-[var(--fp-bg-panel)] border border-[var(--fp-border)]">
        <Search size={22} className="text-[var(--fp-text-muted)]" />
      </div>
      <p className="text-[14px] font-medium text-[var(--fp-text-secondary)] text-center">
        {message}
      </p>
    </div>
  );
}
