import { normalizeTrackingSignals, canKeepLivePoint } from '../lib/trackingPresence';
import { useVisibilityInterval } from './useVisibilityInterval';
import { useTrackingPrivacyClock } from './useTrackingPrivacyClock';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { Socket } from 'socket.io-client';
import { getToken } from '../lib/auth';
import { operationalFetch, peekOperationalCache } from '../lib/operationalCache';
import { Geofence } from '../lib/geoUtils';
import { useSocket } from '../components/providers/SocketProvider';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface LocationData {
  userId: string;
  latitude: number;
  longitude: number;
  deviceTime: string;
  userName?: string;
  status?: string;
  checkinCountToday?: number;
  lastCheckinTime?: string | null;
  accuracy?: number | null;
  speed?: number | null;
  heading?: number | null;
  trackingStatus?: string;
  trackingStatusLabel?: string;
  isLocationStale?: boolean;
  department?: string | null;
  team?: string | null;
  // Timestamp when socket disconnected — used for grace period logic
  socketDisconnectedAt?: number | null;
  // true when background GPS is still alive after socket disconnect
  isBackgroundActive?: boolean;
  allowTrackingWithoutShift?: boolean;
}

export interface EmployeeDetail {
  id: string;
  name: string;
  username: string;
  fullName?: string | null;
  employeeCode?: string | null;
  phone?: string | null;
  email?: string | null;
  position?: string | null;
  department: string;
  departmentId?: string | null;
  team?: string | null;
  teamId?: string | null;
  role: string;
  roleName?: string;
  avatarUrl?: string | null;
  attendanceMode?: string;
  attendanceExemptNote?: string | null;
  hideAttendanceMode?: boolean;
  allowTrackingWithoutShift?: boolean;
  status: string;
  statusReason?: string;
  trackingStatus: string;
  trackingStatusLabel: string;
  isLocationStale: boolean;
  secondsSinceLastGps: number | null;
  shift: {
    status: 'WORKING' | 'ENDED' | 'NOT_STARTED' | 'ACTIVE' | 'ON_BREAK' | 'OVERTIME' | string;
    startTime: string | null;
    endTime: string | null;
    attendanceStartTimeMs: number | null;
    attendanceEndTimeMs: number | null;
    lastHeartbeatAt?: string | null;
  };
  checkinLocation: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    timestamp: string;
  } | null;
  checkoutLocation: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    timestamp: string;
  } | null;
  lastKnownLocation: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    speed?: number | null;
    heading?: number | null;
    timestamp: string;
    isStale: boolean;
  } | null;
  lastLocation?: {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
  } | null;
  lastSeen?: string | null;
  checkinCountToday?: number;
  lastCheckinTime?: string | null;
}

export interface ActivityData {
  id: string;
  userId: string;
  userName: string;
  type: 'CHECK_IN' | 'START_SHIFT' | 'END_SHIFT' | 'GEOFENCE_VIOLATION';
  timestamp: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  hasPhoto?: boolean;
}

