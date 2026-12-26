'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import Image from 'next/image';
import { authFetch, getToken, getUserInfo } from '../../../lib/auth';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Map as MapIcon, Edit, Upload, Phone, Mail, Briefcase, Building, Camera, Copy } from '@/icons';
import { io, Socket } from 'socket.io-client';
import styles from './RouteWorkspace.module.css';
import { normalizeRoute, splitRoute, routeTimeLabel } from '../../../lib/routeTimeline';
import type { LivePoint } from '../../../lib/liveMotion';
import type { LiveStatus } from '../../../components/map/LiveDotLayer';
import { dayMetrics } from '../../../lib/liveMetrics';
import { LivePersonDayCard, PersonDayCard } from '../../../components/map/TeamMetricsPanel';
import { LocationDataTable } from '../../../components/LocationDataTable';
import { StateBlock } from '../../../components/calm/StateBlock';
import { CalmDialog } from '../../../components/calm/dashboard/CalmDialog';
import '../../../components/calm/dashboard/calm-dashboard.css';
const CheckinPhotoModal = dynamic(() => import('../../../components/CheckinPhotoModal'), { ssr: false });

function MapLoading({ text }: { text: string }) {
  return (
    <div className="calm-map-loading">
      <div className="calm-map-loading-ring animate-fp-spin-slow" aria-hidden="true" />
      <span className="calm-map-loading-text">{text}</span>
    </div>
  );
}

// Dynamically import maps to avoid SSR issues
const HistoryMap = dynamic(() => import('../../../components/HistoryMap'), {
  ssr: false,
  loading: () => <MapLoading text="Loading Map..." />
});

const MapLibreRoute = dynamic(() => import('../../../components/map/MapLibreRoute'), {
  ssr: false,
  loading: () => <MapLoading text="Loading MapLibre..." />
});

import { calculateGpsDistance } from '../../../lib/distance';
import { uploadNetworkLine } from '../../../lib/uploadNetworkLine';
import { accountDisplayName } from '../../../lib/accountName';
import { getDepartments, getTeams, Department, Team } from '../../../lib/organizationApi';
import { ASSIGNABLE_ROLE_OPTIONS, assignableRoleValue, roleHint } from '../../../components/calm/org/accountsLogic';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
import { getTodayDateStringGMT7, addDaysToDateString } from '../../../lib/dateUtils';

/** Giá trị sentinel cho 403 từ /history (DB-C11): hiện StateBlock "Không có quyền" thay thẻ lỗi chung. */
const FORBIDDEN_HISTORY = '__FORBIDDEN_HISTORY__';

