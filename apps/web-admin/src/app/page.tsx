'use client';
import { useSurfaceMotion } from '@/hooks/useSurfaceMotion';
import { gpsDisplayStart, isGpsDisplayWindow, nextGpsBoundary } from '../lib/shiftPrivacy';
import { CLOCK_SKEW_MS } from '../lib/trackingPresence';

import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRealtimeTracking, EmployeeDetail, LocationData } from '../hooks/useRealtimeTracking';
import { useState, useEffect, useMemo, useCallback, memo, useRef } from 'react';
import { Search, X, Users, MapPin, RefreshCw, Activity } from '@/icons';
import { useTrackingPrivacyClock } from '../hooks/useTrackingPrivacyClock';
import { useGSAP, animateStagger } from '../lib/motion';
import { getUserInfo } from '../lib/auth';
import { Chip } from '../components/calm/Chip';
import { StateBlock } from '../components/calm/StateBlock';
import { CalmPortal } from '../components/calm/dashboard/CalmPortal';
import {
  ACTIVITY_PANEL_STORAGE_KEY,
  STATUS_FILTER_OPTIONS,
  isForbiddenTrackingError,
  matchesWorkingFilter,
  toggleActivityTab,
  type DashboardTab,
} from '../components/calm/dashboard/dashboardLogic';
import '../components/calm/dashboard/calm-dashboard.css';
const CheckinPhotoModal = dynamic(() => import('../components/CheckinPhotoModal'), { ssr: false });
const EmployeeDetailModal = dynamic(() => import('../components/EmployeeDetailModal'), { ssr: false });

// DB-006 · pill "Cập nhật lúc HH:MM:SS" + nút "Làm mới dữ liệu" (đầu panel trái)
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
    <div className="calm-db-panel-meta">
      <Chip tone="mute" title="Cập nhật theo REST 15 s và mọi sự kiện socket">
        <span className="calm-amt">Cập nhật lúc {timeText}</span>
      </Chip>
      <span style={{ flex: 1 }} />
      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        title="Làm mới dữ liệu"
        aria-label="Làm mới dữ liệu"
        className="calm-icon-btn"
      >
        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
      </button>
    </div>
  );
});

function MapLoading({ text }: { text: string }) {
  return (
    <div className="calm-map-loading">
      <div className="calm-map-loading-ring animate-fp-spin-slow" aria-hidden="true" />
      <span className="calm-map-loading-text">{text}</span>
    </div>
  );
}

// Dynamic import — Map is client-only (Leaflet)
const MapComponent = dynamic(() => import('../components/Map'), {
  ssr: false,
  loading: () => <MapLoading text="Loading Map…" />,
});

// Dynamic import — MapLibre Dashboard (client-only)
const MapLibreDashboard = dynamic(() => import('../components/map/MapLibreDashboard'), {
  ssr: false,
  loading: () => <MapLoading text="Loading MapLibre…" />,
});

const NetworkTerrainHero = dynamic(() => import('../components/dashboard/NetworkTerrainHero'), {
  ssr: false,
});

/* ────────────────────────────────────────────────────────
   Utility helpers — NO business logic changes
   ──────────────────────────────────────────────────────── */

