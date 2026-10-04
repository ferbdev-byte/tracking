'use client';

import dynamic from 'next/dynamic';
import { useRealtimeTracking, EmployeeDetail } from '../hooks/useRealtimeTracking';
import { useState, useEffect, useMemo, memo } from 'react';
import {
  AlertTriangle, Camera, Activity, Search, X,
  WifiOff, RefreshCw, Users, Signal, Clock, ChevronRight,
} from 'lucide-react';
import CheckinPhotoModal from '../components/CheckinPhotoModal';
import EmployeeDetailModal from '../components/EmployeeDetailModal';

// Dynamic import — Map is client-only (Leaflet)
const MapComponent = dynamic(() => import('../components/Map'), {
  ssr: false,
  loading: () => (
    <div className="map-loading">
      <div
        className="w-10 h-10 rounded-lg animate-fp-spin-slow"
        style={{ border: '2px solid var(--fp-border-strong)', borderTopColor: 'var(--fp-accent)' }}
      />
      <span style={{ color: 'var(--fp-text-muted)', fontSize: '13px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
        Loading Map…
      </span>
    </div>
  ),
});

/* ────────────────────────────────────────────────────────
   Utility helpers — NO business logic changes
   ──────────────────────────────────────────────────────── */

function getLastSeenText(deviceTime: string): string {
  const diff = Date.now() - new Date(deviceTime).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'Vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h trước`;
  return 'Mất tín hiệu';
}

function getTrackingBadge(status?: string): { label: string; className: string } {
  switch (status) {
    case 'LIVE':               return { label: 'Live',    className: 'badge-live' };
    case 'RECENT':             return { label: 'Recent',  className: 'badge-recent' };
    case 'STALE':              return { label: 'Stale',   className: 'badge-stale' };
    case 'GPS_STALE_HEARTBEAT_RECENT': return { label: 'Wait GPS', className: 'badge-stale' };
    case 'OFFLINE':            return { label: 'Offline', className: 'badge-offline' };
    case 'NOT_TRACKING':       return { label: 'No GPS',  className: 'badge-nogps' };
    default:                   return { label: 'No Shift',className: 'badge-nogps' };
  }
}

/* ── Status dot ───────────────────────────────────────── */
function StatusDot({ status }: { status?: string }) {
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
function EmployeeAvatar({
  name, userId, status, isSelected,
}: {
  name?: string; userId: string; status?: string; isSelected: boolean;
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
        {initials}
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
const EmployeeRow = memo(({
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
      />

      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Row 1: Name + Badge */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 3 }}>
          <p style={{
            fontSize: 15,
            fontWeight: 700,
            color: isSelected ? 'var(--fp-accent)' : 'var(--fp-text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: 1.3,
          }}>
            {m.userName || m.userId}
          </p>
          {isAttention ? (
            <span className="badge-attention" style={{ flexShrink: 0 }}>
              <AlertTriangle size={10} aria-hidden="true" />
              {staleMinutes}m
            </span>
          ) : (
            <span className={badge.className} style={{ flexShrink: 0 }}>{badge.label}</span>
          )}
        </div>

        {/* Row 2: Department + Time */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <p style={{ fontSize: 13, color: 'var(--fp-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {m.department || 'Chưa phân phòng'}
            {m.team ? ` · ${m.team}` : ''}
          </p>
          <p style={{ fontSize: 12, color: 'var(--fp-text-muted)', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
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
function ConnectionPill({ status }: { status: string }) {
  if (status === 'CONNECTED') {
    return (
      <span className="conn-pill connected">
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--fp-live)', animation: 'fp-ping 2s infinite', display: 'inline-block', flexShrink: 0 }} />
        Live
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
      Offline
    </span>
  );
}

/* ── Empty State ─────────────────────────────────────── */
function EmptyState({ message }: { message: string }) {
  return (
    <div style={{ padding: '40px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      <div style={{
        width: 52, height: 52, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--fp-bg-panel)', border: '1px solid var(--fp-border)',
      }}>
        <Search size={22} style={{ color: 'var(--fp-text-muted)' }} />
      </div>
      <p style={{ color: 'var(--fp-text-secondary)', fontSize: 14, fontWeight: 500, textAlign: 'center' }}>
        {message}
      </p>
    </div>
  );
}

/* ════════════════════════════════════════════════════════
   DASHBOARD PAGE
   Layout:
     [Sidebar] | [Left Panel 340px] | [Map hero, flex-1]
   Mobile: Left panel slides over map
   ════════════════════════════════════════════════════════ */
export default function DashboardPage() {
  const {
    markers, employees, checkins, activities,
    dashboardStats, loading, error, connectionStatus,
  } = useRealtimeTracking();

  const [now, setNow] = useState(Date.now());
  const [selectedCheckinId, setSelectedCheckinId]   = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [mobileListOpen, setMobileListOpen]         = useState(false);
  const [isActivityFeedOpen, setIsActivityFeedOpen] = useState(true);

  // Filters — business logic unchanged
  const [selectedDepartment,    setSelectedDepartment]    = useState<string>('ALL');
  const [selectedTeam,          setSelectedTeam]          = useState<string>('ALL');
  const [selectedTrackingFilter, setSelectedTrackingFilter] = useState<string>('ALL');
  const [searchQuery,           setSearchQuery]           = useState('');

  // Update "last seen" text every minute
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Listen for navbar toggle
  useEffect(() => {
    const handleToggle = () => setIsActivityFeedOpen(prev => !prev);
    window.addEventListener('toggle-activity-feed', handleToggle);
    return () => window.removeEventListener('toggle-activity-feed', handleToggle);
  }, []);

  const isInitialLoading = loading && Object.keys(markers).length === 0;
  const markerArray      = Object.values(markers);

  const deduplicatedActivities = useMemo(() => {
    if (!activities) return [];
    const result: typeof activities = [];
    for (const act of activities) {
      const last = result[result.length - 1];
      if (last && last.userId === act.userId && last.type === act.type) {
        continue;
      }
      result.push(act);
    }
    return result;
  }, [activities]);

  const departments = useMemo(() => {
    const s = new Set<string>();
    employees.forEach(e => { if (e.department) s.add(e.department); });
    return Array.from(s).sort();
  }, [employees]);

  const filteredMarkers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return markerArray.filter(m => {
      if (q) {
        const name = (m.userName || '').toLowerCase();
        const id   = (m.userId || '').toLowerCase();
        if (!name.includes(q) && !id.includes(q)) return false;
      }
      if (selectedDepartment !== 'ALL' && m.department !== selectedDepartment) return false;
      if (selectedTeam !== 'ALL'       && m.team !== selectedTeam)             return false;
      if (selectedTrackingFilter !== 'ALL') {
        if (selectedTrackingFilter === 'LIVE'    && m.trackingStatus !== 'LIVE')    return false;
        if (selectedTrackingFilter === 'RECENT'  && m.trackingStatus !== 'RECENT')  return false;
        if (selectedTrackingFilter === 'STALE'   && m.trackingStatus !== 'STALE' && !m.isLocationStale) return false;
        if (selectedTrackingFilter === 'OFFLINE' && m.trackingStatus !== 'OFFLINE') return false;
      }
      return true;
    });
  }, [markerArray, selectedDepartment, selectedTeam, selectedTrackingFilter, searchQuery]);

  const selectedEmployee = useMemo(
    () => employees.find(e => e.id === selectedEmployeeId) ?? null,
    [employees, selectedEmployeeId]
  );

  const ATTENTION_MS = 15 * 60 * 1_000;
  const { attentionMarkers, normalMarkers } = useMemo(() => {
    const attention = filteredMarkers.filter(m =>
      m.isLocationStale || (m.status === 'WORKING' && (now - new Date(m.deviceTime).getTime()) > ATTENTION_MS)
    );
    const normal = filteredMarkers.filter(m => !attention.includes(m));
    return { attentionMarkers: attention, normalMarkers: normal };
  }, [filteredMarkers, now]);

  const countCheckedIn = dashboardStats?.checkedIn ?? dashboardStats?.working ?? 0;
  const countLive      = dashboardStats?.liveCount  ?? 0;
  const countStale     = dashboardStats?.staleCount ?? dashboardStats?.idle ?? 0;
  const countOffline   = dashboardStats?.offline    ?? 0;

  const hasActiveFilters = searchQuery || selectedDepartment !== 'ALL' || selectedTrackingFilter !== 'ALL';

  return (
    <div className="flex w-full h-full relative overflow-hidden bg-[var(--fp-bg-base)]">
      
      {/* ── MOBILE OVERLAY (Backdrop) ── */}
      {mobileListOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-[1400] md:hidden backdrop-blur-sm"
          onClick={() => setMobileListOpen(false)}
        />
      )}

      {/* ════════════════════════════════════════════════════
          LEFT PANEL — Operations sidebar
          Desktop: relative 340px
          Mobile:  fixed 300px, slides over map from left
          ════════════════════════════════════════════════════ */}
      <div
        className={`
          fixed inset-y-0 left-0 w-[300px] z-[1500]
          md:relative md:w-[340px] md:z-10
          flex flex-col h-full shrink-0
          bg-[var(--fp-bg-panel)] border-r border-[var(--fp-border)] shadow-[var(--fp-shadow-lg)]
          transition-transform duration-300 ease-out animate-fp-slide-left
          ${mobileListOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >

        {/* ── Panel Header ──────────────────────────── */}
        <header
          style={{
            padding: '18px 20px 14px',
            borderBottom: '1px solid var(--fp-border)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexShrink: 0,
          }}
        >
          <div>
            <h1
              style={{
                fontSize: 28,
                fontWeight: 900,
                color: 'var(--fp-text-primary)',
                letterSpacing: '-0.02em',
                lineHeight: 1.2,
                margin: 0,
              }}
            >
              Field Operations
            </h1>
            <p style={{ fontSize: 14, color: 'var(--fp-text-secondary)', marginTop: 4, lineHeight: 1.4 }}>
              {new Date().toLocaleDateString('vi-VN', { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
            <ConnectionPill status={connectionStatus} />
            {/* Mobile close button */}
            <button
              aria-label="Đóng panel"
              onClick={() => setMobileListOpen(false)}
              className="md:hidden flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] text-[var(--fp-text-secondary)] hover:bg-[var(--fp-bg-hover)] hover:text-[var(--fp-text-primary)] transition-colors"
            >
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </header>

        {/* ── KPI Strip ─────────────────────────────── */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            borderBottom: '1px solid var(--fp-border)',
            flexShrink: 0,
          }}
        >
          {/* Ca */}
          <div className="kpi-card animate-fp-fade-up" style={{ animationDelay: '0.1s' }}>
            <span className="kpi-label">Ca</span>
            <span className="kpi-number text-[var(--fp-text-primary)]">{countCheckedIn}</span>
          </div>
          {/* Live */}
          <div className="kpi-card animate-fp-fade-up" style={{ animationDelay: '0.15s' }}>
            <span className="kpi-label text-[var(--fp-live)]">Live</span>
            <span className="kpi-number text-[var(--fp-live)]">{countLive}</span>
          </div>
          {/* Stale */}
          <div className="kpi-card animate-fp-fade-up" style={{ animationDelay: '0.2s' }}>
            <span className="kpi-label text-[var(--fp-stale)]">Stale</span>
            <span className="kpi-number text-[var(--fp-stale)]">{countStale}</span>
          </div>
          {/* Offline */}
          <div className="kpi-card animate-fp-fade-up" style={{ animationDelay: '0.25s' }}>
            <span className="kpi-label">Off</span>
            <span className="kpi-number text-[var(--fp-offline)]">{countOffline}</span>
          </div>
        </div>

        {/* ── Search + Filter ────────────────────────── */}
        <div
          style={{
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            borderBottom: '1px solid rgba(255,255,255,0.09)',
            flexShrink: 0,
          }}
        >
          {/* Search input */}
          <div style={{ position: 'relative' }}>
            <Search
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#3b82f6',
                pointerEvents: 'none',
                flexShrink: 0,
              }}
              size={16}
              aria-hidden="true"
            />
            <input
              id="search-employees"
              type="text"
              placeholder="Tìm nhân viên..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="fp-input"
              style={{ paddingLeft: 40, paddingRight: searchQuery ? 36 : undefined }}
              aria-label="Tìm kiếm nhân viên"
              autoComplete="off"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa tìm kiếm"
                style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', padding: 3,
                  color: '#6a83a3', display: 'flex', userSelect: 'none',
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Department + Status filters */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <select
              value={selectedDepartment}
              onChange={e => { setSelectedDepartment(e.target.value); setSelectedTeam('ALL'); }}
              className="fp-input"
              aria-label="Lọc theo phòng ban"
            >
              <option value="ALL">Tất cả phòng</option>
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <select
              value={selectedTrackingFilter}
              onChange={e => setSelectedTrackingFilter(e.target.value)}
              className="fp-input"
              aria-label="Lọc theo trạng thái"
            >
              <option value="ALL">Tất cả</option>
              <option value="LIVE">🟢 Live</option>
              <option value="RECENT">🔵 Recent</option>
              <option value="STALE">🟡 Stale</option>
              <option value="OFFLINE">🔴 Offline</option>
            </select>
          </div>

          {/* Active filter chip */}
          {hasActiveFilters && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, color: '#6a83a3' }}>Kết quả:</span>
              <span
                style={{
                  fontSize: 13, fontWeight: 700,
                  padding: '2px 10px', borderRadius: 12,
                  background: 'rgba(59,130,246,0.1)', color: '#60a5fa',
                  border: '1px solid rgba(59,130,246,0.25)',
                }}
              >
                {filteredMarkers.length} / {markerArray.length}
              </span>
              <button
                type="button"
                onClick={() => { setSearchQuery(''); setSelectedDepartment('ALL'); setSelectedTrackingFilter('ALL'); setSelectedTeam('ALL'); }}
                style={{
                  marginLeft: 'auto', fontSize: 13, fontWeight: 600,
                  color: '#6a83a3', background: 'none', border: 'none',
                  cursor: 'pointer', userSelect: 'none', padding: '2px 6px',
                }}
              >
                Xóa lọc
              </button>
            </div>
          )}
        </div>

        {/* ── Employee List ──────────────────────────── */}
        <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
          {/* Attention section */}
          {attentionMarkers.length > 0 && (
            <div>
              <div className="section-header attention">
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={11} aria-hidden="true" />
                  Cần chú ý
                </span>
                <span className="section-badge" style={{ background: 'rgba(249,115,22,0.15)', color: '#f97316', borderColor: 'rgba(249,115,22,0.25)' }}>
                  {attentionMarkers.length}
                </span>
              </div>
              {attentionMarkers.map((m, idx) => (
                <EmployeeRow
                  key={m.userId}
                  m={m}
                  emp={employees.find(e => e.id === m.userId)}
                  isAttention={true}
                  now={now}
                  isSelected={selectedEmployeeId === m.userId}
                  onSelectEmployee={e => setSelectedEmployeeId(e.id)}
                  index={idx}
                />
              ))}
            </div>
          )}

          {/* Active section */}
          <div>
            <div className="section-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Users size={11} aria-hidden="true" />
                Nhân viên
              </span>
              <span className="section-badge">{normalMarkers.length}</span>
            </div>
            {normalMarkers.map((m, idx) => (
              <EmployeeRow
                key={m.userId}
                m={m}
                emp={employees.find(e => e.id === m.userId)}
                isAttention={false}
                now={now}
                isSelected={selectedEmployeeId === m.userId}
                onSelectEmployee={e => setSelectedEmployeeId(e.id)}
                index={attentionMarkers.length + idx}
              />
            ))}
            {filteredMarkers.length === 0 && (
              <EmptyState message={isInitialLoading ? 'Đang tải dữ liệu...' : 'Không tìm thấy nhân viên'} />
            )}
          </div>
        </div>

      </div>

        {/* ════════════════════════════════════════════════════
          MAIN AREA — Hero Map + Overlays
          ════════════════════════════════════════════════════ */}
      <div className="flex-1 relative flex flex-col min-w-0 h-full bg-[var(--fp-bg-base)]">

        {/* Mobile menu button (Only visible on mobile) */}
        {/* Placed at bottom-center so it never overlaps map controls */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000] md:hidden">
          <button
            onClick={() => setMobileListOpen(true)}
            aria-label="Mở danh sách nhân viên"
            className="flex items-center gap-2 px-5 py-3 rounded-full bg-[var(--fp-accent)] text-white font-bold text-sm shadow-[var(--fp-shadow-md)] border border-[var(--fp-accent-border)] active:scale-95 transition-transform"
          >
            <Search size={16} aria-hidden="true" />
            Nhân viên ({markerArray.length})
          </button>
        </div>

        {/* Map */}
        <div className="flex-1 relative w-full h-full z-0">
          <MapComponent
            markers={markers}
            checkins={checkins}
            isInitialLoading={isInitialLoading}
            selectedEmployeeId={selectedEmployee?.id}
          />
        </div>

        {/* ── Activity Feed overlay (Desktop only, positioned above Zoom controls) ── */}
        {isActivityFeedOpen && (
          <div
            className="hidden md:flex absolute bottom-[120px] right-5 w-[360px] z-[1000] flex-col overflow-hidden bg-[var(--fp-bg-panel)]/95 border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-float)] backdrop-blur-md animate-fp-fade-up"
            style={{ animationDelay: '0.1s' }}
            aria-label="Hoạt động gần đây"
          >
            {/* Feed header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                padding: '12px 16px',
                borderBottom: '1px solid rgba(255,255,255,0.09)',
              }}
            >
              <Activity size={15} style={{ color: '#22c55e' }} aria-hidden="true" />
              <span style={{ fontSize: 13, fontWeight: 800, color: '#e8eef8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Hoạt động
              </span>
              {deduplicatedActivities.length > 0 && (
                <span style={{
                  marginLeft: 'auto', fontSize: 11, fontWeight: 700,
                  padding: '1px 7px', borderRadius: 10,
                  background: 'rgba(34,197,94,0.12)', color: '#22c55e',
                  border: '1px solid rgba(34,197,94,0.25)',
                }}>
                  {deduplicatedActivities.length}
                </span>
              )}
              <button
                onClick={() => setIsActivityFeedOpen(false)}
                aria-label="Đóng hoạt động"
                className="ml-2 p-1 rounded-md text-[var(--fp-text-muted)] hover:bg-[var(--fp-bg-hover)] hover:text-[var(--fp-text-primary)] transition-colors"
              >
                <X size={14} />
              </button>
            </div>

          {/* Feed items */}
          <div style={{ maxHeight: 350, overflowY: 'auto' }}>
            {deduplicatedActivities.length > 0 ? deduplicatedActivities.slice(0, 15).map(act => (
              <div key={act.id} className="activity-item">
                <StatusDot status={
                  act.type === 'START_SHIFT' ? 'LIVE'
                  : act.type === 'END_SHIFT' ? 'OFFLINE'
                  : 'RECENT'
                } />
                <div style={{ flex: 1, minWidth: 0 }}>
                  {/* Employee name */}
                  <p style={{ fontSize: 14, fontWeight: 700, color: '#e8eef8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.3 }}>
                    {act.userName}
                  </p>
                  {/* Event */}
                  <p style={{ fontSize: 13, color: '#9db0cc', lineHeight: 1.3 }}>
                    {act.type === 'CHECK_IN' && (
                      <>
                        <span style={{ color: '#60a5fa' }}>Check-in</span>
                        {act.hasPhoto && (
                          <button
                            onClick={e => { e.stopPropagation(); setSelectedCheckinId(act.id); }}
                            aria-label="Xem ảnh check-in"
                            style={{
                              marginLeft: 6, display: 'inline-flex', alignItems: 'center', gap: 3,
                              color: '#60a5fa', background: 'none', border: 'none', cursor: 'pointer',
                              fontSize: 12, padding: 0, userSelect: 'none',
                            }}
                          >
                            <Camera size={12} aria-hidden="true" />
                            Ảnh
                          </button>
                        )}
                      </>
                    )}
                    {act.type === 'START_SHIFT' && <span style={{ color: '#22c55e' }}>Bắt đầu ca</span>}
                    {act.type === 'END_SHIFT'   && <span style={{ color: '#6a83a3' }}>Kết thúc ca</span>}
                  </p>
                </div>
                {/* Timestamp */}
                <p style={{ fontSize: 12, color: '#6a83a3', flexShrink: 0, fontVariantNumeric: 'tabular-nums', lineHeight: 1.3 }}>
                  {new Date(act.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            )) : (
              <div style={{ padding: '24px 16px', textAlign: 'center' }}>
                <p style={{ fontSize: 13, color: '#6a83a3' }}>Chưa có hoạt động.</p>
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════
          Employee Detail Drawer (right slide-over)
          ════════════════════════════════════════════════════ */}
      <div
        style={{
          position: 'absolute',
          top: 0, right: 0,
          height: '100%',
          width: '100%',
          maxWidth: 420,
          zIndex: 2000,
          background: 'var(--fp-bg-panel)',
          borderLeft: '1px solid var(--fp-border)',
          boxShadow: 'var(--fp-shadow-lg)',
          transform: selectedEmployeeId ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.3s ease-in-out',
        }}
      >
        <EmployeeDetailModal
          employee={selectedEmployee}
          open={!!selectedEmployeeId}
          onClose={() => setSelectedEmployeeId(null)}
        />
      </div>

      {/* ── Modals ──────────────────────────────────── */}
      <CheckinPhotoModal
        checkinId={selectedCheckinId}
        open={!!selectedCheckinId}
        onClose={() => setSelectedCheckinId(null)}
      />
    </div>
  );
}