export default function EmployeeDetailPage() {
  const [canAssignRole, setCanAssignRole] = useState(false);
  const [viewerRole, setViewerRole] = useState<string | null>(null);
  useEffect(() => {
    const info = getUserInfo();
    setCanAssignRole(info?.role === 'SUPER_ADMIN');
    setViewerRole(info?.role ?? null);
  }, []);
  const params = useParams();
  const router = useRouter();
  const historyRequest = useRef(0);
  const [showGpsDetails, setShowGpsDetails] = useState(false);
  const [employeeOptions, setEmployeeOptions] = useState<any[]>([]);
  const searchParams = useSearchParams();
  const employeeId = params.id as string;
  const initialDate = searchParams.get('date') || getTodayDateStringGMT7();

  const [date, setDate] = useState(initialDate);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [focusedPoint, setFocusedPoint] = useState<{lat: number, lng: number, time?: number} | null>(null);
  const [fitRouteRequest, setFitRouteRequest] = useState(0);
  // B239: points arriving now for this person (today only); the map glides its live dot between them.
  const [livePoints, setLivePoints] = useState<LivePoint[]>([]);
  // When the newest live point arrived here, with its own time: the day card counts silence from it, as the dot does.
  const [liveArrival, setLiveArrival] = useState<{ t: number; wall: number } | null>(null);
  const [liveDotStatus, setLiveDotStatus] = useState<LiveStatus | null>(null);

  // Map engine feature flag: URL param > localStorage > NEXT_PUBLIC_MAP_ENGINE > default leaflet
  const [mapEngine, setMapEngine] = useState<'leaflet' | 'maplibre'>('leaflet');
  // B239: the live dot is drawn on MapLibre only, so a live position shows that map unless the viewer picked Leaflet on this visit.
  const [leafletPicked, setLeafletPicked] = useState(false);
  const shownEngine = livePoints.length > 0 && !leafletPicked ? 'maplibre' : mapEngine;

  useEffect(() => {
    // 1. Query parameter ?map=maplibre | leaflet (always synchronizes to localStorage so ?map=leaflet can reset)
    const queryMap = searchParams.get('map')?.toLowerCase();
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

  const handleSwitchMapEngine = (target: 'leaflet' | 'maplibre') => {
    setMapEngine(target);
    setLeafletPicked(target === 'leaflet');
    try {
      localStorage.setItem('fp_map_engine', target);
    } catch {}
  };

  // GPS Route Replay State
  const [routePoints, setRoutePoints] = useState<[number, number, number, number | null, number | null][]>([]);
  const [routeLoading, setRouteLoading] = useState(true);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeMeta, setRouteMeta] = useState<{ total: number; returned: number; truncated: boolean } | null>(null);

  // Need employee details for the header (name, status)
  const [employeeInfo, setEmployeeInfo] = useState<any>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedCheckinId, setSelectedCheckinId] = useState<string | null>(null);

  // Profile Edit State
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: '', employeeCode: '', phone: '', email: '', position: '', departmentId: '', teamId: '', role: ''
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editError, setEditError] = useState('');

  const openEditModal = () => {
    if (employeeInfo) {
      setEditForm({
        fullName: employeeInfo.fullName || '',
        employeeCode: employeeInfo.employeeCode || '',
        phone: employeeInfo.phone || '',
        email: employeeInfo.email || '',
        position: employeeInfo.position || '',
        departmentId: employeeInfo.departmentId || '',
        teamId: employeeInfo.teamId || '',
        role: assignableRoleValue(employeeInfo.role),
      });
    }
    setAvatarFile(null);
    setEditError('');
    setIsEditing(true);
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    setEditError('');
    try {
      // 1. Update Profile Fields
      const res = await authFetch(`${API_URL}/api/v1/admin/accounts/${employeeId}/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editForm.fullName,
          employeeCode: editForm.employeeCode ? editForm.employeeCode.trim().toUpperCase() : '',
          phone: editForm.phone,
          email: editForm.email,
          position: editForm.position,
          departmentId: editForm.departmentId || null,
          teamId: editForm.teamId || null,
          ...(canAssignRole && editForm.role && editForm.role !== assignableRoleValue(employeeInfo?.role) ? { role: editForm.role } : {}),
        })
      });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Không thể cập nhật hồ sơ');
      }

      let updatedUser = await res.json();

      // 2. Upload Avatar if selected
      if (avatarFile) {
        const formData = new FormData();
        formData.append('avatar', avatarFile);

        // Wait, standard fetch with FormData doesn't use Content-Type header so browser sets multipart boundary
        const token = localStorage.getItem('adminToken');
        const avRes = await fetch(`${API_URL}/api/v1/admin/accounts/${employeeId}/avatar`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`
          },
          body: formData
        });
        if (!avRes.ok) throw new Error('Không thể tải ảnh lên');
        const avData = await avRes.json();
        updatedUser.avatarUrl = avData.avatarUrl;
      }

      setEmployeeInfo({ ...employeeInfo, ...updatedUser, name: updatedUser.fullName || updatedUser.username });
      setIsEditing(false);
    } catch (err: any) {
      setEditError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const fetchHistory = async (targetDate: string) => {
    const request = ++historyRequest.current;
    setFocusedPoint(null); setData(null); setRoutePoints([]); setRouteMeta(null);
    setLoading(true);
    setRouteLoading(true);
    setError(null);
    setRouteError(null);
    try {
      const [historyRes, routeRes] = await Promise.all([
        authFetch(`${API_URL}/api/v1/admin/employees/${employeeId}/history?date=${targetDate}`),
        authFetch(`${API_URL}/api/v1/admin/employees/${employeeId}/route?date=${targetDate}`)
      ]);

      if (request !== historyRequest.current) return;
      if (!historyRes.ok) {
        if (historyRes.status === 404) throw new Error("Không tìm thấy nhân viên");
        if (historyRes.status === 403) throw new Error(FORBIDDEN_HISTORY);
        throw new Error("Không thể tải lịch sử di chuyển");
      }
      const historyData = await historyRes.json();
      if (request !== historyRequest.current) return;
      setData(historyData);

      // Handle Route Replay Data
      if (routeRes.ok) {
        const routeData = await routeRes.json();
        if (request !== historyRequest.current) return;
        setRoutePoints(routeData.points || []);
        setRouteMeta({
          total: routeData.total || 0,
          returned: routeData.returned || 0,
          truncated: !!routeData.truncated
        });
      } else {
        const errJson = await routeRes.json().catch(() => ({}));
        if (request !== historyRequest.current) return;
        setRouteError(errJson.error || 'Không thể tải lộ trình replay');
        setRoutePoints([]);
      }

      // Auto fit bounds on initial load
      setFitRouteRequest(prev => prev + 1);

      if (!employeeInfo || employeeInfo.id !== employeeId) {
        const [accRes, depts, allTeams] = await Promise.all([
          authFetch(`${API_URL}/api/v1/admin/accounts`),
          getDepartments().catch(() => []),
          getTeams().catch(() => []),
        ]);
        if (request !== historyRequest.current) return;
        if (accRes.ok) {
          const accounts = await accRes.json();
          if (request !== historyRequest.current) return;
          setEmployeeOptions(accounts);
          const me = accounts.find((e: any) => e.id === employeeId);
          if (me) setEmployeeInfo(me);
        }
        setDepartments(depts);
        setTeams(allTeams);
      }
    } catch (err: any) {
      if (request === historyRequest.current) setError(err.message);
    } finally {
      if (request === historyRequest.current) { setLoading(false); setRouteLoading(false); }
    }
  };

  useEffect(() => {
    if (employeeId) {
      fetchHistory(date);
    }
    return () => { historyRequest.current++; };
  }, [employeeId, date]);

  // Real-time updates for Employee Detail (socket thứ hai — DB-268 giữ nguyên)
  useEffect(() => {
    const token = getToken();
    const newSocket: Socket = io(API_URL, {
      auth: token ? { token } : undefined,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    // B239 live view, today only. "watch_employee" tells the server (which checks the right to see this person) that the
    // page is open, so the phone sends each point at once; it is repeated because the server forgets after 2 minutes.
    // Asked each time: a page left open past midnight must not take the new day's points into the old day.
    const isToday = () => date === getTodayDateStringGMT7();
    const toLive = (point: any): LivePoint => ({ lat: Number(point.latitude), lng: Number(point.longitude), t: Date.parse(point.deviceTime),
      accuracy: point.accuracy ?? null, speed: point.speed ?? null, heading: point.heading ?? null });
    const addLive = (points: any[]) => {
      if (!isToday()) return;
      const live = points.map(toLive);
      setLivePoints(previous => [...previous, ...live].slice(-300));
      // Only a newer point moves the card's clock: each point comes twice, and a catch-up batch is older.
      const t = Math.max(...live.map(point => point.t)), wall = Date.now();
      setLiveArrival(previous => (!previous || t > previous.t ? { t, wall } : previous));
    };
    const watch = () => { if (isToday() && document.visibilityState === 'visible') newSocket.emit('watch_employee', { userId: employeeId }); };
    newSocket.on('ready', watch);
    const watchTimer = setInterval(watch, 20000);
    setLivePoints([]);
    setLiveArrival(null);
    setLiveDotStatus(null);

    newSocket.on('user_location_update', (point: any) => { if (point?.userId === employeeId) addLive([point]); });

    newSocket.on('user_locations_batch', (batch: any) => {
      if (batch.userId !== employeeId || !Array.isArray(batch.locations)) return;
      const incoming = batch.locations.filter((point: any) => {
        const at = Date.parse(point.deviceTime);
        return Number.isFinite(at) && new Date(at + 25200000).toISOString().slice(0, 10) === date;
      });
      if (!incoming.length) return;
      addLive(incoming);
      setData((previous: any) => {
        if (!previous) return previous;
        const ids = new Set(previous.locations.map((point: any) => Date.parse(point.deviceTime)));
        return { ...previous, locations: [...previous.locations, ...incoming.filter((point: any) => !ids.has(Date.parse(point.deviceTime)))].sort((a, b) => Date.parse(a.deviceTime) - Date.parse(b.deviceTime)) };
      });
      setRoutePoints(previous => normalizeRoute([...previous, ...incoming.map((point: any) => [Number(point.latitude), Number(point.longitude), Date.parse(point.deviceTime), point.speed ?? null, point.accuracy ?? null]) ]));
    });

    newSocket.on('new_checkin', (checkin: any) => {
      const at = Date.parse(checkin.deviceTime);
      if (checkin.userId === employeeId && Number.isFinite(at) && new Date(at + 25200000).toISOString().slice(0, 10) === date) {
        setData((prev: any) => {
          if (!prev) return prev;
          return {
            ...prev,
            checkins: [checkin, ...prev.checkins]
          };
        });
      }
    });

    return () => {
      clearInterval(watchTimer);
      newSocket.close();
    };
  }, [employeeId, date]);

  // Derived state for Summary Cards
  const attendances = data?.attendances || [];
  const checkins = data?.checkins || [];
  const networkLine = uploadNetworkLine(data?.network);
  const locations = data?.locations || [];

  const shiftStart = attendances.length > 0 ? new Date(attendances[0].startTime).toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'}) : '—';
  const shiftEnd = attendances.length > 0 && attendances[attendances.length - 1].endTime
    ? new Date(attendances[attendances.length - 1].endTime).toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'})
    : (attendances.length > 0 ? 'Đang làm' : '—');

  const validLocations = locations.filter((l: any) => l.latitude != null && l.longitude != null);
  const latestLocation = validLocations.length > 0 ? validLocations[validLocations.length - 1] : null;

  const journeyPoints = useMemo(() => normalizeRoute(routePoints.length ? routePoints : (data?.locations || []).map((point: any) => [point.latitude, point.longitude, Date.parse(point.deviceTime), point.speed ?? null, point.accuracy ?? null])), [routePoints, data]);
  const journeySegments = useMemo(() => splitRoute(journeyPoints), [journeyPoints]);
  const totalDistance = journeySegments.reduce((sum, segment) => sum + calculateGpsDistance(segment.map(point => ({ latitude: point[0], longitude: point[1] }))), 0);
  const formattedDistance = totalDistance < 1 ? `${(totalDistance * 1000).toFixed(0)} m` : `${totalDistance.toFixed(2)} km`;

  // Activity Timeline Construction
  const timelineEvents: any[] = [];
  attendances.forEach((a: any) => {
    timelineEvents.push({ type: 'start', time: new Date(a.startTime), label: 'Bắt đầu ca', data: { latitude: a.startLatitude, longitude: a.startLongitude }, id: `start-${a.id}` });
    if (a.endTime) {
      timelineEvents.push({ type: 'end', time: new Date(a.endTime), label: 'Kết thúc ca', data: { latitude: a.endLatitude, longitude: a.endLongitude }, id: `end-${a.id}` });
    }
  });
  checkins.forEach((c: any) => {
    timelineEvents.push({ type: 'checkin', time: new Date(c.deviceTime), label: 'Check-in', data: c, id: `chk-${c.id}` });
  });

  journeySegments.slice(1).forEach((segment, index) => {
    const previous = journeySegments[index];
    const from = previous[previous.length - 1][2], to = segment[0][2];
    timelineEvents.push({ type: 'gap', time: new Date(from), label: `Không có dữ liệu ${routeTimeLabel(from)} – ${routeTimeLabel(to)}`, id: `gap-${from}` });
  });
  const canFocusEvent = (event: any) => Number.isFinite(event.data?.latitude) && Number.isFinite(event.data?.longitude) && !(event.data.latitude === 0 && event.data.longitude === 0);

  // Sort timeline chronologically (cũ nhất trước — DB-313; chú thích cũ "newest first" là sai, DB-H16)
  timelineEvents.sort((a, b) => a.time.getTime() - b.time.getTime());

  const selectDate = (next: string) => {
    if (!next || next > getTodayDateStringGMT7()) return;
    setDate(next);
    router.replace(`/employees/${encodeURIComponent(employeeId)}?date=${next}&map=${mapEngine}`, { scroll: false });
  };
  const handleDateChange = (daysOffset: number) => selectDate(addDaysToDateString(date, daysOffset));

  const today = getTodayDateStringGMT7();
  // B239 day figures: the day's recorded points plus the live ones, read with the live dot's standing rule.
  const dayFigures = useMemo(
    () => dayMetrics([...routePoints.map(([lat, lng, t, speed, accuracy]) => ({ lat, lng, t, speed, accuracy })), ...livePoints]),
    [routePoints, livePoints],
  );
  const yesterday = addDaysToDateString(today, -1);
  const knownName = accountDisplayName(employeeInfo);
  const displayName = knownName || (employeeId.substring(0, 8) + '...');
  const initials = (knownName ? knownName.substring(0, 2) : employeeId.substring(0, 2)).toUpperCase();
  const avatarSrc = employeeInfo?.avatarUrl
    ? (employeeInfo.avatarUrl.startsWith('http') ? employeeInfo.avatarUrl : `${API_URL}${employeeInfo.avatarUrl}`)
    : null;
  const orgLine = (() => {
    const d = departments.find(dept => dept.id === employeeInfo?.departmentId);
    const t = teams.find(team => team.id === employeeInfo?.teamId);
    const deptName = d?.name || employeeInfo?.department;
    if (!deptName && !t?.name) return null;
    return `${deptName || ''}${t?.name ? ` • ${t.name}` : ''}`;
  })();

  return (
    <div className={styles.workspace}>
      {/* Bản đồ (Leaflet / MapLibre giữ nguyên bên trong) */}
      <div className={styles.map}>
        {shownEngine === 'maplibre' ? (
          <MapLibreRoute
            locations={locations || []}
            checkins={checkins || []}
            focusedPoint={focusedPoint}
            onFitRouteRequest={fitRouteRequest}
            routePoints={routePoints}
            routeLoading={routeLoading}
            routeError={routeError}
            routeMeta={routeMeta}
            selectedDate={date}
            routeKey={`${employeeId}:${date}`}
            onSwitchToLeaflet={() => handleSwitchMapEngine('leaflet')}
            livePoints={livePoints}
            onLiveStatus={setLiveDotStatus}
          />
        ) : (
          <HistoryMap
            locations={locations || []}
            checkins={checkins || []}
            focusedPoint={focusedPoint}
            onFitRouteRequest={fitRouteRequest}
            routePoints={routePoints}
            routeLoading={routeLoading}
            routeError={routeError}
            routeMeta={routeMeta}
            selectedDate={date}
            routeKey={`${employeeId}:${date}`}
          />
        )}

        {/* DB-318 · lớp phủ bản đồ rỗng */}
        {validLocations.length === 0 && checkins.length === 0 && routePoints.length === 0 && !loading && !routeLoading && !error && !routeError && (
          <div className="calm-emp-empty-overlay">
            <div className="calm-card">
              <MapIcon size={28} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)', marginBottom: 8 }} />
              <h3 style={{ margin: 0, fontSize: 16, lineHeight: '24px', fontWeight: 600 }}>Không có dữ liệu GPS</h3>
              <p style={{ margin: '4px 0 0', color: 'var(--calm-ink-muted)' }}>Chưa có bản ghi lộ trình hoặc check-in nào trong ngày này.</p>
            </div>
          </div>
        )}
      </div>

      {/* Panel trái (đầu trang, chọn ngày, nhật ký) */}
      <aside className={styles.panel} aria-label="Nhật ký hành trình">
        {/* Mobile Handle (trang trí) */}
        <div className="calm-drw-sheet-handle md:hidden" aria-hidden="true" />

        {/* DB-304…309 · đầu trang + thanh chọn ngày */}
        <div className="calm-emp-head">
          <div className="calm-emp-ident">
            <Link href="/" aria-label="Về bảng điều khiển" title="Về bảng điều khiển" className="calm-icon-btn">
              <ChevronLeft size={20} aria-hidden="true" />
            </Link>
            <span className="calm-av calm-av--xl is-on" aria-hidden="true">
              {avatarSrc ? (
                <Image src={avatarSrc} alt="" fill className="calm-av-img" sizes="48px" />
              ) : initials}
            </span>
            <div className="calm-emp-ident-text">
              <div className="calm-small">Lộ trình trong ngày</div>
              <h1 className="calm-emp-h1">{displayName}</h1>
              <div className="calm-small" style={{ color: 'var(--calm-ink-muted)' }}>
                {employeeInfo?.employeeCode ? <><span className="calm-amt">#{employeeInfo.employeeCode.toUpperCase()}</span> • </> : ''}{employeeInfo?.username || employeeId}
              </div>
            </div>
            <button
              type="button"
              onClick={openEditModal}
              className="calm-icon-btn"
              title="Chỉnh sửa hồ sơ"
              aria-label="Chỉnh sửa hồ sơ"
            >
              <Edit size={18} aria-hidden="true" />
            </button>
          </div>

          {/* DB-306 · select nhân viên (chỉ khi /admin/accounts trả > 1) */}
          {employeeOptions.length > 1 && (
            <div>
              <label className="calm-label" htmlFor="calm-emp-select">Nhân viên</label>
              <select
                id="calm-emp-select"
                aria-label="Chọn nhân viên xem lộ trình"
                value={employeeId}
                onChange={event => router.push(`/employees/${encodeURIComponent(event.target.value)}?date=${date}&map=${mapEngine}`)}
                className="calm-input"
              >
                {employeeOptions.map(person => <option key={person.id} value={person.id}>{person.fullName || person.name || person.username}</option>)}
              </select>
            </div>
          )}

          {/* DB-307 · Hôm nay / Hôm qua */}
          <div className="calm-seg" role="group" aria-label="Ngày nhanh" style={{ display: 'flex' }}>
            {([['Hôm nay', today], ['Hôm qua', yesterday]] as const).map(([label, value]) => (
              <button type="button" key={label} aria-pressed={date === value} onClick={() => selectDate(value)} style={{ flex: 1 }}>{label}</button>
            ))}
          </div>

          {/* DB-308 · bộ chuyển engine (luôn hiện) */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span className="calm-small">Hành trình đã ghi nhận</span>
            <div className="calm-seg" role="group" aria-label="Chọn engine bản đồ">
              <button
                type="button"
                onClick={() => handleSwitchMapEngine('leaflet')}
                aria-pressed={shownEngine === 'leaflet'}
                title="Bản đồ Leaflet tiêu chuẩn"
              >
                Leaflet
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMapEngine('maplibre')}
                aria-pressed={shownEngine === 'maplibre'}
                title="Bản đồ MapLibre GL (Thử nghiệm)"
              >
                MapLibre
              </button>
            </div>
          </div>

          {/* DB-309 · bộ chọn ngày */}
          <div className="calm-emp-datebar">
            <button
              type="button"
              aria-label="Ngày trước" onClick={() => handleDateChange(-1)}
              className="calm-icon-btn calm-icon-btn--ghost"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <CalendarIcon size={14} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)', flex: 'none' }} />
            <label className="calm-sr-only" htmlFor="calm-emp-date">Ngày xem lộ trình</label>
            <input
              id="calm-emp-date"
              type="date" aria-label="Chọn ngày xem lộ trình" max={today}
              value={date}
              onChange={(e) => selectDate(e.target.value)}
              className="calm-input"
            />
            <button
              type="button"
              aria-label="Ngày sau" disabled={date >= today} onClick={() => handleDateChange(1)}
              className="calm-icon-btn calm-icon-btn--ghost"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className={styles.content}>
          <p className="calm-small" style={{ margin: 0 }}>Bấm một mốc để xem vị trí. Khoảng từ 5 phút không có điểm GPS được tách đoạn, không suy diễn đường đi.</p>

          {loading ? (
            <section aria-busy="true" aria-label="Đang tải" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="calm-grid-2">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="calm-card" style={{ padding: 10 }}>
                    <span className="calm-alert-sk" style={{ display: 'block', width: '50%' }} />
                    <span className="calm-alert-sk" style={{ display: 'block', width: '30%', marginTop: 8 }} />
                  </div>
                ))}
              </div>
              <div className="calm-card" style={{ height: 160, background: 'var(--calm-surface-sunken)' }} />
            </section>
          ) : error === FORBIDDEN_HISTORY ? (
            <StateBlock
              kind="forbidden"
              title="Không có quyền xem lịch sử di chuyển"
              role={viewerRole}
              message={`Vai trò ${viewerRole ?? 'hiện tại'} không có quyền xem lịch sử di chuyển của nhân viên này (máy chủ trả 403).`}
            />
          ) : error ? (
            <StateBlock kind="error" message={error} onAction={() => fetchHistory(date)} />
          ) : (
            <>
              {/* DB-311 · Hồ sơ nhân viên (thu gọn mặc định) */}
              <details className="calm-card calm-details">
                <summary>Hồ sơ nhân viên</summary>
                <div className="calm-details-body" style={{ gap: 0 }}>
                  <div className="calm-kv"><span><Phone size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />Điện thoại</span><span className="calm-amt">{employeeInfo?.phone || '—'}</span></div>
                  <div className="calm-kv"><span><Mail size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />Email</span><span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }} title={employeeInfo?.email}>{employeeInfo?.email || '—'}</span></div>
                  <div className="calm-kv"><span><Briefcase size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />Chức vụ</span><span>{employeeInfo?.position || '—'}</span></div>
                  <div className="calm-kv"><span><Building size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />Phòng • Nhóm</span><span>{orgLine || '—'}</span></div>
                </div>
              </details>

              {/* DB-312 · Summary Cards */}
              <div className="calm-grid-2">
                <div className="calm-card" style={{ padding: '8px 10px' }}>
                  <div className="calm-small">Bắt đầu ca</div>
                  <div className="calm-amt" style={{ fontSize: 16, lineHeight: '24px' }}>{shiftStart}</div>
                </div>
                <div className="calm-card" style={{ padding: '8px 10px' }}>
                  <div className="calm-small">Kết thúc ca</div>
                  <div className="calm-amt" style={{ fontSize: 16, lineHeight: '24px' }}>{shiftEnd}</div>
                </div>
                <div className="calm-card" style={{ padding: '8px 10px' }}>
                  <div className="calm-small">Quãng đường ước tính</div>
                  <div className="calm-amt" style={{ fontSize: 16, lineHeight: '24px', color: 'var(--calm-navy)' }}>{formattedDistance}</div>
                </div>
                <div className="calm-card" style={{ padding: '8px 10px' }}>
                  <div className="calm-small">Lần check-in</div>
                  <div className="calm-amt" style={{ fontSize: 16, lineHeight: '24px' }}>{checkins.length}</div>
                </div>
              </div>

              {/* B250 · network of the last GPS upload */}
              {networkLine && <div className="calm-small" style={{ padding: '0 4px' }}>{networkLine}</div>}

              {/* B239 · day figures from the GPS points; a past day has no "right now" */}
              {dayFigures.lastT !== null && (
                date === today
                  ? <LivePersonDayCard person={{ id: employeeId, name: 'Chỉ số trong ngày', day: dayFigures }} arrival={liveArrival}
                      status={shownEngine === 'maplibre' && livePoints.length > 0 ? liveDotStatus : null} />
                  : <PersonDayCard person={{ id: employeeId, name: 'Chỉ số trong ngày', day: dayFigures }} now={dayFigures.lastT} live={false} />
              )}

              {/* DB-313 · NHẬT KÝ HÀNH TRÌNH */}
              <div className="calm-card" style={{ padding: 4 }}>
                <div className="calm-sec" style={{ padding: '8px 10px' }}>Nhật ký hành trình</div>
                {attendances.length === 0 && checkins.length === 0 && validLocations.length === 0 ? (
                  <div style={{ padding: '12px 10px', color: 'var(--calm-ink-muted)' }}>Chưa có hoạt động nào</div>
                ) : (
                  <div className="calm-emp-tl-list">
                    {timelineEvents.map((evt) => {
                      const timeText = evt.time.toLocaleTimeString('vi-VN');
                      if (evt.type === 'gap') {
                        return <div key={evt.id} className="calm-tl-gap calm-small">{evt.label}</div>;
                      }
                      const focusable = canFocusEvent(evt);
                      const isFocused = focusable && focusedPoint?.time === evt.time.getTime();
                      return (
                        <div key={evt.id}>
                          <div
                            className={`calm-tl${focusable ? '' : ' is-static'}`}
                            role={focusable ? 'button' : undefined} tabIndex={focusable ? 0 : undefined}
                            aria-pressed={focusable ? isFocused : undefined}
                            aria-label={focusable ? `${evt.label} lúc ${timeText}, bay tới điểm và chọn giờ phát lại` : undefined}
                            onKeyDown={event => { if (event.target !== event.currentTarget) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.currentTarget.click(); } }}
                            onClick={() => {
                              if (canFocusEvent(evt)) {
                                setFocusedPoint({ lat: evt.data.latitude, lng: evt.data.longitude, time: evt.time.getTime() });
                              }
                            }}
                          >
                            <span
                              className="calm-tl-dot"
                              aria-hidden="true"
                              style={{ background: evt.type === 'start' ? 'var(--calm-success-text)' : evt.type === 'end' ? 'var(--calm-border-control)' : 'var(--calm-navy)' }}
                            />
                            <span className="calm-tl-main">
                              <span style={{ display: 'block', fontWeight: 600, color: evt.type === 'checkin' ? 'var(--calm-navy)' : undefined }}>{evt.label}</span>
                              {evt.type === 'checkin' && evt.data.accuracy && (
                                <span className="calm-small" style={{ display: 'block' }}>Độ chính xác: {evt.data.accuracy.toFixed(1)}m</span>
                              )}
                            </span>
                            <span className="calm-amt calm-small">{timeText}</span>
                          </div>
                          {evt.type === 'checkin' && evt.data.imageUrl && (
                            <div style={{ padding: '0 10px 8px 30px' }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCheckinId(evt.data.id);
                                }}
                                className="calm-btn calm-btn--sm"
                                aria-label={`Xem ảnh check-in lúc ${timeText}`}
                              >
                                <Camera size={14} aria-hidden="true" />
                                Xem ảnh
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* DB-314…316 · Chi tiết GPS và bảng dữ liệu (mount khi mở lần đầu) */}
              <details onToggle={event => setShowGpsDetails(event.currentTarget.open)} className="calm-card calm-details">
                <summary>Chi tiết GPS và bảng dữ liệu</summary>
                {showGpsDetails && (
                  <div className="calm-details-body">
                    {/* DB-315 · GPS ghi nhận cuối */}
                    {latestLocation && (
                      <div className="calm-card calm-card--sunk" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span className="calm-sec" style={{ flex: 1 }}><MapIcon size={12} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />GPS ghi nhận cuối trong ngày</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(`${latestLocation.latitude.toFixed(8)}, ${latestLocation.longitude.toFixed(8)}`);
                              alert('Đã copy tọa độ!');
                            }}
                            className="calm-btn calm-btn--sm"
                            aria-label="Copy tọa độ vào clipboard"
                          >
                            <Copy size={12} aria-hidden="true" />
                            COPY TỌA ĐỘ
                          </button>
                        </div>
                        <div className="calm-emp-gps-grid">
                          <div className="calm-emp-gps-cell"><span className="calm-small">Latitude</span><span className="calm-amt">{latestLocation.latitude.toFixed(8)}</span></div>
                          <div className="calm-emp-gps-cell"><span className="calm-small">Longitude</span><span className="calm-amt">{latestLocation.longitude.toFixed(8)}</span></div>
                          <div className="calm-emp-gps-cell"><span className="calm-small">Accuracy</span><span>{latestLocation.accuracy ? `± ${latestLocation.accuracy.toFixed(1)} m` : '—'}</span></div>
                          <div className="calm-emp-gps-cell"><span className="calm-small">Device Time</span><span className="calm-amt">{new Date(latestLocation.deviceTime).toLocaleTimeString('vi-VN')}</span></div>
                        </div>
                      </div>
                    )}

                    {/* DB-316/360 · bảng tọa độ phân trang */}
                    <div className="calm-emp-table-box">
                      <LocationDataTable employeeId={employeeId} dateStr={date} />
                    </div>
                  </div>
                )}
              </details>
            </>
          )}
        </div>
      </aside>

      {/* DB-340…343 · Modal "Hồ Sơ Nhân Sự" (bấm nền không đóng; không hỏi khi chưa lưu — giữ như hôm nay) */}
      <CalmDialog
        open={isEditing}
        onClose={() => setIsEditing(false)}
        title="Hồ Sơ Nhân Sự"
        closeLabel="Đóng hồ sơ nhân sự"
        closeOnBackdrop={false}
        closeOnEscape={false}
        width={560}
        footer={
          <>
            <span style={{ flex: 1 }} />
            <button type="button" className="calm-btn" onClick={() => setIsEditing(false)}>Hủy</button>
            <button
              type="submit"
              form="calm-emp-profile-form"
              disabled={uploading}
              className="calm-btn calm-btn--primary"
            >
              {uploading ? 'Đang lưu...' : 'Lưu Thay Đổi'}
            </button>
          </>
        }
      >
        <form id="calm-emp-profile-form" onSubmit={handleUpdateProfile} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* DB-341 · Avatar Section */}
          <div className="calm-card calm-emp-avatar-box">
            <div className="calm-emp-avatar-preview">
              {avatarFile ? (
                <Image src={URL.createObjectURL(avatarFile)} alt="Preview" fill className="object-cover" />
              ) : avatarSrc ? (
                <Image src={avatarSrc} alt="Avatar" fill className="object-cover" sizes="96px" />
              ) : (
                <Upload size={32} aria-hidden="true" />
              )}
            </div>

            <label className="calm-btn calm-btn--sm" htmlFor="calm-emp-avatar-input" style={{ cursor: 'pointer' }}>
              <Upload size={14} aria-hidden="true" />
              Chọn ảnh đại diện
            </label>
            <input
              id="calm-emp-avatar-input"
              type="file"
              accept="image/*"
              className="calm-sr-only"
              onChange={e => setAvatarFile(e.target.files?.[0] || null)}
            />
          </div>

          {/* DB-342 · các trường */}
          <div className="calm-grid-2" style={{ gap: 10 }}>
            <div>
              <label className="calm-label" htmlFor="calm-pf-name">Họ và Tên</label>
              <input
                id="calm-pf-name"
                type="text"
                value={editForm.fullName}
                onChange={e => setEditForm({...editForm, fullName: e.target.value})}
                className="calm-input"
              />
            </div>
            <div>
              <label className="calm-label" htmlFor="calm-pf-code">Mã NV</label>
              <input
                id="calm-pf-code"
                type="text"
                value={editForm.employeeCode}
                onChange={e => setEditForm({...editForm, employeeCode: e.target.value})}
                className="calm-input"
              />
            </div>
            <div>
              <label className="calm-label" htmlFor="calm-pf-phone">Số điện thoại</label>
              <input
                id="calm-pf-phone"
                type="text"
                value={editForm.phone}
                onChange={e => setEditForm({...editForm, phone: e.target.value})}
                className="calm-input"
              />
            </div>
            <div>
              <label className="calm-label" htmlFor="calm-pf-email">Email</label>
              <input
                id="calm-pf-email"
                type="email"
                value={editForm.email}
                onChange={e => setEditForm({...editForm, email: e.target.value})}
                className="calm-input"
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label className="calm-label" htmlFor="calm-pf-position">Chức vụ</label>
              <input
                id="calm-pf-position"
                type="text"
                value={editForm.position}
                onChange={e => setEditForm({...editForm, position: e.target.value})}
                className="calm-input"
              />
            </div>
            <div>
              <label className="calm-label" htmlFor="calm-pf-dept">Phòng ban</label>
              <select
                id="calm-pf-dept"
                value={editForm.departmentId}
                onChange={e => {
                  const nextDeptId = e.target.value;
                  const validTeam = teams.find(t => t.id === editForm.teamId && t.departmentId === nextDeptId);
                  setEditForm({
                    ...editForm,
                    departmentId: nextDeptId,
                    teamId: validTeam ? editForm.teamId : ''
                  });
                }}
                className="calm-input"
              >
                <option value="">-- Chưa gán phòng ban --</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="calm-label" htmlFor="calm-pf-team">Đội ngũ (Team)</label>
              <select
                id="calm-pf-team"
                value={editForm.teamId}
                onChange={e => setEditForm({...editForm, teamId: e.target.value})}
                disabled={!editForm.departmentId}
                className="calm-input"
              >
                <option value="">
                  {!editForm.departmentId ? '-- Chọn phòng ban trước --' : '-- Không gán Team --'}
                </option>
                {teams
                  .filter(t => t.departmentId === editForm.departmentId)
                  .map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
              </select>
            </div>

            {canAssignRole && !['IT', 'SUPER_ADMIN'].includes(employeeInfo?.role) && (
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="calm-label" htmlFor="calm-pf-role">Phân quyền</label>
                <select
                  id="calm-pf-role"
                  value={editForm.role}
                  onChange={e => setEditForm({...editForm, role: e.target.value})}
                  className="calm-input"
                  aria-describedby="calm-pf-role-hint"
                >
                  <option value="" disabled>-- Chọn vai trò --</option>
                  {ASSIGNABLE_ROLE_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <p id="calm-pf-role-hint" className="calm-caption" style={{ marginTop: 4 }}>
                  {editForm.role ? roleHint(editForm.role) : ''}
                  {editForm.role && editForm.role !== assignableRoleValue(employeeInfo?.role)
                    ? ' Khi lưu, người này bị đăng xuất khỏi mọi thiết bị và đăng nhập lại để dùng vai trò mới.'
                    : ''}
                </p>
              </div>
            )}
          </div>

          {editError && (
            <div className="calm-error-box" role="alert">
              {editError}
            </div>
          )}
        </form>
      </CalmDialog>

      <CheckinPhotoModal
        checkinId={selectedCheckinId}
        open={!!selectedCheckinId}
        onClose={() => setSelectedCheckinId(null)}
      />
    </div>
  );
}
