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

  // Scroll to map on mobile when an employee is selected
  useEffect(() => {
    if (selectedEmployeeId && window.innerWidth < 1024) {
      document.getElementById('dashboard-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [selectedEmployeeId]);

  return (
    <div id="dashboard-scroll" className="w-full h-[calc(100vh-64px)] p-4 overflow-y-auto lg:overflow-hidden bg-[var(--fp-bg-base)]">
      <div className="flex flex-col lg:grid lg:grid-cols-[320px_1fr_320px] lg:auto-rows-min lg:grid-rows-[min-content_1fr_300px] gap-4 min-h-full lg:h-full">
        
        {/* AI Insights (Top Left) */}
        <div className="order-3 lg:order-none lg:col-start-1 lg:col-span-1 lg:row-start-1 lg:row-span-1 rounded-2xl bg-gradient-to-br from-[var(--fp-bg-hover)] to-[var(--fp-bg-panel)] border border-[var(--fp-accent-border)] shadow-[var(--fp-shadow-sm)] px-5 py-4 flex flex-col justify-center animate-fp-fade-up" style={{ animationDelay: '0.1s' }}>
           <h3 className="text-[var(--fp-accent)] font-bold text-sm mb-1.5 flex items-center gap-1.5">✨ Trợ lý AI</h3>
           <p className="text-xs text-[var(--fp-text-secondary)] leading-relaxed">
             {attentionMarkers.length > 0 ? `Có ${attentionMarkers.length} nhân sự cần lưu ý. Hệ thống đang theo dõi sát sao.` : 'Hệ thống hoạt động ổn định. Tất cả bình thường.'}
           </p>
        </div>

        {/* KPIs (Top Center & Right) */}
        <div className="order-2 lg:order-none lg:col-start-2 lg:col-span-2 lg:row-start-1 lg:row-span-1 rounded-2xl bg-[var(--fp-bg-panel)] shadow-[var(--fp-shadow-sm)] border border-[var(--fp-border)] overflow-hidden flex items-center p-2 animate-fp-fade-up">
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
        <div className="order-4 lg:order-none lg:col-start-1 lg:col-span-1 lg:row-start-2 lg:row-span-2 rounded-2xl overflow-hidden border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-[var(--fp-shadow-md)] relative animate-fp-fade-up flex flex-col h-[400px] lg:h-auto" style={{ animationDelay: '0.2s' }}>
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
        <div className="order-1 lg:order-none lg:col-start-2 lg:col-span-1 lg:row-start-2 lg:row-span-2 rounded-2xl overflow-hidden border border-[var(--fp-border)] shadow-[var(--fp-shadow-md)] relative animate-fp-fade-up h-[50vh] sm:h-[400px] lg:h-auto shrink-0" style={{ animationDelay: '0.3s' }}>
          <MapComponent
            markers={markers}
            checkins={checkins}
            isInitialLoading={isInitialLoading}
            selectedEmployeeId={selectedEmployee?.id}
          />
        </div>

        {/* Activity Feed (Right Top) */}
        <div className="order-5 lg:order-none lg:col-start-3 lg:col-span-1 lg:row-start-2 lg:row-span-1 rounded-2xl overflow-hidden border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-[var(--fp-shadow-md)] relative animate-fp-fade-up flex flex-col h-[400px] lg:h-auto" style={{ animationDelay: '0.4s' }}>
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
        <div className="order-6 lg:order-none lg:col-start-3 lg:col-span-1 lg:row-start-3 lg:row-span-1 relative animate-fp-fade-up shadow-[var(--fp-shadow-md)] rounded-2xl" style={{ animationDelay: '0.5s' }}>
          <BentoChart data={[]} />
        </div>

      </div>

      {/* Slide Over / Modals */}
      {/* Slide Over / Modals */}
      <div
        className={`fixed lg:absolute z-[5000] lg:z-[2000] bg-[var(--fp-bg-panel)] shadow-[0_-10px_40px_rgba(0,0,0,0.2)] lg:shadow-[var(--fp-shadow-lg)] transition-transform duration-300 ease-in-out flex flex-col border-[var(--fp-border)]
          lg:top-0 lg:bottom-0 lg:h-full lg:border-l lg:border-t-0 lg:max-w-[420px] lg:w-full lg:right-0 lg:left-auto
          bottom-0 left-0 w-full h-[45vh] border-t rounded-t-3xl
          ${selectedEmployeeId ? 'translate-y-0 lg:translate-x-0' : 'translate-y-full lg:translate-y-0 lg:translate-x-full'}
        `}
      >
        {/* Mobile drag handle indicator */}
        <div className="w-full flex justify-center py-2 lg:hidden shrink-0 bg-[var(--fp-bg-panel)] rounded-t-3xl border-b border-[var(--fp-border)]">
          <div className="w-12 h-1.5 bg-slate-300 rounded-full"></div>
        </div>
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
    </div>
  );
}