'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import Image from 'next/image';
import { authFetch, getToken, getUserInfo } from '../../../lib/auth';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Map as MapIcon, Edit, Upload, X, Phone, Mail, Briefcase, Building, Camera } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import styles from './RouteWorkspace.module.css';
import { normalizeRoute, splitRoute, routeTimeLabel } from '../../../lib/routeTimeline';
import { LocationDataTable } from '../../../components/LocationDataTable';
const CheckinPhotoModal = dynamic(() => import('../../../components/CheckinPhotoModal'), { ssr: false });

// Dynamically import maps to avoid SSR issues
const HistoryMap = dynamic(() => import('../../../components/HistoryMap'), { 
  ssr: false, 
  loading: () => <div className="w-full h-full bg-slate-100 animate-pulse flex items-center justify-center text-slate-400">Loading Map...</div> 
});

const MapLibreRoute = dynamic(() => import('../../../components/map/MapLibreRoute'), { 
  ssr: false, 
  loading: () => <div className="w-full h-full bg-slate-100 dark:bg-slate-900 animate-pulse flex items-center justify-center text-slate-400">Loading MapLibre...</div> 
});

import { calculateGpsDistance } from '../../../lib/distance';
import { getDepartments, getTeams, Department, Team } from '../../../lib/organizationApi';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
import { getTodayDateStringGMT7, addDaysToDateString } from '../../../lib/dateUtils';

