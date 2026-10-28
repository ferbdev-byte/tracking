'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';
import { gpsDisplayStart, isGpsDisplayWindow } from '../lib/shiftPrivacy';

import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useRealtimeTracking, EmployeeDetail, LocationData } from '../hooks/useRealtimeTracking';
import { useState, useEffect, useMemo, useCallback, memo, useRef } from 'react';
import { Search, X, Users, MapPin, Filter, RefreshCw, Activity } from 'lucide-react';
import { useTrackingPrivacyClock } from '../hooks/useTrackingPrivacyClock';
import { useGSAP, animateStagger } from '../lib/motion';
const CheckinPhotoModal = dynamic(() => import('../components/CheckinPhotoModal'), { ssr: false });
const EmployeeDetailModal = dynamic(() => import('../components/EmployeeDetailModal'), { ssr: false });

// Component hiển thị mốc cập nhật gần nhất và nút làm mới (đã memo để tránh re-render thừa)
const LastUpdateBar = memo(function LastUpdateBar({
  lastUpdatedAt,
  onRefresh,
  loading = false,
}: {
  lastUpdatedAt: number;
  onRefresh: () => void;
  loading?: boolean;
}) {
  const timeText = useMemo(() => {
    return new Date(lastUpdatedAt).toLocaleTimeString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }, [lastUpdatedAt]);

  return (
    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] text-[11px] text-[var(--fp-text-muted)] shrink-0 shadow-sm">
      <span className="tabular-nums font-medium whitespace-nowrap">Cập nhật lúc {timeText}</span>
      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        title="Làm mới dữ liệu"
        aria-label="Làm mới dữ liệu"
        className="p-1 rounded-md hover:bg-[var(--fp-bg-panel)] hover:text-[var(--fp-text-primary)] text-[var(--fp-text-muted)] transition-all active:scale-90 disabled:opacity-50"
      >
        <RefreshCw size={11} className={loading ? 'animate-spin text-[var(--fp-accent)]' : ''} />
      </button>
    </div>
  );
});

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

// Dynamic import — MapLibre Dashboard (client-only)
const MapLibreDashboard = dynamic(() => import('../components/map/MapLibreDashboard'), {
  ssr: false,
  loading: () => (
    <div className="map-loading">
      <div
        className="w-10 h-10 rounded-lg animate-fp-spin-slow"
        style={{ border: '2px solid var(--fp-border-strong)', borderTopColor: 'var(--fp-accent)' }}
      />
      <span style={{ color: 'var(--fp-text-muted)', fontSize: '13px', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
        Loading MapLibre…
      </span>
    </div>
  ),
});

const DashboardAnalyticsSection = dynamic(() => import('../components/dashboard/DashboardAnalyticsSection'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[160px] rounded-2xl bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] animate-pulse flex items-center justify-center text-[var(--fp-text-muted)] text-xs">
      Đang tải số liệu phân tích…
    </div>
  ),
});