export function useRealtimeTracking() {
  const employeesUrl = `${API_URL}/api/v1/admin/employees`;
  const dashboardUrl = `${API_URL}/api/v1/admin/dashboard`;
  const geofencesUrl = `${API_URL}/api/v1/admin/geofences`;

  // SWR: Đọc dữ liệu cache đồng bộ (maxStaleMs = 120_000 = 2 phút, cũ hơn thì hiện skeleton như cũ)
  interface CachedDashboardPayload {
    recentCheckins?: unknown[];
    recentActivities?: ActivityData[];
    working?: number;
    idle?: number;
    offline?: number;
    checkedIn?: number;
    notCheckedIn?: number;
    activeShifts?: number;
    liveCount?: number;
    recentCount?: number;
    staleCount?: number;
    offlineTrackingCount?: number;
    notTrackingCount?: number;
    notStartedCount?: number;
    checkinsToday?: number;
  }
  const cachedEmployees = peekOperationalCache<EmployeeDetail[]>(employeesUrl, 120_000);
  const cachedDashboard = peekOperationalCache<CachedDashboardPayload>(dashboardUrl, 120_000);
  const cachedGeofences = peekOperationalCache<Geofence[]>(geofencesUrl, 120_000);
  const hasCachedData = !!(cachedEmployees && cachedDashboard);

  const [markers, setMarkers] = useState<Record<string, LocationData>>(() => {
    if (!cachedEmployees) return {};
    const initialMarkers: Record<string, LocationData> = {};
    cachedEmployees.forEach(emp => {
      const loc = emp.lastKnownLocation || emp.checkinLocation || emp.lastLocation;
      if (loc && loc.latitude && loc.longitude && (['WORKING', 'ACTIVE', 'OVERTIME'].includes(emp.shift?.status || '') || emp.allowTrackingWithoutShift)) {
        initialMarkers[emp.id] = {
          userId: emp.id,
          userName: emp.fullName || emp.name || emp.username || emp.id,
          latitude: loc.latitude,
          longitude: loc.longitude,
          deviceTime: emp.lastKnownLocation?.timestamp || emp.lastSeen || new Date().toISOString(),
          status: emp.status,
          checkinCountToday: emp.checkinCountToday,
          lastCheckinTime: emp.lastCheckinTime,
          accuracy: loc.accuracy,
          trackingStatus: emp.trackingStatus,
          trackingStatusLabel: emp.trackingStatusLabel,
          isLocationStale: emp.isLocationStale,
          department: emp.department,
          team: emp.team,
          allowTrackingWithoutShift: emp.allowTrackingWithoutShift
        };
      }
    });
    return initialMarkers;
  });
  const [employees, setEmployees] = useState<EmployeeDetail[]>(() => cachedEmployees || []);
  // Tên hiển thị cho điểm mới đến qua socket (người chưa có điểm): lấy họ tên đã tải, không hiện mã người dùng.
  const employeesRef = useRef(employees);
  useEffect(() => { employeesRef.current = employees; }, [employees]);
  const [checkins, setCheckins] = useState<any[]>(() => cachedDashboard?.recentCheckins || []);
  const [activities, setActivities] = useState<ActivityData[]>(() => cachedDashboard?.recentActivities || []);
  const [geofences, setGeofences] = useState<Geofence[]>(() => cachedGeofences || []);
  const [dashboardStats, setDashboardStats] = useState<any>(() => {
    if (!cachedDashboard) return null;
    return {
      working: cachedDashboard.working,
      idle: cachedDashboard.idle,
      offline: cachedDashboard.offline,
      checkedIn: cachedDashboard.checkedIn,
      notCheckedIn: cachedDashboard.notCheckedIn,
      activeShifts: cachedDashboard.activeShifts,
      liveCount: cachedDashboard.liveCount,
      recentCount: cachedDashboard.recentCount,
      staleCount: cachedDashboard.staleCount,
      offlineTrackingCount: cachedDashboard.offlineTrackingCount,
      notTrackingCount: cachedDashboard.notTrackingCount,
      notStartedCount: cachedDashboard.notStartedCount,
      totalCheckins: cachedDashboard.checkinsToday
    };
  });
  const { socket, isConnected } = useSocket();
  const [loading, setLoading] = useState(!hasCachedData);
  const [isLoaded, setIsLoaded] = useState(hasCachedData);
  const [error, setError] = useState<string | null>(null);
  const connectionStatus: 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED' = isConnected ? 'CONNECTED' : 'DISCONNECTED';

  // Throttled lastUpdatedAt: at most 1 update per second unless forced
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number>(() => Date.now());
  const lastUpdateTimeRef = useRef<number>(Date.now());

  const recordUpdate = useCallback((force = false) => {
    const now = Date.now();
    if (force || now - lastUpdateTimeRef.current >= 1000) {
      lastUpdateTimeRef.current = now;
      setLastUpdatedAt(now);
    }
  }, []);

  const signalNow = useTrackingPrivacyClock();
  const signals = useMemo(() => normalizeTrackingSignals(employees, markers, signalNow), [employees, markers, signalNow]);

  const refreshing = useRef(false);
  const gpsPrivacyRef = useRef(new Map<string, { paused: boolean; changedAt: number }>());
  const hideGps = (id: string, timestamp?: string | null) => {
    const state = gpsPrivacyRef.current.get(id);
    return !!state && (state.paused || !timestamp || Date.parse(timestamp) <= state.changedAt);
  };
  const fetchInitialState = async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      // Nếu đã có cache thì không bật loading để revalidate êm dịu trong nền
      if (!hasCachedData && employees.length === 0) {
        setLoading(true);
      }
      console.log('[PERF] api_requests_start', performance.now()); const [empRes, dashRes] = await Promise.all([
        operationalFetch(employeesUrl, undefined, 0),
        operationalFetch(dashboardUrl, undefined, 0)
      ]);

      if (!empRes.ok) {
        const errText = await empRes.text().catch(() => 'no text');
        throw new Error(`Employees fetch failed: ${empRes.status} ${empRes.statusText} - ${errText}`);
      }
      if (!dashRes.ok) {
        const errText = await dashRes.text().catch(() => 'no text');
        throw new Error(`Dashboard fetch failed: ${dashRes.status} ${dashRes.statusText} - ${errText}`);
      }

      console.log('[PERF] api_responses_received', performance.now()); const empData: EmployeeDetail[] = (await empRes.json()).map((employee: EmployeeDetail) => hideGps(employee.id, employee.lastKnownLocation?.timestamp || employee.lastSeen) ? { ...employee, lastKnownLocation: null, lastLocation: null, lastSeen: null, checkinLocation: null, checkoutLocation: null, trackingStatus: 'PRIVACY_PAUSED' } : employee);
      const dashboard = await dashRes.json();

      setEmployees(prev => {
        if (prev.length === 0) return empData;
        return empData.map(newEmp => {
          const oldEmp = prev.find(e => e.id === newEmp.id);
          if (!oldEmp) return newEmp;
          
          const newTime = newEmp.lastKnownLocation?.timestamp || newEmp.lastSeen;
          const oldTime = oldEmp.lastKnownLocation?.timestamp || oldEmp.lastSeen;
          
          if (canKeepLivePoint(newEmp, oldTime, Date.now()) &&
            ((newTime && oldTime && Date.parse(oldTime) > Date.parse(newTime)) || (!newTime && newEmp.trackingStatus === 'GPS_PENDING'))) {
            // Keep realtime socket state
            return {
              ...newEmp,
              status: oldEmp.status,
              trackingStatus: oldEmp.trackingStatus,
              trackingStatusLabel: oldEmp.trackingStatusLabel,
              isLocationStale: oldEmp.isLocationStale,
              lastKnownLocation: oldEmp.lastKnownLocation,
              lastLocation: oldEmp.lastLocation,
              lastSeen: oldEmp.lastSeen,
              secondsSinceLastGps: oldEmp.secondsSinceLastGps
            };
          }
          return newEmp;
        });
      });

      const initialMarkers: Record<string, LocationData> = {};
      empData.forEach((emp) => {
        const loc = emp.lastKnownLocation || emp.lastLocation;
        if (loc && loc.latitude != null && loc.longitude != null && (['WORKING', 'ACTIVE', 'OVERTIME'].includes(emp.shift?.status || '') || emp.allowTrackingWithoutShift)) {
          initialMarkers[emp.id] = {
            userId: emp.id,
            userName: emp.name,
            latitude: loc.latitude,
            longitude: loc.longitude,
            deviceTime: emp.lastKnownLocation?.timestamp || emp.lastSeen || new Date().toISOString(),
            status: emp.status,
            checkinCountToday: emp.checkinCountToday,
            lastCheckinTime: emp.lastCheckinTime,
            accuracy: loc.accuracy,
            trackingStatus: emp.trackingStatus,
            trackingStatusLabel: emp.trackingStatusLabel,
            isLocationStale: emp.isLocationStale,
            department: emp.department,
            team: emp.team,
            allowTrackingWithoutShift: emp.allowTrackingWithoutShift
          };
        }
      });

      setMarkers(prev => {
        if (Object.keys(prev).length === 0) return initialMarkers;
        const merged = { ...initialMarkers };
        for (const [id, oldMarker] of Object.entries(prev)) {
          const newMarker = merged[id];
          if (!newMarker) {
            // Keep only an admitted point from the current shift and work period.
            const emp = empData.find(e => e.id === id);
            if (canKeepLivePoint(emp, oldMarker.deviceTime, Date.now())) {
              merged[id] = oldMarker;
            }
            continue;
          }
          if (oldMarker && oldMarker.deviceTime && newMarker.deviceTime) {
            if (canKeepLivePoint(empData.find(emp => emp.id === id), oldMarker.deviceTime, Date.now()) && Date.parse(oldMarker.deviceTime) > Date.parse(newMarker.deviceTime)) {
              merged[id] = oldMarker;
            }
          }
        }
        return merged;
      });
      setCheckins((dashboard.recentCheckins || []).filter((item: any) => !hideGps(item.userId, item.deviceTime)));
      setActivities((dashboard.recentActivities || []).map((item: ActivityData) => hideGps(item.userId, item.timestamp) ? { ...item, latitude: undefined, longitude: undefined } : item));

      // Fetch geofences for location matching
      operationalFetch(`${API_URL}/api/v1/admin/geofences`)
        .then(res => res.ok ? res.json() : [])
        .then(data => { if (Array.isArray(data)) setGeofences(data); })
        .catch(() => {});

      setDashboardStats({
        working: dashboard.working,
        idle: dashboard.idle,
        offline: dashboard.offline,
        checkedIn: dashboard.checkedIn,
        notCheckedIn: dashboard.notCheckedIn,
        activeShifts: dashboard.activeShifts,
        liveCount: dashboard.liveCount,
        recentCount: dashboard.recentCount,
        staleCount: dashboard.staleCount,
        offlineTrackingCount: dashboard.offlineTrackingCount,
        notTrackingCount: dashboard.notTrackingCount,
        notStartedCount: dashboard.notStartedCount,
        totalCheckins: dashboard.checkinsToday
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      refreshing.current = false;
      setLoading(false);
      setIsLoaded(true);
      recordUpdate(true);
    }
  };

  // Reconcile missed socket events while visible, including phone background HTTP updates.
  // Socket đang nối thì vị trí đã về tức thì: chỉ cần bù sự kiện lỡ mỗi 45 s (tiết kiệm mạng di động). Mất socket: 15 s như cũ.
  useVisibilityInterval(fetchInitialState, isConnected ? 45_000 : 15_000);

  // B239: tells the server who is on this dashboard (it checks the right to see each person). A phone that is already
  // tracking answers with where it is now, so a person standing still is not shown as lost. Silent while the tab is hidden.
  const watchDashboard = () => {
    const userIds = Object.keys(markers).slice(0, 50);
    if (socket && isConnected && userIds.length && document.visibilityState === 'visible') socket.emit('watch_dashboard', { userIds });
  };
  useVisibilityInterval(watchDashboard, 20_000);
  // The first ask goes out as soon as there is a socket and somebody on the map, not 20 seconds later.
  const hasMarkers = Object.keys(markers).length > 0;
  useEffect(watchDashboard, [socket, isConnected, hasMarkers]);

  useEffect(() => {
    fetchInitialState();

    // Request notification permission for geofence alerts
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleReconnect = () => {
      console.log('[PERF] socket_reconnected, refreshing initial state', performance.now());
      recordUpdate(true);
      fetchInitialState(); // Refresh REST state on reconnect
    };

    const handleLocationUpdate = (data: any) => {
      if (hideGps(data.userId, data.deviceTime)) return;
      recordUpdate();
      console.log(`[Dashboard Socket] Received user_location_update for ${data.userId}: lat=${data.latitude}, lng=${data.longitude}, deviceTime=${data.deviceTime}`);
      let parsedTime: string | null = null;
      if (data.deviceTime) {
        const d = new Date(data.deviceTime);
        if (!isNaN(d.getTime())) {
          parsedTime = d.toISOString();
        }
      }
      
      // Validation tọa độ hợp lệ (-90 đến 90, -180 đến 180)
      if (
        data.latitude == null || data.longitude == null ||
        isNaN(data.latitude) || isNaN(data.longitude) ||
        data.latitude < -90 || data.latitude > 90 ||
        data.longitude < -180 || data.longitude > 180 ||
        (Math.abs(data.latitude) < 1e-6 && Math.abs(data.longitude) < 1e-6)
      ) {
        return; // Bỏ qua sự kiện có tọa độ không hợp lệ
      }
      
      setMarkers((prev) => {
        const prevData = prev[data.userId];

        if (prevData && prevData.deviceTime && parsedTime) {
          const incomingMs = new Date(parsedTime).getTime();
          const prevMs = new Date(prevData.deviceTime).getTime();
          if (incomingMs < prevMs) {
            const distM = (() => {
              if (prevData.latitude == null || prevData.longitude == null) return Infinity;
              const dLat = (data.latitude - prevData.latitude) * 111320;
              const dLng = (data.longitude - prevData.longitude) * 111320 *
                Math.cos(data.latitude * Math.PI / 180);
              return Math.sqrt(dLat * dLat + dLng * dLng);
            })();
            if (distM < 5) {
              console.warn(
                `[Dashboard Socket] Dropped stale user_location_update user=${data.userId} incoming=${parsedTime} prev=${prevData.deviceTime} distM=${distM.toFixed(1)}`
              );
              return prev;
            }
            console.warn(
              `[Dashboard Socket] Applied older deviceTime because marker moved ${distM.toFixed(1)}m user=${data.userId} incoming=${parsedTime} prev=${prevData.deviceTime}`
            );
          }
        }
        
        return {
          ...prev,
          [data.userId]: {
            ...prevData,
            ...data,
            userId: data.userId,
            latitude: data.latitude,
            longitude: data.longitude,
            accuracy: data.accuracy ?? prevData?.accuracy,
            deviceTime: parsedTime || (prevData ? prevData.deviceTime : ''),
            userName: prevData?.userName || (() => { const e = employeesRef.current.find((x) => x.id === data.userId); return e ? e.fullName || e.name || e.username : undefined; })() || data.userId,
            trackingStatus: 'LIVE',
            trackingStatusLabel: 'Trực tuyến',
            isLocationStale: false,
            allowTrackingWithoutShift: data.allowTrackingWithoutShift ?? prevData?.allowTrackingWithoutShift,
          },
        };
      });

      setEmployees((prev) => 
        prev.map((emp) => {
          if (emp.id !== data.userId) return emp;

          const prevTs = emp.lastKnownLocation?.timestamp || emp.lastSeen;
          if (prevTs && parsedTime && new Date(parsedTime).getTime() < new Date(prevTs).getTime()) {
            const prevLat = emp.lastKnownLocation?.latitude ?? emp.lastLocation?.latitude;
            const prevLng = emp.lastKnownLocation?.longitude ?? emp.lastLocation?.longitude;
            if (prevLat != null && prevLng != null) {
              const dLat = (data.latitude - prevLat) * 111320;
              const dLng = (data.longitude - prevLng) * 111320 *
                Math.cos(data.latitude * Math.PI / 180);
              const distM = Math.sqrt(dLat * dLat + dLng * dLng);
              if (distM < 5) return emp;
            }
          }
          
          const finalTime = parsedTime || emp.lastSeen || '';
          
          return {
            ...emp,
            status: 'WORKING',
            trackingStatus: 'LIVE',
            trackingStatusLabel: 'Trực tuyến',
            isLocationStale: false,
            secondsSinceLastGps: 0,
            lastKnownLocation: {
              latitude: data.latitude,
              longitude: data.longitude,
              accuracy: data.accuracy ?? null,
              speed: data.speed ?? null,
              heading: data.heading ?? null,
              timestamp: finalTime,
              isStale: false
            },
            lastLocation: {
              latitude: data.latitude,
              longitude: data.longitude,
              accuracy: data.accuracy ?? null
            },
            lastSeen: finalTime
          };
        })
      );
    };

    const handleHeartbeatUpdate = (data: { userId: string; lastHeartbeatAt: string }) => {
      recordUpdate();
      console.log(`[Dashboard Socket] Received user_heartbeat_update for ${data.userId}: ${data.lastHeartbeatAt}`);
      setEmployees((prev) => 
        prev.map((emp) => {
          if (emp.id !== data.userId) return emp;
          
          // Only update if it's currently STALE or OFFLINE, to avoid overriding LIVE
          let newStatus = emp.trackingStatus;
          let newLabel = emp.trackingStatusLabel;
          
          if (emp.trackingStatus === 'STALE' || emp.trackingStatus === 'OFFLINE') {
             newStatus = 'GPS_STALE_HEARTBEAT_RECENT';
             newLabel = 'Thiết bị vẫn gửi tín hiệu';
          }
          
          return {
            ...emp,
            shift: { ...emp.shift, lastHeartbeatAt: data.lastHeartbeatAt },
            trackingStatus: newStatus,
            trackingStatusLabel: newLabel
          };
        })
      );

      setMarkers((prev) => {
        const prevMarker = prev[data.userId];
        if (!prevMarker) return prev;
        
        let newStatus = prevMarker.trackingStatus;
        let newLabel = prevMarker.trackingStatusLabel;
        
        if (prevMarker.trackingStatus === 'STALE' || prevMarker.trackingStatus === 'OFFLINE') {
           newStatus = 'GPS_STALE_HEARTBEAT_RECENT';
           newLabel = 'Thiết bị vẫn gửi tín hiệu';
        }
        
        return {
           ...prev,
           [data.userId]: {
             ...prevMarker,
             trackingStatus: newStatus,
             trackingStatusLabel: newLabel
           }
        };
      });
    };

    const handleNewCheckin = (data: any) => {
      if (hideGps(data.userId, data.deviceTime)) return;
      recordUpdate();
      const checkinTimeStr = typeof data.deviceTime === 'string' ? data.deviceTime : new Date(data.deviceTime || Date.now()).toISOString();
      setCheckins((prev) => [data, ...prev]);
      setActivities((prev) => [
        {
          id: data.id || `checkin_${Date.now()}`,
          userId: data.userId,
          userName: data.userName || data.user?.fullName || data.user?.username || 'Nhân viên',
          type: 'CHECK_IN',
          timestamp: checkinTimeStr,
          latitude: data.latitude,
          longitude: data.longitude,
          hasPhoto: !!data.imageUrl,
        },
        ...prev,
      ]);
      setDashboardStats((prev: any) => prev ? { ...prev, totalCheckins: prev.totalCheckins + 1 } : prev);
      
      // Update checkin count for marker and employee
      setMarkers((prev) => {
        const prevData = prev[data.userId];
        if (!prevData) return prev;
        return {
          ...prev,
          [data.userId]: {
            ...prevData,
            checkinCountToday: (prevData.checkinCountToday || 0) + 1,
            lastCheckinTime: checkinTimeStr
          }
        };
      });

      setEmployees((prev) =>
        prev.map((emp) => {
          if (emp.id !== data.userId) return emp;
          return {
            ...emp,
            checkinCountToday: (emp.checkinCountToday || 0) + 1,
            lastCheckinTime: checkinTimeStr
          };
        })
      );
    };

    const handleUserPresence = (data: { userId: string; isOnline: boolean }) => {
      recordUpdate();
      const status = data.isOnline ? 'ONLINE' : 'BACKGROUND';
      setEmployees(prev => prev.map(emp => emp.id === data.userId ? { ...emp, status } : emp));
      setMarkers(prev => {
        const marker = prev[data.userId];
        if (!marker) return prev;
        return { ...prev, [data.userId]: { ...marker, status, socketDisconnectedAt: data.isOnline ? null : Date.now(), isBackgroundActive: false } };
      });
    };

    const handleGeofenceViolation = (data: any) => {
      if (hideGps(data.userId, data.timestamp)) return;
      recordUpdate();
      setActivities((prev) => {
        const violation: ActivityData = {
          id: 'violation_' + Date.now() + Math.random(),
          type: 'GEOFENCE_VIOLATION' as const,
          userId: data.userId,
          userName: data.userName,
          latitude: data.latitude,
          longitude: data.longitude,
          timestamp: data.timestamp,
        };
        return [violation, ...prev].slice(0, 20);
      });
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('Cảnh báo Vượt rào!', {
          body: `${data.userName} đã di chuyển ra ngoài khu vực cho phép.`,
          icon: '/favicon.ico'
        });
      }
    };

    const handleNewActivity = (data: ActivityData) => {
      if (hideGps(data.userId, data.timestamp)) data = { ...data, latitude: undefined, longitude: undefined };
      recordUpdate();
      setActivities((prev) => {
        const exists = prev.find(a => a.id === data.id);
        if (exists) return prev;
        return [data, ...prev].slice(0, 20);
      });
      
      const eventTimeStr = typeof data.timestamp === 'string' ? data.timestamp : new Date(data.timestamp).toISOString();

      if (data.type === 'START_SHIFT') {
        setEmployees(prev => prev.map(emp => {
          if (emp.id === data.userId) {
            return {
              ...emp,
              status: 'WORKING',
              shift: {
                ...emp.shift,
                status: 'WORKING',
                startTime: eventTimeStr
              }
            };
          }
          return emp;
        }));
        setMarkers(prev => {
          const prevData = prev[data.userId];
          if (!prevData) return prev;
          return {
            ...prev,
            [data.userId]: {
              ...prevData,
              status: 'WORKING'
            }
          };
        });
      } else if (data.type === 'END_SHIFT') {
        setEmployees(prev => prev.map(emp => {
          if (emp.id === data.userId) {
            return {
              ...emp,
              status: 'ONLINE',
              shift: {
                ...emp.shift,
                status: 'ENDED',
                endTime: eventTimeStr
              }
            };
          }
          return emp;
        }));
        setMarkers(prev => {
          const newMarkers = { ...prev };
          const emp = employees.find(e => e.id === data.userId);
          // PRIVACY ENFORCEMENT: Remove live location marker when shift ends UNLESS allowTrackingWithoutShift is true
          if (!emp?.allowTrackingWithoutShift && !prev[data.userId]?.allowTrackingWithoutShift) {
            delete newMarkers[data.userId];
          }
          return newMarkers;
        });
      }
    };

    const handleGpsPrivacy = (data: { userId: string; paused: boolean; changedAt?: string }) => {
      gpsPrivacyRef.current.set(data.userId, { paused: data.paused, changedAt: Date.parse(data.changedAt || '') || Date.now() });
      setMarkers(prev => { const next = { ...prev }; delete next[data.userId]; return next; });
      setEmployees(prev => prev.map(employee => employee.id === data.userId ? { ...employee, lastKnownLocation: null, lastLocation: null, checkinLocation: null, checkoutLocation: null, lastSeen: null, trackingStatus: 'PRIVACY_PAUSED', trackingStatusLabel: 'Tạm dừng để bảo vệ riêng tư' } : employee));
      setCheckins(prev => prev.filter(item => item.userId !== data.userId));
      setActivities(prev => prev.map(item => item.userId === data.userId ? { ...item, latitude: undefined, longitude: undefined } : item));
      void fetchInitialState();
    };
    socket.on('user_tracking_privacy', handleGpsPrivacy);
    socket.on('user_location_update', handleLocationUpdate);
    socket.on('user_heartbeat_update', handleHeartbeatUpdate);
    socket.on('new_checkin', handleNewCheckin);
    socket.on('user_presence', handleUserPresence);
    socket.on('geofence_violation', handleGeofenceViolation);
    socket.on('new_activity', handleNewActivity);
    socket.io?.on('reconnect', handleReconnect);

    return () => {
      socket.off('user_tracking_privacy', handleGpsPrivacy);
      socket.off('user_location_update', handleLocationUpdate);
      socket.off('user_heartbeat_update', handleHeartbeatUpdate);
      socket.off('new_checkin', handleNewCheckin);
      socket.off('user_presence', handleUserPresence);
      socket.off('geofence_violation', handleGeofenceViolation);
      socket.off('new_activity', handleNewActivity);
      socket.io?.off('reconnect', handleReconnect);
    };
  }, [socket]);

  const isInitialLoading = !isLoaded && loading;

  return { markers: signals.markers, employees: signals.employees, checkins, activities, geofences, dashboardStats, socket, loading, isLoaded, isInitialLoading, error, connectionStatus, lastUpdatedAt, refetch: fetchInitialState };
}
