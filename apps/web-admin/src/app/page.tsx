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
import { BentoChart } from '../components/dashboard/BentoChart';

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
  const [showLockModal, setShowLockModal]           = useState(false);

  // [NEW ALERT & LOCK]
  useEffect(() => {
    // Show initial alert
    setTimeout(() => {
      setShowLockModal(true);
    }, 500);

    // Block any actions (clicks on buttons, inputs, links)
    const handleCaptureClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // Allow clicking the modal dismiss button
      if (target.closest('#dismiss-lock-btn')) return;

      if (target.closest('button, a, input, select, textarea')) {
        e.stopPropagation();
        e.preventDefault();
        setShowLockModal(true);
      }
    };

    document.addEventListener('click', handleCaptureClick, true);
    return () => {
      document.removeEventListener('click', handleCaptureClick, true);
    };
  }, []);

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
    <div className="w-full h-[calc(100vh-64px)] p-4 overflow-y-auto lg:overflow-hidden bg-[var(--fp-bg-base)]">
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr_320px] auto-rows-min lg:grid-rows-[min-content_1fr_300px] gap-4 min-h-full lg:h-full">
        
        {/* AI Insights (Top Left) */}
        <div className="lg:col-start-1 lg:col-span-1 lg:row-start-1 lg:row-span-1 rounded-2xl bg-gradient-to-br from-[var(--fp-bg-hover)] to-[var(--fp-bg-panel)] border border-[var(--fp-accent-border)] shadow-[var(--fp-shadow-sm)] px-5 py-4 flex flex-col justify-center animate-fp-fade-up" style={{ animationDelay: '0.1s' }}>
           <h3 className="text-[var(--fp-accent)] font-bold text-sm mb-1.5 flex items-center gap-1.5">✨ Trợ lý AI</h3>
           <p className="text-xs text-[var(--fp-text-secondary)] leading-relaxed">
             {attentionMarkers.length > 0 ? `Có ${attentionMarkers.length} nhân sự cần lưu ý. Hệ thống đang theo dõi sát sao.` : 'Hệ thống hoạt động ổn định. Tất cả bình thường.'}
           </p>
        </div>

        {/* KPIs (Top Center & Right) */}
        <div className="lg:col-start-2 lg:col-span-2 lg:row-start-1 lg:row-span-1 rounded-2xl bg-[var(--fp-bg-panel)] shadow-[var(--fp-shadow-sm)] border border-[var(--fp-border)] overflow-hidden flex items-center p-2 animate-fp-fade-up">
           <KpiStrip
             countCheckedIn={countCheckedIn}
             countLive={countLive}
             countStale={countStale}
             countOffline={countOffline}
             currentFilter={selectedTrackingFilter}
             onFilterChange={setSelectedTrackingFilter}
           />
        </div>
        
        {/* Employee List (Left Sidebar) */}
        <div className="lg:col-start-1 lg:col-span-1 lg:row-start-2 lg:row-span-2 rounded-2xl overflow-hidden border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-[var(--fp-shadow-md)] relative animate-fp-fade-up flex flex-col h-[400px] lg:h-auto" style={{ animationDelay: '0.2s' }}>
          <div className="p-4 border-b border-[var(--fp-border)] shrink-0 flex flex-col gap-3">
             <h3 className="font-bold text-[var(--fp-text-primary)] text-sm flex items-center gap-2">
                <Search size={16} className="text-blue-500" />
                Quản lý nhân sự
             </h3>
             <div className="relative w-full">
               <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)] shrink-0" size={14} />
               <input 
                 className="w-full bg-[var(--fp-bg-elevated)] text-[var(--fp-text-primary)] border border-[var(--fp-border)] rounded-lg pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-blue-500 transition-colors" 
                 placeholder="Tìm tên hoặc ID..."
                 value={searchQuery}
                 onChange={e => setSearchQuery(e.target.value)}
               />
             </div>
          </div>
          <div className="flex-1 min-h-0 relative">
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
        </div>

        {/* Main Map (Center) */}
        <div className="lg:col-start-2 lg:col-span-1 lg:row-start-2 lg:row-span-2 rounded-2xl overflow-hidden border border-[var(--fp-border)] shadow-[var(--fp-shadow-md)] relative animate-fp-fade-up h-[400px] lg:h-auto" style={{ animationDelay: '0.3s' }}>
          <MapComponent
            markers={markers}
            checkins={checkins}
            isInitialLoading={isInitialLoading}
            selectedEmployeeId={selectedEmployee?.id}
          />
        </div>

        {/* Activity Feed (Right Top) */}
        <div className="lg:col-start-3 lg:col-span-1 lg:row-start-2 lg:row-span-1 rounded-2xl overflow-hidden border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-[var(--fp-shadow-md)] relative animate-fp-fade-up flex flex-col h-[400px] lg:h-auto" style={{ animationDelay: '0.4s' }}>
          <div className="flex-1 min-h-0 relative feed-container-bento">
            <ActivityFeed
              isOpen={true}
              onClose={() => {}}
              activities={deduplicatedActivities}
              onSelectCheckin={setSelectedCheckinId}
            />
          </div>
        </div>

        {/* Chart (Right Bottom) */}
        <div className="lg:col-start-3 lg:col-span-1 lg:row-start-3 lg:row-span-1 relative animate-fp-fade-up shadow-[var(--fp-shadow-md)] rounded-2xl" style={{ animationDelay: '0.5s' }}>
          <BentoChart data={[]} />
        </div>

      </div>

      {/* Slide Over / Modals */}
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

      <CheckinPhotoModal
        checkinId={selectedCheckinId}
        open={!!selectedCheckinId}
        onClose={() => setSelectedCheckinId(null)}
      />

      {/* GPS Lock Custom Modal */}
      {showLockModal && (
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fp-fade-in" 
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-2xl shadow-2xl p-6 max-w-sm w-full text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4 text-red-500">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-[var(--fp-text-primary)] mb-2">Tracking Paused</h3>
            <p className="text-[var(--fp-text-secondary)] text-sm mb-6 leading-relaxed">
              This device has reached the current GPS tracking limit. Tracking has been temporarily paused. <br/><br/>
              <span className="text-[var(--fp-text-muted)] text-xs">(Thao tác trên trang web đã bị khóa tạm thời)</span>
            </p>
            <button
              id="dismiss-lock-btn"
              onClick={() => setShowLockModal(false)}
              className="w-full bg-[var(--fp-accent)] text-white font-bold py-3 px-4 rounded-xl hover:opacity-90 active:scale-95 transition-all"
            >
              OK, tôi đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}