const NetworkTerrainHero = dynamic(() => import('../components/dashboard/NetworkTerrainHero'), {
  ssr: false,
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
import { KpiStrip, type KpiCategory } from '../components/dashboard/KpiStrip';
import { EmployeeList } from '../components/dashboard/EmployeeList';
import {
  getUnifiedEmployeeStatus,
  isEmployeeNeedsAttention,
  matchesUnifiedFilter,
} from '../lib/trackingStatusUtils';

import { ActivityFeed } from '../components/dashboard/ActivityFeed';
import { LocationGroupList } from '../components/dashboard/LocationGroupList';
import { AlertAssistant } from '../components/dashboard/AlertAssistant';
import { findGeofenceForPoint } from '../lib/geoUtils';

function createFallbackMarker(emp: EmployeeDetail, nowMs: number = Date.now()): LocationData {
  const unified = getUnifiedEmployeeStatus(emp, nowMs);
  const rawEmp = emp as unknown as Record<string, unknown>;
  const rawDeviceTime = typeof rawEmp.deviceTime === 'string' ? rawEmp.deviceTime : '';
  const rawLastSeen = typeof rawEmp.lastSeen === 'string' ? rawEmp.lastSeen : '';
  const deviceTime = emp.lastKnownLocation?.timestamp || rawDeviceTime || rawLastSeen || '';
  return {
    userId: emp.id,
    userName: emp.fullName || emp.name || emp.username || emp.id,
    latitude: emp.lastKnownLocation?.latitude ?? 0,
    longitude: emp.lastKnownLocation?.longitude ?? 0,
    deviceTime: deviceTime,
    status: emp.shift?.status || emp.status || 'NOT_STARTED',
    trackingStatus: unified.trackingStatus,
    trackingStatusLabel: unified.statusLabel,
    isLocationStale: unified.isAttention,
    department: emp.department || null,
    team: emp.team || null,
    accuracy: null,
    speed: null,
    heading: null,
  };
}

/* ════════════════════════════════════════════════════════
   DASHBOARD PAGE
   Layout:
     [Sidebar] | [Left Panel 340px] | [Map hero, flex-1]
   Mobile: Left panel slides over map
   ════════════════════════════════════════════════════════ */
export default function DashboardPage() {
  const {
    markers, employees, checkins, activities, geofences = [],
    dashboardStats, loading, isLoaded, error, connectionStatus,
    lastUpdatedAt, refetch,
  } = useRealtimeTracking();

  const now = useTrackingPrivacyClock(60_000);
  const searchParams = useSearchParams();

  // Map engine feature flag: URL param > localStorage > NEXT_PUBLIC_MAP_ENGINE > default leaflet
  const [mapEngine, setMapEngine] = useState<'leaflet' | 'maplibre'>('leaflet');

  useEffect(() => {
    // 1. Query parameter ?map=maplibre | leaflet (always synchronizes to localStorage so ?map=leaflet can reset)
    const queryMap = searchParams?.get('map')?.toLowerCase();
    if (queryMap === 'maplibre' || queryMap === 'leaflet') {
      setMapEngine(queryMap);
      try {
        localStorage.setItem('fp_map_engine', queryMap);
      } catch {}
      return;
    }

    // 2. localStorage
    try {
      const storedEngine = localStorage.getItem('fp_map_engine')?.toLowerCase();
      if (storedEngine === 'maplibre' || storedEngine === 'leaflet') {
        setMapEngine(storedEngine);
        return;
      }
    } catch {}

    // 3. NEXT_PUBLIC_MAP_ENGINE (build-time environment variable)
    const envEngine = process.env.NEXT_PUBLIC_MAP_ENGINE?.toLowerCase();
    if (envEngine === 'maplibre' || envEngine === 'leaflet') {
      setMapEngine(envEngine);
      return;
    }

    // 4. Default: leaflet
    setMapEngine('leaflet');
  }, [searchParams]);

  const handleSwitchMapEngine = useCallback((target: 'leaflet' | 'maplibre') => {
    setMapEngine(target);
    try {
      localStorage.setItem('fp_map_engine', target);
    } catch {}
  }, []);

  const showEngineSwitcher = useMemo(() => {
    const hasQuery = Boolean(searchParams?.get('map'));
    const isDev = process.env.NODE_ENV !== 'production';
    return hasQuery || isDev;
  }, [searchParams]);

  const [selectedCheckinId, setSelectedCheckinId]   = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [mobileListOpen, setMobileListOpen]         = useState(false);
  // Activity panel open/closed state with new localStorage key (default open)
  const [isActivityFeedOpen, setIsActivityFeedOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem('fp.dashboard.activityPanel.v2');
      if (saved !== null) {
        return JSON.parse(saved);
      }
    } catch {
      // Safe fallback
    }
    return true;
  });

  // Toggle Activity Panel handler (with localStorage + map resize invalidation)
  const handleToggleActivityFeed = useCallback(() => {
    setIsActivityFeedOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fp.dashboard.activityPanel.v2', JSON.stringify(next));
      } catch {
        // Safe fallback
      }
      return next;
    });
    window.dispatchEvent(new Event('resize'));
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 220);
  }, []);

  const handleCloseActivityFeed = useCallback(() => {
    setIsActivityFeedOpen(false);
    try {
      localStorage.setItem('fp.dashboard.activityPanel.v2', JSON.stringify(false));
    } catch {
      // Safe fallback
    }
    window.dispatchEvent(new Event('resize'));
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 220);
  }, []);

  // View tab: Danh sách hoặc Theo điểm
  const [sidebarTab, setSidebarTab]                 = useState<'LIST' | 'LOCATION'>('LIST');

  // KPI hover state to link with 3D banner scene
  const [hoveredKpi, setHoveredKpi]                 = useState<KpiCategory | null>(null);

  // Filters — business logic
  const [selectedDepartment,    setSelectedDepartment]    = useState<string>('ALL');
  const [selectedTeam,          setSelectedTeam]          = useState<string>('ALL');
  const [selectedTrackingFilter, setSelectedTrackingFilter] = useState<string>('ALL');
  const [selectedPointFilter,   setSelectedPointFilter]   = useState<string>('ALL');
  const [selectedStatusFilter,  setSelectedStatusFilter]  = useState<string>('ALL');
  const [searchQuery,           setSearchQuery]           = useState('');

  // Listen for navbar toggle
  useEffect(() => {
    const handleToggle = () => handleToggleActivityFeed();
    window.addEventListener('toggle-activity-feed', handleToggle);
    return () => window.removeEventListener('toggle-activity-feed', handleToggle);
  }, [handleToggleActivityFeed]);

  // Listen for employee selection from notification center
  useEffect(() => {
    const handleSelectEmployee = (e: Event) => {
      const customEvent = e as CustomEvent<{ id: string }>;
      if (customEvent.detail?.id && isGpsDisplayWindow(Date.now())) {
        setSelectedEmployeeId(customEvent.detail.id);
      }
    };
    window.addEventListener('select-dashboard-employee', handleSelectEmployee);
    return () => window.removeEventListener('select-dashboard-employee', handleSelectEmployee);
  }, []);

  const isInitialLoading = !isLoaded || (loading && Object.keys(markers).length === 0);
  const liveMarkers = useMemo<Record<string, LocationData>>(() => isGpsDisplayWindow(now) ? markers : {}, [markers, now]);
  const markerArray      = useMemo(() => Object.values(markers), [markers]);
  const privacyMapCheckins = useMemo(() => {
    if (!isGpsDisplayWindow(now)) return [];
    return checkins.filter((item: any) => {
      const time = Date.parse(item.deviceTime || item.timestamp || '');
      return !!liveMarkers[item.userId] && time >= gpsDisplayStart(now) && time <= now;
    });
  }, [checkins, liveMarkers, now]);

  const handleSelectEmployee = useCallback((id: string) => {
    if (!isGpsDisplayWindow(Date.now())) return;
    setSelectedEmployeeId(id);
  }, []);

  const handleSelectCheckin = useCallback((id: string) => {
    setSelectedCheckinId(id);
  }, []);

  useEffect(() => {
    if (!isGpsDisplayWindow(now)) {
      setSelectedEmployeeId(null);
      setSelectedCheckinId(null);
    }
  }, [now]);

  const deduplicatedActivities = useMemo(() => {
    if (!activities) return [];
    const result: typeof activities = [];
    for (const act of activities) {
      const last = result[result.length - 1];
      if (last && last.userId === act.userId && last.type === act.type) {
        continue;
      }
      const privateActivity = { ...act, latitude: undefined, longitude: undefined, lat: undefined, lng: undefined };
      result.push(isGpsDisplayWindow(now) ? act : privateActivity);
    }
    return result;
  }, [activities, now]);

  const departments = useMemo(() => {
    const s = new Set<string>();
    employees.forEach(e => { if (e.department) s.add(e.department); });
    return Array.from(s).sort();
  }, [employees]);

  // Index latest checkin for point filtering
  const employeeLocationMap = useMemo(() => {
    const map = new Map<string, string>();
    const latestCheckinMap = new Map<
      string,
      { id?: string; deviceTime?: string; latitude?: number; longitude?: number }
    >();
    for (const chk of checkins) {
      const existing = latestCheckinMap.get(chk.userId);
      if (!existing || new Date(chk.deviceTime || 0).getTime() > new Date(existing.deviceTime || 0).getTime()) {
        latestCheckinMap.set(chk.userId, chk);
      }
    }
    employees.forEach(emp => {
      const chk = latestCheckinMap.get(emp.id);
      const lat = chk?.latitude ?? emp.checkinLocation?.latitude ?? emp.lastKnownLocation?.latitude;
      const lng = chk?.longitude ?? emp.checkinLocation?.longitude ?? emp.lastKnownLocation?.longitude;
      if (lat != null && lng != null) {
        const gf = findGeofenceForPoint(lat, lng, geofences);
        map.set(emp.id, gf ? gf.id : 'OTHER');
      } else {
        map.set(emp.id, 'OTHER');
      }
    });
    return map;
  }, [checkins, employees, geofences]);

  const ATTENTION_MS = 15 * 60 * 1_000;

  const baseMarkerList = useMemo(() => {
    if (selectedTrackingFilter !== 'ALL' || selectedStatusFilter === 'OFFLINE') {
      return employees.map(emp => markers[emp.id] || createFallbackMarker(emp, now));
    }
    return markerArray;
  }, [selectedTrackingFilter, selectedStatusFilter, employees, markers, markerArray, now]);

  const filteredMarkers = useMemo(() => {
    if (!isGpsDisplayWindow(now)) return [];
    const q = searchQuery.toLowerCase().trim();
    return baseMarkerList.filter(m => {
      const emp = employees.find(e => e.id === m.userId);
      if (q) {
        const name = (emp?.fullName || emp?.name || m.userName || '').toLowerCase();
        const code = (emp?.employeeCode || '').toLowerCase();
        const id   = (m.userId || '').toLowerCase();
        if (!name.includes(q) && !code.includes(q) && !id.includes(q)) return false;
      }
      const dept = m.department || emp?.department;
      if (selectedDepartment !== 'ALL' && dept !== selectedDepartment) return false;
      const team = m.team || emp?.team;
      if (selectedTeam !== 'ALL'       && team !== selectedTeam)             return false;
      if (selectedTrackingFilter !== 'ALL') {
        if (!matchesUnifiedFilter(emp || m, selectedTrackingFilter, now)) return false;
      }
      if (selectedStatusFilter !== 'ALL') {
        if (selectedStatusFilter === 'WORKING') {
          const isWorkingStatus = m.status === 'WORKING' || m.status === 'BACKGROUND' || m.status === 'ONLINE';
          const empIsWorking = emp?.shift?.status === 'WORKING' || Boolean(emp?.allowTrackingWithoutShift) || Boolean(m.allowTrackingWithoutShift);
          if (!isWorkingStatus && !empIsWorking) return false;
        }
        if (selectedStatusFilter === 'ENDED' && m.status !== 'ENDED') return false;
        if (selectedStatusFilter === 'OFFLINE') {
          const unified = getUnifiedEmployeeStatus(emp || m, now);
          if (unified.category !== 'OFFLINE') return false;
        }
        if (selectedStatusFilter === 'ATTENTION') {
          if (!isEmployeeNeedsAttention(emp || m, now)) return false;
        }
      }
      if (selectedPointFilter !== 'ALL') {
        const pt = employeeLocationMap.get(m.userId) || 'OTHER';
        if (pt !== selectedPointFilter) return false;
      }
      return true;
    });
  }, [baseMarkerList, selectedDepartment, selectedTeam, selectedTrackingFilter, selectedStatusFilter, selectedPointFilter, searchQuery, employees, employeeLocationMap, now]);

  const selectedEmployee = useMemo(
    () => employees.find(e => e.id === selectedEmployeeId) ?? null,
    [employees, selectedEmployeeId]
  );

  const { attentionMarkers, normalMarkers } = useMemo(() => {
    const attention = filteredMarkers.filter(m => {
      const emp = employees.find(e => e.id === m.userId);
      return isEmployeeNeedsAttention(emp || m, now);
    });
    const normal = filteredMarkers.filter(m => !attention.includes(m));
    return { attentionMarkers: attention, normalMarkers: normal };
  }, [filteredMarkers, employees, now]);

  // Thống nhất 100% định nghĩa trạng thái giữa các ô số liệu và danh sách nhân viên
  const { countCheckedIn, countLive, countStale, countOffline } = useMemo(() => {
    let checkedIn = 0;
    let live = 0;
    let stale = 0;
    let offline = 0;
    for (const emp of employees) {
      const s = getUnifiedEmployeeStatus(emp, now);
      if (s.isWorking) checkedIn++;
      if (s.category === 'LIVE') live++;
      else if (s.category === 'STALE') stale++;
      else offline++;
    }
    return { countCheckedIn: checkedIn, countLive: live, countStale: stale, countOffline: offline };
  }, [employees, now]);

  const hasActiveFilters = searchQuery || selectedDepartment !== 'ALL' || selectedTrackingFilter !== 'ALL' || selectedPointFilter !== 'ALL' || selectedStatusFilter !== 'ALL';

  const computeCountWithout = useCallback(
    (key: 'search' | 'dept' | 'status' | 'point' | 'tracking') => {
      const q = key === 'search' ? '' : searchQuery.toLowerCase().trim();
      const deptF = key === 'dept' ? 'ALL' : selectedDepartment;
      const statusF = key === 'status' ? 'ALL' : selectedStatusFilter;
      const pointF = key === 'point' ? 'ALL' : selectedPointFilter;
      const trackF = key === 'tracking' ? 'ALL' : selectedTrackingFilter;

      let list = markerArray;
      if (trackF !== 'ALL' || statusF === 'OFFLINE') {
        list = employees.map((emp) => markers[emp.id] || createFallbackMarker(emp, now));
      }

      return list.filter((m) => {
        const emp = employees.find((e) => e.id === m.userId);
        if (q) {
          const name = (emp?.fullName || emp?.name || m.userName || '').toLowerCase();
          const code = (emp?.employeeCode || '').toLowerCase();
          const id = (m.userId || '').toLowerCase();
          if (!name.includes(q) && !code.includes(q) && !id.includes(q)) return false;
        }
        const dept = m.department || emp?.department;
        if (deptF !== 'ALL' && dept !== deptF) return false;
        const team = m.team || emp?.team;
        if (selectedTeam !== 'ALL' && team !== selectedTeam) return false;
        if (trackF !== 'ALL') {
          if (!matchesUnifiedFilter(emp || m, trackF, now)) return false;
        }
        if (statusF !== 'ALL') {
          if (statusF === 'WORKING' && m.status !== 'WORKING') return false;
          if (statusF === 'ENDED' && m.status !== 'ENDED') return false;
          if (statusF === 'OFFLINE') {
            const unified = getUnifiedEmployeeStatus(emp || m, now);
            if (unified.category !== 'OFFLINE') return false;
          }
          if (statusF === 'ATTENTION') {
            if (!isEmployeeNeedsAttention(emp || m, now)) return false;
          }
        }
        if (pointF !== 'ALL') {
          const pt = employeeLocationMap.get(m.userId) || 'OTHER';
          if (pt !== pointF) return false;
        }
        return true;
      }).length;
    },
    [
      searchQuery,
      selectedDepartment,
      selectedStatusFilter,
      selectedPointFilter,
      selectedTrackingFilter,
      selectedTeam,
      markerArray,
      employees,
      markers,
      now,
      employeeLocationMap,
    ]
  );

  const filterSuggestions = useMemo(() => {
    const list: Array<{
      filterKey: string;
      label: string;
      gainCount?: number;
      onRemove: () => void;
    }> = [];

    if (searchQuery) {
      list.push({
        filterKey: 'searchQuery',
        label: `Từ khóa "${searchQuery}"`,
        gainCount: computeCountWithout('search'),
        onRemove: () => setSearchQuery(''),
      });
    }

    if (selectedDepartment !== 'ALL') {
      list.push({
        filterKey: 'dept',
        label: `Phòng ${selectedDepartment}`,
        gainCount: computeCountWithout('dept'),
        onRemove: () => setSelectedDepartment('ALL'),
      });
    }

    if (selectedStatusFilter !== 'ALL') {
      const statusLabel =
        selectedStatusFilter === 'WORKING'
          ? 'Đang hoạt động / Trong ca'
          : selectedStatusFilter === 'OFFLINE'
          ? 'Mất kết nối'
          : selectedStatusFilter === 'ATTENTION'
          ? 'Cần chú ý'
          : selectedStatusFilter;

      list.push({
        filterKey: 'status',
        label: `Trạng thái: ${statusLabel}`,
        gainCount: computeCountWithout('status'),
        onRemove: () => setSelectedStatusFilter('ALL'),
      });
    }

    if (selectedPointFilter !== 'ALL') {
      list.push({
        filterKey: 'point',
        label: `Vị trí: ${selectedPointFilter}`,
        gainCount: computeCountWithout('point'),
        onRemove: () => setSelectedPointFilter('ALL'),
      });
    }

    if (selectedTrackingFilter !== 'ALL') {
      list.push({
        filterKey: 'tracking',
        label: `Theo dõi: ${selectedTrackingFilter}`,
        gainCount: computeCountWithout('tracking'),
        onRemove: () => setSelectedTrackingFilter('ALL'),
      });
    }

    return list;
  }, [
    searchQuery,
    selectedDepartment,
    selectedStatusFilter,
    selectedPointFilter,
    selectedTrackingFilter,
    computeCountWithout,
  ]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedDepartment('ALL');
    setSelectedStatusFilter('ALL');
    setSelectedPointFilter('ALL');
    setSelectedTrackingFilter('ALL');
  }, []);

  // Scroll to map on mobile when an employee is selected
  useEffect(() => {
    if (selectedEmployeeId && window.innerWidth < 1024) {
      document.getElementById('dashboard-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [selectedEmployeeId]);

  const dashboardGridRef = useRef<HTMLDivElement>(null);
  const motionScope = useRef<HTMLDivElement>(null);
  useSurfaceMotion(motionScope, !loading, 'dashboard');
  const hasAnimatedDashboardRef = useRef<boolean>(false);

  useGSAP(() => {
    if (!hasAnimatedDashboardRef.current && dashboardGridRef.current) {
      hasAnimatedDashboardRef.current = true;
      animateStagger('.dashboard-panel', { duration: 0.35 }, 0.05);
    }
  }, { scope: dashboardGridRef });

  return (
    <div ref={motionScope} data-fp-motion-scope id="dashboard-scroll" className="w-full h-full min-h-0 overflow-y-auto lg:overflow-hidden bg-[var(--fp-bg-base)] flex flex-col">
      <div className="fp-mission-heading">
        <div><span className="fp-eyebrow">OPERATIONS / 01</span><h1>Nhịp làm việc.<br className="sm:hidden" /> Trong tầm mắt.</h1><p>Theo dõi đội ngũ, ca làm và hoạt động thực địa.</p></div>
        <div className="fp-mission-summary"><span className="fp-signal-dot" /><span><strong>{countLive}</strong> GPS trực tuyến</span><span className="fp-summary-divider" /><span><strong>{countCheckedIn}</strong> đang vào ca</span></div>
      </div>
      {/* 3D Mini Network Terrain Hero Banner (shrink-0, 32px khi thu gọn, 104px khi mở) */}
      <NetworkTerrainHero
        countCheckedIn={countCheckedIn}
        countLive={countLive}
        countStale={countStale}
        countOffline={countOffline}
        hoveredKpi={hoveredKpi}
      />

      {/* Main Content Area: flex-1 min-h-0 flex flex-col overflow-visible lg:overflow-hidden p-3 sm:p-3.5 gap-3 */}
      <div className="flex-1 min-h-0 p-3 sm:p-3.5 flex flex-col gap-3 overflow-visible lg:overflow-hidden">
        {/* KPI & AI Assistant Row: Natural height (shrink-0) */}
        <div className="shrink-0 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-3 items-stretch">
          {/* AI Assistant Smart Alerts (Top Left) */}
          <AlertAssistant
            employees={employees}
            markers={markers}
            checkins={privacyMapCheckins}
            geofences={geofences}
            onSelectEmployee={handleSelectEmployee}
            loading={isInitialLoading}
          />

          {/* KPIs (Top Center & Right) */}
          <div className="dashboard-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
            <div className="flex-1 min-w-0">
              <KpiStrip
                countCheckedIn={countCheckedIn}
                countLive={countLive}
                countStale={countStale}
                countOffline={countOffline}
                currentFilter={selectedTrackingFilter}
                onFilterChange={setSelectedTrackingFilter}
                hoveredKpi={hoveredKpi}
                onHoverKpi={setHoveredKpi}
                loading={isInitialLoading}
              />
            </div>
            <div className="flex items-center justify-end shrink-0 self-center gap-2">
              {/* Feature flag engine toggle (Leaflet vs MapLibre) - Chỉ hiện khi có ?map= hoặc môi trường DEV */}
              {showEngineSwitcher && (
                <div
                  className="flex items-center gap-0.5 p-0.5 rounded-xl bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] text-[11px] shrink-0 shadow-sm"
                  role="group"
                  aria-label="Chọn engine bản đồ"
                >
                  <button
                    type="button"
                    onClick={() => handleSwitchMapEngine('leaflet')}
                    aria-pressed={mapEngine === 'leaflet'}
                    title="Bản đồ mặc định (Leaflet)"
                    className={`px-2 py-0.5 rounded-lg font-semibold text-[11px] transition-all ${
                      mapEngine === 'leaflet'
                        ? 'bg-[var(--fp-accent)] text-white shadow-xs'
                        : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
                    }`}
                  >
                    Leaflet
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchMapEngine('maplibre')}
                    aria-pressed={mapEngine === 'maplibre'}
                    title="Bản đồ Vector (MapLibre Beta)"
                    className={`px-2 py-0.5 rounded-lg font-semibold text-[11px] transition-all ${
                      mapEngine === 'maplibre'
                        ? 'bg-[var(--fp-accent)] text-white shadow-xs'
                        : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
                    }`}
                  >
                    MapLibre
                  </button>
                </div>
              )}

              {/* Nút bật/tắt Panel Hoạt động */}
              <button
                type="button"
                onClick={handleToggleActivityFeed}
                aria-pressed={isActivityFeedOpen}
                aria-label={isActivityFeedOpen ? 'Đóng hoạt động' : 'Mở hoạt động'}
                title={isActivityFeedOpen ? 'Đóng panel hoạt động' : 'Mở panel hoạt động'}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold shrink-0 shadow-sm transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-[var(--fp-accent)]/50 ${
                  isActivityFeedOpen
                    ? 'bg-[var(--fp-accent)]/15 text-[var(--fp-accent)] border-[var(--fp-accent)]/30 font-bold'
                    : 'bg-[var(--fp-bg-elevated)] hover:bg-[var(--fp-bg-panel)] text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] border-[var(--fp-border)]'
                }`}
              >
                <Activity size={12} className={isActivityFeedOpen ? 'text-[var(--fp-accent)]' : ''} aria-hidden="true" />
                <span className="whitespace-nowrap">Hoạt động</span>
                {deduplicatedActivities.length > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums font-bold ${
                      isActivityFeedOpen
                        ? 'bg-[var(--fp-accent)]/20 text-[var(--fp-accent)]'
                        : 'bg-white/10 text-[var(--fp-text-muted)]'
                    }`}
                  >
                    {deduplicatedActivities.length}
                  </span>
                )}
              </button>

              <LastUpdateBar
                lastUpdatedAt={lastUpdatedAt}
                onRefresh={refetch}
                loading={loading}
              />
            </div>
          </div>
        </div>

        {/* Main Map / Employee List / Activity Bento: flex-1 + min-height: 0 to consume remaining space */}
        {/* Main Map / Employee List / Activity Bento: flex-1 + min-height: 0 to consume remaining space */}
        <div
          ref={dashboardGridRef}
          className={`flex-1 min-h-0 grid grid-cols-1 gap-3 transition-all duration-200 ${
            isActivityFeedOpen ? 'lg:grid-cols-[320px_1fr_320px]' : 'lg:grid-cols-[320px_1fr]'
          }`}
        >
          {/* Main Map (Center on Desktop, Top on Mobile) */}
          <div className="order-1 lg:order-2 rounded-2xl overflow-hidden border border-[var(--fp-border)] shadow-[var(--fp-shadow-md)] relative h-[380px] sm:h-[460px] lg:h-full min-h-[300px] lg:min-h-0 shrink-0">
            {mapEngine === 'maplibre' ? (
              <MapLibreDashboard
                markers={liveMarkers}
                checkins={privacyMapCheckins}
                geofences={geofences}
                isInitialLoading={isInitialLoading}
                selectedEmployeeId={selectedEmployee?.id}
                onSwitchToLeaflet={() => handleSwitchMapEngine('leaflet')}
              />
            ) : (
              <MapComponent
                markers={liveMarkers}
                checkins={privacyMapCheckins}
                geofences={geofences}
                isInitialLoading={isInitialLoading}
                selectedEmployeeId={selectedEmployee?.id}
              />
            )}
            {!isGpsDisplayWindow(now) && <div role="status" className="absolute bottom-5 left-4 right-4 z-[1000] rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] px-4 py-3 text-center text-sm text-[var(--fp-text-primary)] shadow-sm">
              Định vị đang tạm dừng để bảo vệ quyền riêng tư.
            </div>}
          </div>

          {/* Employee List / Location Groups (Left Sidebar on Desktop, Middle on Mobile) */}
          <div className="dashboard-panel order-2 lg:order-1 rounded-2xl overflow-hidden border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-[var(--fp-shadow-md)] relative flex flex-col h-[420px] lg:h-full min-h-0">
            <div className="p-3 border-b border-[var(--fp-border)] shrink-0 flex flex-col gap-2.5 bg-[var(--fp-bg-panel)]">
              {/* Tab Switcher: Danh sách vs Theo điểm */}
              <div className="flex bg-[var(--fp-bg-elevated)] p-1 rounded-xl border border-[var(--fp-border)] gap-1">
                <button
                  type="button"
                  onClick={() => setSidebarTab('LIST')}
                  className={`flex-1 py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    sidebarTab === 'LIST'
                      ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                      : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
                  }`}
                >
                  <Users size={13} />
                  Danh sách ({filteredMarkers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('LOCATION')}
                  className={`flex-1 py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    sidebarTab === 'LOCATION'
                      ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                      : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
                  }`}
                >
                  <MapPin size={13} />
                  Theo điểm
                </button>
              </div>

              {/* Search input */}
              <div className="relative w-full">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)] shrink-0" size={13} />
                <input 
                  className="w-full bg-[var(--fp-bg-elevated)] text-[var(--fp-text-primary)] border border-[var(--fp-border)] rounded-lg pl-8 pr-7 py-1.5 text-xs focus:outline-none focus:border-[var(--fp-accent)] transition-colors placeholder:text-[var(--fp-text-muted)]" 
                  placeholder="Tìm theo tên, mã NV hoặc ID..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] p-0.5"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Filter Dropdowns: Theo điểm & Theo trạng thái */}
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <select
                  value={selectedPointFilter}
                  onChange={e => setSelectedPointFilter(e.target.value)}
                  className="w-full bg-[var(--fp-bg-elevated)] text-[var(--fp-text-primary)] border border-[var(--fp-border)] rounded-lg px-2 py-1 text-[11px] focus:outline-none focus:border-[var(--fp-accent)] truncate"
                  title="Lọc theo điểm"
                >
                  <option value="ALL">📍 Tất cả điểm</option>
                  {geofences.map(gf => (
                    <option key={gf.id} value={gf.id}>
                      📍 {gf.name}
                    </option>
                  ))}
                  <option value="OTHER">📍 Khác (ngoài điểm)</option>
                </select>

                <select
                  value={selectedStatusFilter}
                  onChange={e => setSelectedStatusFilter(e.target.value)}
                  className="w-full bg-[var(--fp-bg-elevated)] text-[var(--fp-text-primary)] border border-[var(--fp-border)] rounded-lg px-2 py-1 text-[11px] focus:outline-none focus:border-[var(--fp-accent)] truncate"
                  title="Lọc theo trạng thái"
                >
                  <option value="ALL">⚡ Tất cả trạng thái</option>
                  <option value="WORKING">🟢 Đang hoạt động / Trong ca</option>
                  <option value="ENDED">⚪ Đã kết thúc ca</option>
                  <option value="OFFLINE">⚫ Mất kết nối</option>
                  <option value="ATTENTION">⚠️ Cần chú ý</option>
                </select>
              </div>
            </div>

            {/* List Content */}
            <div className="flex-1 min-h-0 relative">
              {sidebarTab === 'LIST' ? (
                <EmployeeList
                  attentionMarkers={attentionMarkers}
                  normalMarkers={normalMarkers}
                  filteredMarkers={filteredMarkers}
                  employees={employees}
                  now={now}
                  selectedEmployeeId={selectedEmployeeId}
                  setSelectedEmployeeId={handleSelectEmployee}
                  isInitialLoading={isInitialLoading}
                  hasActiveFilters={!!hasActiveFilters}
                  filterSuggestions={filterSuggestions}
                  onResetFilters={handleResetFilters}
                  onRefresh={refetch}
                />
              ) : (
                <LocationGroupList
                  employees={employees}
                  checkins={checkins}
                  geofences={geofences}
                  selectedEmployeeId={selectedEmployeeId}
                  setSelectedEmployeeId={handleSelectEmployee}
                  searchQuery={searchQuery}
                  selectedPointFilter={selectedPointFilter}
                  selectedStatusFilter={selectedStatusFilter}
                  isInitialLoading={isInitialLoading}
                />
              )}
            </div>
          </div>

          {/* Activity Feed (Right Column on Desktop, Bottom on Mobile): occupies full height when open */}
          {isActivityFeedOpen && (
            <div className="order-3 lg:order-3 flex flex-col h-[420px] lg:h-full min-h-0 transition-all duration-200 ease-out animate-fp-fade-up">
              <div className="dashboard-panel flex-1 h-full min-h-0 rounded-2xl overflow-hidden border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] shadow-[var(--fp-shadow-md)] relative flex flex-col">
                <div className="flex-1 min-h-0 relative feed-container-bento">
                  <ActivityFeed
                    isOpen={isActivityFeedOpen}
                    onClose={handleCloseActivityFeed}
                    activities={deduplicatedActivities}
                    onSelectCheckin={handleSelectCheckin}
                    employees={employees}
                    geofences={geofences}
                    onSelectEmployee={handleSelectEmployee}
                    isLoading={isInitialLoading}
                  />
                </div>
              </div>
            </div>
          )}
        </div>


      </div>

      {/* Slide Over / Modals */}
      {/* Slide Over / Modals */}
      <div
        className={`fixed lg:absolute z-[5000] lg:z-[2000] bg-[var(--fp-bg-panel)] shadow-[0_-10px_40px_rgba(0,0,0,0.2)] lg:shadow-[var(--fp-shadow-lg)] transition-[transform,visibility] duration-300 ease-in-out flex flex-col border-[var(--fp-border)]
          lg:top-0 lg:bottom-0 lg:h-full lg:border-l lg:border-t-0 lg:max-w-[420px] lg:w-full lg:right-0 lg:left-auto
          bottom-0 left-0 w-full h-[45vh] border-t rounded-t-3xl
          ${selectedEmployeeId ? 'translate-y-0 lg:translate-x-0 pointer-events-auto visible delay-0' : 'translate-y-full lg:translate-y-0 lg:translate-x-full pointer-events-none invisible delay-300 lg:visible lg:delay-0'}
        `}
      >
        {/* Mobile drag handle indicator */}
        <div className="w-full flex justify-center py-2 lg:hidden shrink-0 bg-[var(--fp-bg-panel)] rounded-t-3xl border-b border-[var(--fp-border)]">
          <div className="w-12 h-1.5 bg-slate-300 rounded-full"></div>
        </div>
        <EmployeeDetailModal
          employee={selectedEmployee}
          open={!!selectedEmployeeId && isGpsDisplayWindow(now)}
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