export default function EmployeeDetailPage() {
  const [canAssignRole, setCanAssignRole] = useState(false);
  useEffect(() => { setCanAssignRole(getUserInfo()?.role === 'SUPER_ADMIN'); }, []);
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

  // Map engine feature flag: URL param > localStorage > NEXT_PUBLIC_MAP_ENGINE > default leaflet
  const [mapEngine, setMapEngine] = useState<'leaflet' | 'maplibre'>('leaflet');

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
  const [roles, setRoles] = useState<any[]>([]);
  const [selectedCheckinId, setSelectedCheckinId] = useState<string | null>(null);
  
  // Profile Edit State
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: '', employeeCode: '', phone: '', email: '', position: '', departmentId: '', teamId: '', roleId: ''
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
        roleId: employeeInfo.roleId || '',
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
          ...(canAssignRole && editForm.roleId && editForm.roleId !== employeeInfo?.roleId ? { roleId: editForm.roleId } : {}),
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
        const [accRes, depts, allTeams, rolesRes] = await Promise.all([
          authFetch(`${API_URL}/api/v1/admin/accounts`),
          getDepartments().catch(() => []),
          getTeams().catch(() => []),
          authFetch(`${API_URL}/api/v1/admin/roles`).catch(() => ({ ok: false, json: () => [] }))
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
        if (rolesRes.ok) {
          const r = await rolesRes.json();
          if (Array.isArray(r)) setRoles(r);
        }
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

  // Real-time updates for Employee Detail
  useEffect(() => {
    const token = getToken();
    const newSocket = io(API_URL, {
      auth: token ? { token } : undefined,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    newSocket.on('user_locations_batch', (batch: any) => {
      if (batch.userId !== employeeId || !Array.isArray(batch.locations)) return;
      const incoming = batch.locations.filter((point: any) => {
        const at = Date.parse(point.deviceTime);
        return Number.isFinite(at) && new Date(at + 25200000).toISOString().slice(0, 10) === date;
      });
      if (!incoming.length) return;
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
      newSocket.close();
    };
  }, [employeeId, date]);

  // Derived state for Summary Cards
  const attendances = data?.attendances || [];
  const checkins = data?.checkins || [];
  const locations = data?.locations || [];

  const shiftStart = attendances.length > 0 ? new Date(attendances[0].startTime).toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'}) : '—';
  const shiftEnd = attendances.length > 0 && attendances[attendances.length - 1].endTime 
    ? new Date(attendances[attendances.length - 1].endTime).toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'}) 
    : (attendances.length > 0 ? 'Đang làm' : '—');
  
  const validLocations = locations.filter((l: any) => l.latitude != null && l.longitude != null);
  const latestLocation = validLocations.length > 0 ? validLocations[validLocations.length - 1] : null;
  const lastGps = latestLocation
    ? new Date(latestLocation.deviceTime).toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit'}) 
    : '—';
    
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

  // Sort timeline chronologically
  timelineEvents.sort((a, b) => a.time.getTime() - b.time.getTime()); // Sort descending (newest first) for better UX in a timeline

  const selectDate = (next: string) => {
    if (!next || next > getTodayDateStringGMT7()) return;
    setDate(next);
    router.replace(`/employees/${encodeURIComponent(employeeId)}?date=${next}&map=${mapEngine}`, { scroll: false });
  };
  const handleDateChange = (daysOffset: number) => selectDate(addDaysToDateString(date, daysOffset));

  return (
    <div className={styles.workspace}>
      {/* Background Edge-to-Edge Map */}
      <div className={styles.map}>
        {mapEngine === 'maplibre' ? (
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
        
        {/* Empty Map State Overlay */}
        {validLocations.length === 0 && checkins.length === 0 && routePoints.length === 0 && !loading && !routeLoading && !error && !routeError && (
          <div className="absolute inset-0 z-10 bg-white/40 dark:bg-black/40 backdrop-blur-sm flex items-center justify-center pointer-events-none">
            <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-xl border border-slate-200/60 dark:border-slate-800 text-center max-w-sm pointer-events-auto">
              <div className="w-20 h-20 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-6">
                <MapIcon className="w-10 h-10 text-slate-300 dark:text-slate-600" />
              </div>
              <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 mb-2 tracking-tight">Không có dữ liệu GPS</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Chưa có bản ghi lộ trình hoặc check-in nào trong ngày này.</p>
            </div>
          </div>
        )}
      </div>

      {/* Floating Panel (Details & Timeline) */}
      <aside className={styles.panel}>
        {/* Mobile Handle */}
        <div className="w-full flex justify-center py-2 md:hidden shrink-0 bg-white border-b border-slate-100">
          <div className="w-12 h-1.5 bg-slate-200 rounded-full"></div>
        </div>
        
        {/* Header */}
        <div className="p-4 border-b border-slate-100 bg-white z-20 flex-shrink-0">
          <div className="flex items-center gap-3 mb-3 justify-between">
            <div className="flex items-center gap-3">
              <Link 
                href="/" aria-label="Về bảng điều khiển" 
                className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
              >
                <ChevronLeft size={24} strokeWidth={2.5} />
              </Link>
              {employeeInfo?.avatarUrl ? (
                <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-slate-200">
                  <Image src={employeeInfo.avatarUrl.startsWith('http') ? employeeInfo.avatarUrl : `${API_URL}${employeeInfo.avatarUrl}`} alt="Avatar" fill className="object-cover" sizes="48px" />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg uppercase">
                  {employeeInfo?.name ? employeeInfo.name.substring(0, 2) : (employeeId.substring(0, 2))}
                </div>
              )}
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-orange-600">Lộ trình trong ngày</p>
                <h1 className="text-lg md:text-xl font-black text-slate-800 tracking-tight leading-tight">
                  {employeeInfo?.name || (employeeId.substring(0, 8) + '...')}
                </h1>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                  {employeeInfo?.employeeCode ? `#${employeeInfo.employeeCode.toUpperCase()} • ` : ''}{employeeInfo?.username || employeeId}
                </p>
              </div>
            </div>
            <button 
              onClick={openEditModal}
              className="p-2.5 rounded-xl bg-slate-50 text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-all shadow-sm"
              title="Chỉnh sửa hồ sơ"
            >
              <Edit size={18} strokeWidth={2.5} />
            </button>
          </div>
          
          <div className="flex flex-col gap-3">
            {employeeOptions.length > 1 && <label className="text-xs font-semibold text-slate-500">Nhân viên<select aria-label="Chọn nhân viên xem lộ trình" value={employeeId} onChange={event => router.push(`/employees/${encodeURIComponent(event.target.value)}?date=${date}&map=${mapEngine}`)} className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2 text-sm text-slate-800">{employeeOptions.map(person => <option key={person.id} value={person.id}>{person.fullName || person.name || person.username}</option>)}</select></label>}
            <div className="flex gap-2">{[['Hôm nay', getTodayDateStringGMT7()], ['Hôm qua', addDaysToDateString(getTodayDateStringGMT7(), -1)]].map(([label, value]) => <button type="button" key={label} aria-pressed={date === value} onClick={() => selectDate(value)} className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold ${date === value ? 'border-orange-300 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{label}</button>)}</div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">Hành trình đã ghi nhận</span>

              {/* Keep both map styles available to ordinary viewers. */}
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => handleSwitchMapEngine('leaflet')}
                    className={`px-2 py-1 rounded-lg transition-all ${
                      mapEngine === 'leaflet'
                        ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    title="Bản đồ Leaflet tiêu chuẩn"
                  >
                    Leaflet
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchMapEngine('maplibre')}
                    className={`px-2 py-1 rounded-lg transition-all ${
                      mapEngine === 'maplibre'
                        ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                    title="Bản đồ MapLibre GL (Thử nghiệm)"
                  >
                    MapLibre
                  </button>
                </div>
            </div>
            
            <div className="flex items-center bg-slate-50 border border-slate-100 rounded-xl p-1.5">
              <button 
                aria-label="Ngày trước" onClick={() => handleDateChange(-1)} 
                className="px-2 py-1.5 text-slate-400 hover:text-slate-700 hover:bg-white hover:shadow-sm rounded-lg transition-all flex items-center"
              >
                <ChevronLeft size={18} strokeWidth={2.5} />
              </button>
              <div className="flex flex-1 items-center justify-center px-2">
                <CalendarIcon size={14} className="text-slate-400 mr-2" />
                <input 
                  type="date" aria-label="Chọn ngày xem lộ trình" max={getTodayDateStringGMT7()}
                  value={date} 
                  onChange={(e) => selectDate(e.target.value)}
                  className="bg-transparent border-none text-sm font-bold text-slate-700 outline-none cursor-pointer text-center"
                />
              </div>
              <button 
                aria-label="Ngày sau" disabled={date >= getTodayDateStringGMT7()} onClick={() => handleDateChange(1)} 
                className="px-2 py-1.5 text-slate-400 hover:text-slate-700 hover:bg-white hover:shadow-sm rounded-lg transition-all flex items-center"
              >
                <ChevronRight size={18} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className={styles.content}>
          <p className="mb-4 text-xs leading-5 text-slate-500">Bấm một mốc để xem vị trí. Khoảng từ 5 phút không có điểm GPS được tách đoạn, không suy diễn đường đi.</p>
          
          {loading ? (
            <div className="animate-pulse space-y-6">
              <div className="grid grid-cols-2 gap-3">
                {[1, 2, 3, 4].map(i => <div key={i} className="h-24 bg-white rounded-2xl border border-slate-100"></div>)}
              </div>
              <div className="h-40 bg-white rounded-2xl border border-slate-100"></div>
            </div>
          ) : error ? (
            <div className="bg-white border border-red-100 rounded-2xl p-6 flex flex-col items-center justify-center text-center shadow-sm">
              <p className="font-bold text-slate-800 mb-2">Lỗi tải dữ liệu</p>
              <p className="text-sm text-slate-500 mb-4">{error}</p>
              <button onClick={() => fetchHistory(date)} className="px-4 py-2 bg-slate-800 text-white rounded-xl hover:bg-slate-900 font-semibold text-sm transition-all shadow-sm">Thử lại</button>
            </div>
          ) : (
            <>
              <details className="mb-4 rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-500">Hồ sơ nhân viên</summary>              {/* Profile Details (Brief) */}
              <div className="grid grid-cols-2 gap-y-3 gap-x-2 bg-white p-4 rounded-2xl shadow-sm border border-slate-200/60 mb-5">
                <div className="flex items-center gap-2">
                  <Phone size={14} className="text-slate-400" />
                  <span className="text-sm font-medium text-slate-700">{employeeInfo?.phone || '—'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail size={14} className="text-slate-400" />
                  <span className="text-sm font-medium text-slate-700 block truncate" title={employeeInfo?.email}>{employeeInfo?.email || '—'}</span>
                </div>
                {employeeInfo?.position && (
                  <div className="flex items-center gap-2">
                    <Briefcase size={14} className="text-slate-400" />
                    <span className="text-sm font-medium text-slate-700">{employeeInfo.position}</span>
                  </div>
                )}
                {(() => {
                  const d = departments.find(dept => dept.id === employeeInfo?.departmentId);
                  const t = teams.find(team => team.id === employeeInfo?.teamId);
                  const deptName = d?.name || employeeInfo?.department;
                  if (!deptName && !t?.name) return null;
                  return (
                    <div className="flex items-center gap-2">
                      <Building size={14} className="text-slate-400 flex-shrink-0" />
                      <div className="text-sm font-medium text-slate-700 truncate">
                        <span>
                          {deptName}
                          {t?.name ? ` • ${t.name}` : ''}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>

</details>
              {/* Summary Cards */}
              <div className="grid grid-cols-2 gap-3 mb-8">
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/60 flex flex-col justify-between">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">Bắt đầu ca</p>
                  <p className="text-xl font-black text-slate-800">{shiftStart}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/60 flex flex-col justify-between">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">Kết thúc ca</p>
                  <p className="text-xl font-black text-slate-800">{shiftEnd}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/60 flex flex-col justify-between">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">Quãng đường ước tính</p>
                  <p className="text-xl font-black text-blue-600">{formattedDistance}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/60 flex flex-col justify-between">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">Lần check-in</p>
                  <p className="text-xl font-black text-slate-800">{checkins.length}</p>
                </div>
              </div>
              
              {/* No Activity States */}
              {attendances.length === 0 && checkins.length === 0 && validLocations.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-300">
                  <p className="text-slate-500 font-semibold">Chưa có hoạt động nào</p>
                </div>
              ) : (
                /* Activity Timeline */
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200/60 p-6">
                  <h3 className="text-sm font-black text-slate-800 tracking-tight mb-6 flex items-center justify-between">
                    NHẬT KÝ HÀNH TRÌNH
                  </h3>
                  
                  <div className="relative pl-6 border-l-2 border-slate-100 space-y-8">
                    {timelineEvents.map((evt) => (
                      <div key={evt.id} className="relative">
                        {/* Timeline Node */}
                        <div className={`absolute -left-[31px] w-3.5 h-3.5 rounded-full ring-[4px] ring-white
                          ${evt.type === 'start' ? 'bg-green-500' : 
                            evt.type === 'end' ? 'bg-slate-400' : 
                            'bg-blue-500 cursor-pointer shadow-md'}`}
                        ></div>
                        
                        {/* Content */}
                        <div 
                          className={`-mt-1.5 rounded-lg p-2 ${canFocusEvent(evt) ? 'cursor-pointer group hover:bg-orange-50' : ''}`}
                          role={canFocusEvent(evt) ? 'button' : undefined} tabIndex={canFocusEvent(evt) ? 0 : undefined}
                          onKeyDown={event => { if (event.target !== event.currentTarget) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.currentTarget.click(); } }}
                          onClick={() => {
                            if (canFocusEvent(evt)) {
                              setFocusedPoint({ lat: evt.data.latitude, lng: evt.data.longitude, time: evt.time.getTime() });
                            }
                          }}
                        >
                          <p className={`text-[15px] font-black ${evt.type === 'checkin' ? 'text-blue-600 group-hover:text-blue-700' : 'text-slate-800'}`}>
                            {evt.time.toLocaleTimeString('vi-VN')}
                          </p>
                          <p className="text-sm font-medium text-slate-500 mt-0.5">{evt.label}</p>
                          
                          {evt.type === 'checkin' && evt.data.accuracy && (
                            <p className="text-xs font-medium text-slate-400 mt-2 flex items-center gap-1.5">
                              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/></svg>
                              Độ chính xác: {evt.data.accuracy.toFixed(1)}m
                            </p>
                          )}
                          {evt.type === 'checkin' && evt.data.imageUrl && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCheckinId(evt.data.id);
                              }}
                              className="mt-2 inline-flex items-center gap-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                            >
                              <Camera size={14} strokeWidth={2.5} />
                              Xem ảnh
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <details onToggle={event => setShowGpsDetails(event.currentTarget.open)} className="mt-5 rounded-2xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer text-sm font-semibold text-slate-500">Chi tiết GPS và bảng dữ liệu</summary>
              {showGpsDetails && <>              {/* Detailed GPS Coordinate View */}
              {latestLocation && (
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/60 mb-8 relative group">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-[11px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-2">
                      <MapIcon size={14} /> GPS GHI NHẬN CUỐI TRONG NGÀY
                    </h3>
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(`${latestLocation.latitude.toFixed(8)}, ${latestLocation.longitude.toFixed(8)}`);
                        alert('Đã copy tọa độ!');
                      }}
                      className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1.5 border border-slate-200"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                      COPY TỌA ĐỘ
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Latitude</span>
                      <span className="font-bold text-slate-800 font-mono tracking-tight">{latestLocation.latitude.toFixed(8)}</span>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Longitude</span>
                      <span className="font-bold text-slate-800 font-mono tracking-tight">{latestLocation.longitude.toFixed(8)}</span>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Accuracy</span>
                      <span className="font-bold text-slate-700">{latestLocation.accuracy ? `± ${latestLocation.accuracy.toFixed(1)} m` : '—'}</span>
                    </div>
                    <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Device Time</span>
                      <span className="font-bold text-slate-700">{new Date(latestLocation.deviceTime).toLocaleTimeString('vi-VN')}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Paginated Location History Table */}
              <div className="h-[400px] mt-8 mb-8">
                <LocationDataTable employeeId={employeeId} dateStr={date} />
              </div>
              </>}
              </details>
            </>
          )}
        </div>
      </aside>

      {/* Map Controls */}
      <div className="absolute top-4 right-16 z-[1000] flex flex-col gap-2">
        {validLocations.length > 0 && (
          <button 
            onClick={() => setFitRouteRequest(prev => prev + 1)}
            className="bg-white px-5 py-3 rounded-2xl shadow-lg border border-slate-200/60 text-sm font-bold text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-all flex items-center gap-2"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>
            Xem toàn bộ
          </button>
        )}
      </div>

      {/* Edit Profile Modal */}
      {isEditing && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[2000] p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200/60 flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0 z-10">
              <h3 className="text-xl font-black text-slate-800 tracking-tight">Hồ Sơ Nhân Sự</h3>
              <button onClick={() => setIsEditing(false)} className="text-slate-400 hover:text-slate-600 bg-slate-50 p-2 rounded-xl">
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto bg-slate-50">
              <form onSubmit={handleUpdateProfile} className="space-y-5">
                
                {/* Avatar Section */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200/60 flex flex-col items-center justify-center">
                  {avatarFile ? (
                    <div className="relative w-24 h-24 rounded-full overflow-hidden mb-4 border-4 border-blue-50 shadow-sm">
                      <Image src={URL.createObjectURL(avatarFile)} alt="Preview" fill className="object-cover" />
                    </div>
                  ) : employeeInfo?.avatarUrl ? (
                    <div className="relative w-24 h-24 rounded-full overflow-hidden mb-4 border-4 border-slate-50 shadow-sm">
                      <Image src={employeeInfo.avatarUrl.startsWith('http') ? employeeInfo.avatarUrl : `${API_URL}${employeeInfo.avatarUrl}`} alt="Avatar" fill className="object-cover" sizes="96px" />
                    </div>
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-4 border-4 border-white shadow-sm">
                      <Upload size={32} />
                    </div>
                  )}
                  
                  <label className="cursor-pointer bg-blue-50 hover:bg-blue-100 text-blue-600 px-4 py-2 rounded-xl text-sm font-bold transition-colors flex items-center gap-2">
                    <Upload size={16} strokeWidth={2.5} />
                    Chọn ảnh đại diện
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={e => setAvatarFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200/60 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Họ và Tên</label>
                      <input 
                        type="text" 
                        value={editForm.fullName}
                        onChange={e => setEditForm({...editForm, fullName: e.target.value})}
                        className="w-full bg-slate-50 border-none rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Mã NV</label>
                      <input 
                        type="text" 
                        value={editForm.employeeCode}
                        onChange={e => setEditForm({...editForm, employeeCode: e.target.value})}
                        className="w-full bg-slate-50 border-none rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none"
                      />
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Số điện thoại</label>
                      <input 
                        type="text" 
                        value={editForm.phone}
                        onChange={e => setEditForm({...editForm, phone: e.target.value})}
                        className="w-full bg-slate-50 border-none rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Email</label>
                      <input 
                        type="email" 
                        value={editForm.email}
                        onChange={e => setEditForm({...editForm, email: e.target.value})}
                        className="w-full bg-slate-50 border-none rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none"
                      />
                    </div>
                  </div>
                  
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Chức vụ</label>
                    <input 
                      type="text" 
                      value={editForm.position}
                      onChange={e => setEditForm({...editForm, position: e.target.value})}
                      className="w-full bg-slate-50 border-none rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none"
                    />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Phòng ban</label>
                      <select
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
                        className="w-full bg-slate-50 border-none rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none"
                      >
                        <option value="">-- Chưa gán phòng ban --</option>
                        {departments.map(d => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Đội ngũ (Team)</label>
                      <select
                        value={editForm.teamId}
                        onChange={e => setEditForm({...editForm, teamId: e.target.value})}
                        disabled={!editForm.departmentId}
                        className="w-full bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 border-none rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none transition-colors"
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
                  </div>

                  {canAssignRole && !['IT', 'SUPER_ADMIN'].includes(employeeInfo?.role) && <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Phân quyền</label>
                      <select
                        value={editForm.roleId}
                        onChange={e => setEditForm({...editForm, roleId: e.target.value})}
                        className="w-full bg-slate-50 border-none rounded-xl px-4 py-2.5 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 outline-none"
                      >
                        <option value="" disabled>-- Chọn vai trò --</option>
                        {roles.filter(r => ['USER', 'MANAGER', 'ADMIN'].includes(r.name)).map(r => (
                          <option key={r.id} value={r.id}>{r.name} {r.isSystem ? '(Hệ thống)' : ''}</option>
                        ))}
                      </select>
                    </div>
                  </div>}
                </div>

                {editError && (
                  <div className="p-3 bg-red-50 text-red-600 rounded-xl text-sm font-medium">
                    {editError}
                  </div>
                )}
                
                <div className="pt-2">
                  <button 
                    type="submit" 
                    disabled={uploading}
                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white py-3.5 rounded-xl font-bold transition-all shadow-md flex items-center justify-center gap-2"
                  >
                    {uploading ? (
                      <span className="animate-pulse">Đang lưu...</span>
                    ) : (
                      <>Lưu Thay Đổi</>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      
      <CheckinPhotoModal 
        checkinId={selectedCheckinId} 
        open={!!selectedCheckinId} 
        onClose={() => setSelectedCheckinId(null)} 
      />
    </div>
  );
}