import { KpiStrip, kpiTileName, type KpiCategory } from '../components/dashboard/KpiStrip';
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
   DASHBOARD PAGE (Calm Enterprise · mảng 02)
   Layout desktop (≥1024): hero → KPI → [panel trái 340 | bản đồ + Trợ lý cảnh báo]
   Mobile: hero → bản đồ → KPI → panel (3 tab) → Trợ lý cảnh báo (cuộn trong #dashboard-scroll)
   ════════════════════════════════════════════════════════ */
export default function DashboardPage() {
  // ACCOUNTANT không có Bảng điều khiển (DECISIONS-2026-11-03 §2): đăng nhập / logo / URL `/` → Kế toán
  const router = useRouter();
  useEffect(() => { if (getUserInfo()?.role === 'ACCOUNTANT') router.replace('/accounting'); }, [router]);

  const {
    markers, employees, checkins, activities, geofences = [],
    loading, isLoaded, error,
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

  // Vai trò người xem (chỉ để nêu trong trạng thái "Không có quyền" khi máy chủ trả 403)
  const [viewerRole, setViewerRole] = useState<string | null>(null);
  useEffect(() => { setViewerRole(getUserInfo()?.role ?? null); }, []);

  // DB-090/091/012 · tab panel trái: Danh sách (mặc định) / Theo điểm / Hoạt động
  const [sidebarTab, setSidebarTab] = useState<DashboardTab>('LIST');

  // DB-012 · chuyển tab Hoạt động = bật/tắt panel cũ: vẫn lưu fp.dashboard.activityPanel.v2 và phát `resize`
  const selectTab = useCallback((next: DashboardTab) => {
    setSidebarTab((prev) => {
      if (prev === 'FEED' || next === 'FEED') {
        try {
          localStorage.setItem(ACTIVITY_PANEL_STORAGE_KEY, JSON.stringify(next === 'FEED'));
        } catch {
          // Safe fallback
        }
        window.dispatchEvent(new Event('resize'));
        setTimeout(() => {
          window.dispatchEvent(new Event('resize'));
        }, 220);
      }
      return next;
    });
  }, []);

  const handleToggleActivityFeed = useCallback(() => {
    setSidebarTab((prev) => {
      const next = toggleActivityTab(prev);
      try {
        localStorage.setItem(ACTIVITY_PANEL_STORAGE_KEY, JSON.stringify(next === 'FEED'));
      } catch {
        // Safe fallback
      }
      window.dispatchEvent(new Event('resize'));
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 220);
      return next;
    });
  }, []);

  // KPI hover state to link with 3D banner scene
  const [hoveredKpi, setHoveredKpi]                 = useState<KpiCategory | null>(null);

  // Filters — business logic
  const [selectedDepartment,    setSelectedDepartment]    = useState<string>('ALL');
  const [selectedTeam]                                    = useState<string>('ALL');
  const [selectedTrackingFilter, setSelectedTrackingFilter] = useState<string>('ALL');
  const [selectedPointFilter,   setSelectedPointFilter]   = useState<string>('ALL');
  const [selectedStatusFilter,  setSelectedStatusFilter]  = useState<string>('ALL');
  const [searchQuery,           setSearchQuery]           = useState('');

  // DB-013 · listener sự kiện window `toggle-activity-feed` (không có nơi phát — giữ nguyên)
  useEffect(() => {
    const handleToggle = () => handleToggleActivityFeed();
    window.addEventListener('toggle-activity-feed', handleToggle);
    return () => window.removeEventListener('toggle-activity-feed', handleToggle);
  }, [handleToggleActivityFeed]);

  // DB-014 · mở drawer từ bảng lệnh / ngăn thông báo (sự kiện window), chỉ trong cửa sổ GPS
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
      return !!liveMarkers[item.userId] && time >= gpsDisplayStart(now) && time <= now + CLOCK_SKEW_MS;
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

  const baseMarkerList = useMemo(() => {
    // Người chưa vào ca hoặc đã kết thúc ca không có điểm GPS đang hiển thị: các bộ lọc này phải lấy cả danh sách nhân viên
    if (selectedTrackingFilter !== 'ALL' || selectedStatusFilter === 'OFFLINE' || selectedStatusFilter === 'ENDED') {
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
        if (selectedStatusFilter === 'WORKING' && !matchesWorkingFilter(m.status, emp?.shift?.status, emp?.allowTrackingWithoutShift || m.allowTrackingWithoutShift)) return false;
        if (selectedStatusFilter === 'ENDED' && (emp?.shift?.status || m.status) !== 'ENDED') return false;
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

  // "Nhịp GPS hôm nay": tín hiệu mới nhất và người mất tín hiệu lâu nhất (chỉ tính khi đang trong khung giờ GPS).
  const gpsPulse = useMemo(() => {
    const inWindow = isGpsDisplayWindow(now);
    let latest: { name: string; t: number } | null = null;
    let stalest: { id: string; name: string; t: number } | null = null;
    if (inWindow) {
      for (const emp of employees) {
        const t = Date.parse(markers[emp.id]?.deviceTime || '');
        if (!Number.isFinite(t) || t > now + CLOCK_SKEW_MS) continue;
        const name = emp.fullName || emp.name || emp.username;
        if (!latest || t > latest.t) latest = { name, t };
        if (getUnifiedEmployeeStatus(emp, now).category === 'STALE' && (!stalest || t < stalest.t)) stalest = { id: emp.id, name, t };
      }
    }
    return { inWindow, nextBoundary: nextGpsBoundary(now), now, latest, stalest };
  }, [employees, markers, now]);

  const hasActiveFilters = searchQuery || selectedDepartment !== 'ALL' || selectedTrackingFilter !== 'ALL' || selectedPointFilter !== 'ALL' || selectedStatusFilter !== 'ALL';

  const computeCountWithout = useCallback(
    (key: 'search' | 'dept' | 'status' | 'point' | 'tracking') => {
      const q = key === 'search' ? '' : searchQuery.toLowerCase().trim();
      const deptF = key === 'dept' ? 'ALL' : selectedDepartment;
      const statusF = key === 'status' ? 'ALL' : selectedStatusFilter;
      const pointF = key === 'point' ? 'ALL' : selectedPointFilter;
      const trackF = key === 'tracking' ? 'ALL' : selectedTrackingFilter;

      let list = markerArray;
      if (trackF !== 'ALL' || statusF === 'OFFLINE' || statusF === 'ENDED') {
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
          if (statusF === 'WORKING' && !matchesWorkingFilter(m.status, emp?.shift?.status, emp?.allowTrackingWithoutShift || m.allowTrackingWithoutShift)) return false;
          if (statusF === 'ENDED' && (emp?.shift?.status || m.status) !== 'ENDED') return false;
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
          : selectedStatusFilter === 'ENDED'
          ? 'Đã kết thúc ca'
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
        label: `Vị trí: ${selectedPointFilter === 'OTHER' ? 'Khác (ngoài điểm)' : geofences.find((gf) => gf.id === selectedPointFilter)?.name || selectedPointFilter}`,
        gainCount: computeCountWithout('point'),
        onRemove: () => setSelectedPointFilter('ALL'),
      });
    }

    if (selectedTrackingFilter !== 'ALL') {
      list.push({
        filterKey: 'tracking',
        label: `Theo dõi: ${kpiTileName(selectedTrackingFilter) || selectedTrackingFilter}`,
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
    geofences,
  ]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedDepartment('ALL');
    setSelectedStatusFilter('ALL');
    setSelectedPointFilter('ALL');
    setSelectedTrackingFilter('ALL');
  }, []);

  // DB-015 · Scroll to map on mobile when an employee is selected
  useEffect(() => {
    if (selectedEmployeeId && window.innerWidth < 1024) {
      document.getElementById('dashboard-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [selectedEmployeeId]);

  // DB-220 · Esc đóng drawer nhân viên (bổ sung theo chuẩn Drawer Calm; X vẫn đóng như hôm nay)
  useEffect(() => {
    if (!selectedEmployeeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedEmployeeId(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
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

  // DB-C11 · chỉ khi máy chủ trả 403 (ACCOUNTANT…) mới nêu "Không có quyền"; 200 rỗng vẫn là trạng thái rỗng
  const isForbidden = isForbiddenTrackingError(error) && employees.length === 0;
  const inGpsWindow = isGpsDisplayWindow(now);
  const drawerOpen = !!selectedEmployeeId && inGpsWindow;

  return (
    <div ref={motionScope} data-fp-motion-scope id="dashboard-scroll" className="calm-db">
      {/* DB-HERO · banner 3D thành một hàng, mặc định gọn (fp_hero_collapsed giữ nguyên) */}
      <NetworkTerrainHero
        countCheckedIn={countCheckedIn}
        countLive={countLive}
        countStale={countStale}
        countOffline={countOffline}
        hoveredKpi={hoveredKpi}
        pulse={isForbidden ? undefined : gpsPulse}
        onSelectEmployee={handleSelectEmployee}
      />

      {isForbidden ? (
        <StateBlock
          kind="forbidden"
          className="calm-db-forbidden"
          title="Không có quyền xem bảng điều khiển"
          role={viewerRole}
          message={`Vai trò ${viewerRole ?? 'hiện tại'} không được xem bảng điều khiển: máy chủ từ chối (403) dữ liệu nhân viên và theo dõi trực tiếp.`}
          actionLabel="Đi tới Công & Lương"
          actionHref="/timesheets"
        />
      ) : (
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
      )}

      {/* Hàng chính: panel trái + cột phải (bản đồ, Trợ lý cảnh báo). Mobile: display:contents + order */}
      <div ref={dashboardGridRef} className="calm-db-main">
        {/* DB-LIST · panel trái 3 tab */}
        <section className="dashboard-panel calm-card calm-db-panel" aria-label="Danh sách nhân viên">
          <div className="calm-db-panel-head">
            <LastUpdateBar
              lastUpdatedAt={lastUpdatedAt}
              onRefresh={refetch}
              loading={loading}
            />

            {/* Tab Switcher: Danh sách / Theo điểm / Hoạt động */}
            <div className="calm-tabs calm-tabs--fit" role="tablist" aria-label="Chế độ xem danh sách">
              <button
                type="button"
                role="tab"
                id="calm-db-tab-list"
                aria-selected={sidebarTab === 'LIST'}
                aria-controls="calm-db-tabpanel"
                onClick={() => selectTab('LIST')}
              >
                <Users size={14} aria-hidden="true" />
                Danh sách ({filteredMarkers.length})
              </button>
              <button
                type="button"
                role="tab"
                id="calm-db-tab-location"
                aria-selected={sidebarTab === 'LOCATION'}
                aria-controls="calm-db-tabpanel"
                onClick={() => selectTab('LOCATION')}
              >
                <MapPin size={14} aria-hidden="true" />
                Theo điểm
              </button>
              <button
                type="button"
                role="tab"
                id="calm-db-tab-feed"
                aria-selected={sidebarTab === 'FEED'}
                aria-controls="calm-db-tabpanel"
                aria-label={`Hoạt động, ${deduplicatedActivities.length} mục`}
                onClick={() => selectTab('FEED')}
              >
                <Activity size={14} aria-hidden="true" />
                Hoạt động
                {deduplicatedActivities.length > 0 && (
                  <Chip tone="mute" aria-hidden="true">{deduplicatedActivities.length}</Chip>
                )}
              </button>
            </div>

            {/* DB-092…095 · tìm kiếm + bộ lọc dùng chung tab Danh sách / Theo điểm */}
            {sidebarTab !== 'FEED' && (
              <div className="calm-db-filters">
                <div className="calm-db-search">
                  <label className="calm-sr-only" htmlFor="calm-db-search">Tìm kiếm</label>
                  <Search
                    size={14}
                    aria-hidden="true"
                    style={{ position: 'absolute', left: 10, top: 11, color: 'var(--calm-ink-subtle)', pointerEvents: 'none' }}
                  />
                  <input
                    id="calm-db-search"
                    type="search"
                    className="calm-input"
                    style={{ paddingLeft: 30 }}
                    placeholder="Tìm theo tên, mã NV hoặc ID..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Xóa tìm kiếm"
                      className="calm-icon-btn calm-icon-btn--ghost calm-db-search-clear"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="calm-db-filter-row">
                  <div>
                    <label className="calm-label" htmlFor="calm-db-point">Lọc theo điểm</label>
                    <select
                      id="calm-db-point"
                      value={selectedPointFilter}
                      onChange={e => setSelectedPointFilter(e.target.value)}
                      className="calm-input"
                      title="Lọc theo điểm"
                    >
                      <option value="ALL">Tất cả điểm</option>
                      {geofences.map(gf => (
                        <option key={gf.id} value={gf.id}>
                          {gf.name}
                        </option>
                      ))}
                      <option value="OTHER">Khác (ngoài điểm)</option>
                    </select>
                  </div>

                  <div>
                    <label className="calm-label" htmlFor="calm-db-status">Lọc theo trạng thái</label>
                    <select
                      id="calm-db-status"
                      value={selectedStatusFilter}
                      onChange={e => setSelectedStatusFilter(e.target.value)}
                      className="calm-input"
                      title="Lọc theo trạng thái"
                    >
                      {STATUS_FILTER_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Tab Content */}
          <div
            id="calm-db-tabpanel"
            role="tabpanel"
            aria-labelledby={sidebarTab === 'LIST' ? 'calm-db-tab-list' : sidebarTab === 'LOCATION' ? 'calm-db-tab-location' : 'calm-db-tab-feed'}
            className="calm-db-panel-body"
          >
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
            ) : sidebarTab === 'LOCATION' ? (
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
            ) : (
              <ActivityFeed
                isOpen={sidebarTab === 'FEED'}
                activities={deduplicatedActivities}
                onSelectCheckin={handleSelectCheckin}
                employees={employees}
                geofences={geofences}
                onSelectEmployee={handleSelectEmployee}
                isLoading={isInitialLoading}
              />
            )}
          </div>
        </section>

        {/* Cột phải: bản đồ + Trợ lý cảnh báo */}
        <div className="calm-db-right">
          {/* DB-MAP · Leaflet mặc định / MapLibre theo cờ — bên trong giữ nguyên */}
          <section className="dashboard-panel calm-card calm-db-map-card" aria-label="Bản đồ trực tiếp">
            <div className="calm-db-map-engine">
              {mapEngine === 'maplibre' ? (
                <MapLibreDashboard
                  markers={liveMarkers}
                  checkins={privacyMapCheckins}
                  geofences={geofences}
                  isInitialLoading={isInitialLoading}
                  selectedEmployeeId={selectedEmployee?.id}
                  onSelectEmployee={handleSelectEmployee}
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
            </div>
            {/* DB-009 · lớp phủ tạm dừng định vị ngoài cửa sổ GPS */}
            {!inGpsWindow && (
              <div role="status" className="calm-db-privacy">
                Định vị đang tạm dừng để bảo vệ quyền riêng tư.
              </div>
            )}
            {/* DB-011 · nhóm nút chọn engine: chỉ khi có ?map= hoặc ngoài production */}
            {showEngineSwitcher && (
              <div className="calm-db-engine">
                <span className="calm-small">Leaflet mặc định · MapLibre theo cờ</span>
                <div
                  className="calm-seg"
                  role="group"
                  aria-label="Chọn engine bản đồ"
                  title="Chỉ hiện khi có ?map= hoặc ngoài production"
                >
                  <button
                    type="button"
                    onClick={() => handleSwitchMapEngine('leaflet')}
                    aria-pressed={mapEngine === 'leaflet'}
                    title="Bản đồ mặc định (Leaflet)"
                  >
                    Leaflet
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchMapEngine('maplibre')}
                    aria-pressed={mapEngine === 'maplibre'}
                    title="Bản đồ Vector (MapLibre Beta)"
                  >
                    MapLibre
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* DB-ALERT · Trợ lý cảnh báo (card + modal) */}
          <AlertAssistant
            className="dashboard-panel"
            employees={employees}
            markers={markers}
            checkins={privacyMapCheckins}
            geofences={geofences}
            onSelectEmployee={handleSelectEmployee}
            loading={isInitialLoading}
          />
        </div>
      </div>

      {/* DB-DRW · drawer phải 420 px (≥ lg) / bottom sheet 45 vh (mobile); ra body để nằm trên rail + tab bar */}
      <CalmPortal>
        <div
          className={`fixed z-[5000] bg-[var(--calm-surface)] text-[var(--calm-ink)] transition-[transform,visibility] duration-300 ease-in-out motion-reduce:transition-none flex flex-col
            lg:top-0 lg:bottom-0 lg:h-full lg:border-l lg:border-t-0 lg:border-[var(--calm-line)] lg:max-w-[420px] lg:w-full lg:right-0 lg:left-auto lg:rounded-none lg:shadow-[var(--calm-shadow-drawer)]
            bottom-0 left-0 w-full h-[45vh] border-t border-[var(--calm-line)] rounded-t-2xl shadow-[0_-8px_32px_rgba(18,26,43,0.2)]
            ${drawerOpen ? 'translate-y-0 lg:translate-x-0 pointer-events-auto visible delay-0' : 'translate-y-full lg:translate-y-0 lg:translate-x-full pointer-events-none invisible delay-300 lg:visible lg:delay-0'}
          `}
          aria-hidden={drawerOpen ? undefined : true}
        >
          {/* Mobile drag handle indicator (trang trí) */}
          <div className="calm-drw-sheet-handle lg:hidden" aria-hidden="true" />
          <EmployeeDetailModal
            employee={selectedEmployee}
            open={drawerOpen}
            onClose={() => setSelectedEmployeeId(null)}
          />
        </div>
      </CalmPortal>

      <CheckinPhotoModal
        checkinId={selectedCheckinId}
        open={!!selectedCheckinId}
        onClose={() => setSelectedCheckinId(null)}
      />
    </div>
  );
}
