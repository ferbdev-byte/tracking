'use client';

import dynamic from 'next/dynamic';
import { useRealtimeTracking, EmployeeDetail } from '../hooks/useRealtimeTracking';
import { useState, useEffect, useMemo, memo } from 'react';
import { Search, X } from 'lucide-react';
const CheckinPhotoModal = dynamic(() => import('../components/CheckinPhotoModal'), { ssr: false });
const EmployeeDetailModal = dynamic(() => import('../components/EmployeeDetailModal'), { ssr: false });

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

import {
  getLastSeenText,
  getTrackingBadge,
  StatusDot,
  EmployeeAvatar,
  EmployeeRow,
  ConnectionPill,
  EmptyState,
} from '../components/dashboard/DashboardUI';
import { KpiStrip } from '../components/dashboard/KpiStrip';
import { EmployeeList } from '../components/dashboard/EmployeeList';
import { ActivityFeed } from '../components/dashboard/ActivityFeed';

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
        if (selectedTrackingFilter === 'CHECKED_IN' && m.status !== 'WORKING') return false;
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
            <h1 className="text-[28px] font-black text-[var(--fp-text-primary)] tracking-tight leading-[1.2] m-0">
              Bản đồ hoạt động
            </h1>
            <p className="text-sm text-[var(--fp-text-secondary)] mt-1 leading-relaxed">
              {new Date().toLocaleDateString('vi-VN', { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
          </div>

          <div className="flex items-center gap-2 mt-0.5">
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
        <KpiStrip
          countCheckedIn={countCheckedIn}
          countLive={countLive}
          countStale={countStale}
          countOffline={countOffline}
          currentFilter={selectedTrackingFilter}
          onFilterChange={setSelectedTrackingFilter}
        />

        {/* ── Search + Filter ────────────────────────── */}
        <div className="p-4 flex flex-col gap-3 border-b border-white/10 shrink-0">
          {/* Search input */}
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-500 pointer-events-none shrink-0"
              size={16}
              aria-hidden="true"
            />
            <input
              id="search-employees"
              type="text"
              placeholder="Tìm nhân viên..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="fp-input !pl-10 !pr-9"
              aria-label="Tìm kiếm nhân viên"
              autoComplete="off"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-transparent border-none cursor-pointer p-1 text-slate-400 flex select-none hover:text-slate-300 transition-colors"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Department + Status filters */}
          <div className="grid grid-cols-2 gap-2">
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
              <option value="LIVE">🟢 Trực tuyến</option>
              <option value="RECENT">🔵 Gần đây</option>
              <option value="STALE">🟡 Trễ tín hiệu</option>
              <option value="OFFLINE">🔴 Ngoại tuyến</option>
            </select>
          </div>

          {/* Active filter chip */}
          {hasActiveFilters && (
            <div className="flex items-center gap-2">
              <span className="text-[13px] text-slate-400">Kết quả:</span>
              <span className="text-[13px] font-bold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/25">
                {filteredMarkers.length} / {markerArray.length}
              </span>
              <button
                type="button"
                onClick={() => { setSearchQuery(''); setSelectedDepartment('ALL'); setSelectedTrackingFilter('ALL'); setSelectedTeam('ALL'); }}
                className="ml-auto text-[13px] font-semibold text-slate-400 bg-transparent border-none cursor-pointer select-none px-1.5 py-0.5 hover:text-slate-300 transition-colors"
              >
                Xóa lọc
              </button>
            </div>
          )}
        </div>

        {/* ── Employee List ──────────────────────────── */}
        <EmployeeList
          attentionMarkers={attentionMarkers}
          normalMarkers={normalMarkers}
          filteredMarkers={filteredMarkers}
          employees={employees}
          now={now}
          selectedEmployeeId={selectedEmployeeId}
          setSelectedEmployeeId={setSelectedEmployeeId}
          isInitialLoading={isInitialLoading}
        />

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
        <ActivityFeed
          isOpen={isActivityFeedOpen}
          onClose={() => setIsActivityFeedOpen(false)}
          activities={deduplicatedActivities}
          onSelectCheckin={setSelectedCheckinId}
        />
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
