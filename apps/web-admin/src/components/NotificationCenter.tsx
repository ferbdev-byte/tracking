'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback, useSyncExternalStore } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  Calendar,
  FileText,
  WifiOff,
  MapPinOff,
  AlertTriangle,
  Clock,
  CheckCheck,
  Sparkles,
  Wrench,
  Zap,
  Shield,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  X,
  Banknote,
} from 'lucide-react';
import { getUserInfo, getToken, authFetch, canViewPayroll } from '@/lib/auth';
import { operationalFetch } from '@/lib/operationalCache';
import { useVisibilityInterval } from '@/hooks/useVisibilityInterval';
import { useSocket } from '@/components/providers/SocketProvider';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import { findGeofenceForPoint, Geofence } from '@/lib/geoUtils';
import {
  isAdminRole,
  getUnifiedEmployeeStatus,
} from '@/lib/trackingStatusUtils';
import { EmployeeDetail } from '@/hooks/useRealtimeTracking';
import { SYSTEM_CHANGELOG, ChangelogItem } from '@/content/changelog';
import './ui/lucian-074.css';
import styles from './NotificationCenter.module.css';
import { useTrackingPrivacyClock } from '@/hooks/useTrackingPrivacyClock';
import { isGpsDisplayWindow, isPrivateSignal } from '@/lib/shiftPrivacy';
import { deduplicateNotices, noticeGroup, noticeAction, type NoticeGroup } from '@/lib/notificationFeed';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export type NotificationSeverity = 'high' | 'medium' | 'info';

export interface AppNotification {
  id: string;
  type:
    | 'LEAVE_REQUEST'
    | 'DAILY_REPORT'
    | 'LOST_HEARTBEAT'
    | 'GEOFENCE_VIOLATION'
    | 'FORGOT_END_SHIFT'
    | 'OVERTIME'
    | 'PAYROLL'
    | 'SYSTEM_MESSAGE';
  title: string;
  description: string;
  timestamp: string; // ISO String
  severity: NotificationSeverity;
  employeeId?: string;
  employeeName?: string;
  actionUrl: string;
}

// Config icon và màu sắc cho từng loại thông báo
const NOTIF_CONFIG: Record<
  AppNotification['type'],
  {
    icon: React.ElementType;
    badgeLabel: string;
    badgeClass: string;
  }
> = {
  PAYROLL: { icon: Banknote, badgeLabel: 'Công & Lương', badgeClass: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/30' },
  SYSTEM_MESSAGE: { icon: Shield, badgeLabel: 'Hệ thống', badgeClass: 'text-blue-400 bg-blue-400/10 border-blue-400/30' },
  LEAVE_REQUEST: {
    icon: Calendar,
    badgeLabel: 'Đơn phép',
    badgeClass: 'text-amber-400 bg-amber-400/10 border-amber-400/30',
  },
  DAILY_REPORT: {
    icon: FileText,
    badgeLabel: 'Báo cáo',
    badgeClass: 'text-blue-400 bg-blue-400/10 border-blue-400/30',
  },
  LOST_HEARTBEAT: {
    icon: WifiOff,
    badgeLabel: 'Mất tín hiệu',
    badgeClass: 'text-rose-400 bg-rose-400/10 border-rose-400/30',
  },
  GEOFENCE_VIOLATION: {
    icon: MapPinOff,
    badgeLabel: 'Ngoài vùng',
    badgeClass: 'text-rose-400 bg-rose-400/10 border-rose-400/30',
  },
  FORGOT_END_SHIFT: {
    icon: AlertTriangle,
    badgeLabel: 'Chưa chốt ca',
    badgeClass: 'text-orange-400 bg-orange-400/10 border-orange-400/30',
  },
  OVERTIME: {
    icon: Clock,
    badgeLabel: 'Tăng ca',
    badgeClass: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/30',
  },
};

const CHANGELOG_TYPE_CONFIG: Record<
  ChangelogItem['type'],
  {
    icon: React.ElementType;
    color: string;
    bgColor: string;
    label: string;
  }
> = {
  feature: {
    icon: Sparkles,
    color: 'text-blue-400',
    bgColor: 'rgba(59,130,246,0.15)',
    label: 'Tính năng mới',
  },
  fix: {
    icon: Wrench,
    color: 'text-emerald-400',
    bgColor: 'rgba(52,211,153,0.15)',
    label: 'Sửa lỗi',
  },
  improvement: {
    icon: Zap,
    color: 'text-amber-400',
    bgColor: 'rgba(251,191,36,0.15)',
    label: 'Cải tiến',
  },
  security: {
    icon: Shield,
    color: 'text-rose-400',
    bgColor: 'rgba(248,113,113,0.15)',
    label: 'Bảo mật',
  },
};

/**
 * Format thời gian tương đối theo giờ thực tế Việt Nam
 */
function formatRelativeTimeVN(dateInput?: string | number | Date | null): string {
  if (!dateInput) return 'Vừa xong';
  const timeMs = new Date(dateInput).getTime();
  if (isNaN(timeMs)) return 'Vừa xong';

  const diffSec = Math.max(0, Math.floor((Date.now() - timeMs) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ngày trước`;

  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timeMs));
}

// Helper external store cho Auth User Info
let cachedUserInfoRaw = '';
let cachedUserInfo: { username: string; role: string } | null = null;

function getUserInfoSnapshot(): { username: string; role: string } | null {
  if (typeof window === 'undefined') return null;
  const info = getUserInfo();
  const raw = `${getToken()}:${JSON.stringify(info)}`;
  if (raw !== cachedUserInfoRaw) {
    cachedUserInfoRaw = raw;
    cachedUserInfo = info;
  }
  return cachedUserInfo;
}

function subscribeUserInfo(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener('auth-account-changed', handler);
  window.addEventListener('auth-logout', handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener('auth-account-changed', handler);
    window.removeEventListener('auth-logout', handler);
  };
}

const emptySubscribe = () => () => {};

export default function NotificationCenter() {
  const router = useRouter();
  const pathname = usePathname();
  const { socket } = useSocket();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'notifications' | 'changelog'>('notifications');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Đồng bộ client-side storage an toàn bằng useSyncExternalStore (không gây hydration mismatch, không dùng setTimeout)
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const userInfo = useSyncExternalStore(
    subscribeUserInfo,
    getUserInfoSnapshot,
    () => null
  );

  const privacyNow = useTrackingPrivacyClock(60000);
  const [feedToken, setFeedToken] = useState<string | null>(null);
  const currentNotifications = feedToken === getToken() ? notifications.filter(item => isGpsDisplayWindow(privacyNow) || !['LOST_HEARTBEAT', 'GEOFENCE_VIOLATION'].includes(item.type)) : [];
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [readSyncReady, setReadSyncReady] = useState(false);
  const [readSaving, setReadSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [lastUpdated, setLastUpdated] = useState('');
  const [group, setGroup] = useState<NoticeGroup>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const requestGeneration = useRef(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && dialog && !dialog.open) dialog.showModal();
    if (!isOpen && dialog?.open) dialog.close();
  }, [isOpen]);

  const containerRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef(false);

  // Đóng khi click ngoài dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 2. Fetch và đồng bộ dữ liệu thông báo thật
  const fetchOperationalNotifications = useCallback(async (isSilent = false, maxAgeMs?: number) => {
    if (isFetchingRef.current) return;
    if (!getToken()) return;
    isFetchingRef.current = true;
    const generation = ++requestGeneration.current;
    const requestToken = getToken();
    if (!isSilent) setIsLoading(true);

    const todayStr = getTodayDateStringGMT7();
    const now = new Date();
    // Tính phút trong ngày theo giờ VN (UTC+7)
    const vnHours = (now.getUTCHours() + 7) % 24;
    const currentDayMinutes = vnHours * 60 + now.getUTCMinutes();
    const isAfter1730 = currentDayMinutes >= 1050; // 17:30

    try {
      const curUser = userInfo || getUserInfo();
      const canManageLeaves = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'IT'].includes(curUser?.role || '');

      // Fetch song song các nguồn API có sẵn (geofences chỉ fetch nếu chưa có cache)
      const [leavesRes, reportsRes, dashboardRes, geofencesRes, storedRes, payrollRes] = await Promise.all([
        canManageLeaves ? operationalFetch(`${API_URL}/api/v1/leaves`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null) : Promise.resolve(null),
        operationalFetch(`${API_URL}/api/v1/reports?date=${todayStr}`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null),
        operationalFetch(`${API_URL}/api/v1/admin/dashboard`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null),
        operationalFetch(`${API_URL}/api/v1/admin/geofences`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null),
        authFetch(`${API_URL}/api/v1/notifications/my`, { signal: AbortSignal.timeout(20000) }).catch(() => null),
        canViewPayroll(curUser?.role) ? operationalFetch(`${API_URL}/api/v1/admin/payroll/periods`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null) : Promise.resolve(null),
      ]);

      const items: AppNotification[] = [];

      // A. Đơn xin nghỉ phép mới (chỉ hiện cho Admin/Quản lý)
      if (leavesRes && leavesRes.ok) {
        const leavesData = await leavesRes.json();
        const leaveList: Array<{
          id: string;
          status?: string;
          startDate?: string;
          endDate?: string;
          reason?: string;
          type?: string;
          createdAt?: string;
          userId?: string;
          user?: {
            fullName?: string;
            username?: string;
          };
        }> = Array.isArray(leavesData) ? leavesData : leavesData.data || [];
        for (const l of leaveList) {
          if (l.status === 'PENDING') {
            const empName = l.user?.fullName || l.user?.username || 'Nhân viên';
            const startD = l.startDate ? l.startDate.split('T')[0] : '';
            const endD = l.endDate ? l.endDate.split('T')[0] : '';
            const dateRange = startD === endD ? startD : `${startD} đến ${endD}`;
            const leaveType = ({ ANNUAL: 'Nghỉ phép năm', SICK: 'Nghỉ ốm', UNPAID: 'Nghỉ không lương', OTHER: 'Nghỉ khác' } as Record<string, string>)[l.type || ''] || 'Nghỉ phép';
            const desc = l.reason
              ? `${leaveType}: ${l.reason} (${dateRange})`
              : `${leaveType} (${dateRange})`;

            items.push({
              id: `leave_${l.id}`,
              type: 'LEAVE_REQUEST',
              title: `${empName} nộp đơn xin phép`,
              description: desc,
              timestamp: l.createdAt || new Date().toISOString(),
              severity: 'medium',
              employeeId: l.userId,
              employeeName: empName,
              actionUrl: `/leaves?request=${encodeURIComponent(l.id)}`,
            });
          }
        }
      }

      // B. Báo cáo ngày mới nộp
      if (reportsRes && reportsRes.ok) {
        const reportsData = await reportsRes.json();
        const reportList: Array<{
          id?: string;
          content?: string;
          date?: string;
          updatedAt?: string;
          createdAt?: string;
          userId?: string;
          user?: {
            fullName?: string;
            username?: string;
          };
        }> = Array.isArray(reportsData) ? reportsData : reportsData.data || [];
        for (const r of reportList) {
          const empName = r.user?.fullName || r.user?.username || 'Nhân viên';
          const contentPreview = r.content
            ? r.content.length > 70
              ? r.content.slice(0, 70) + '...'
              : r.content
            : 'Đã hoàn thành báo cáo ngày';

          items.push({
            id: `report_${r.id || `${r.userId}_${todayStr}`}`,
            type: 'DAILY_REPORT',
            title: `${empName} đã nộp báo cáo ngày`,
            description: contentPreview,
            timestamp: r.updatedAt || r.createdAt || new Date().toISOString(),
            severity: 'info',
            employeeId: r.userId,
            employeeName: empName,
            actionUrl: `/reports?tab=daily&date=${r.date?.slice(0, 10) || todayStr}&report=${encodeURIComponent(r.id || '')}`,
          });
        }
      }

      // C. Phân tích trạng thái từ Dashboard & Geofence
      let geofenceList: Geofence[] = [];
      if (geofencesRes && geofencesRes.ok) {
        const gfData = await geofencesRes.json();
        if (Array.isArray(gfData)) {
          geofenceList = gfData;
        }
      }

      if (dashboardRes && dashboardRes.ok) {
        const dashData = await dashboardRes.json();
        const employees: Array<
          EmployeeDetail & {
            lastKnownLocation?: { timestamp?: string };
            lastSeen?: string;
          }
        > = Array.isArray(dashData.employees) ? dashData.employees : [];
        const checkins: Array<{
          id?: string;
          userId?: string;
          deviceTime?: string;
          latitude?: number;
          longitude?: number;
          startLatitude?: number;
          startLongitude?: number;
        }> = Array.isArray(dashData.checkins) ? dashData.checkins : [];

        // Checkin mới nhất theo từng nhân viên
        const latestCheckinMap = new Map<string, {
          id?: string;
          userId?: string;
          deviceTime?: string;
          latitude?: number;
          longitude?: number;
          startLatitude?: number;
          startLongitude?: number;
        }>();
        for (const chk of checkins) {
          if (!chk.userId) continue;
          const existing = latestCheckinMap.get(chk.userId);
          if (!existing || new Date(chk.deviceTime || 0).getTime() > new Date(existing.deviceTime || 0).getTime()) {
            latestCheckinMap.set(chk.userId, chk);
          }
        }

        for (const emp of employees) {
          // Bỏ qua tài khoản Admin/Super Admin theo đúng logic hệ thống
          if (isAdminRole(emp.role, emp.roleName)) continue;

          const empName = emp.fullName || emp.name || emp.username || 'Nhân viên';
          const unified = getUnifiedEmployeeStatus(emp);
          const shift = emp.shift || {};
          const isWorking = shift.status === 'WORKING' || unified.isWorking;
          const chk = latestCheckinMap.get(emp.id);

          // 1. Mất tín hiệu > 15 phút khi đang trong ca
          if (curUser?.role === 'IT' && isWorking && isGpsDisplayWindow(Date.now()) && !isPrivateSignal(shift.status)) {
            const isStale =
              unified.category === 'STALE' ||
              unified.category === 'OFFLINE' ||
              emp.isLocationStale === true;

            if (isStale && Date.now() - Date.parse(emp.lastKnownLocation?.timestamp || emp.lastSeen || '') >= 15 * 60000) {
              const lastSignalTime = emp.lastKnownLocation?.timestamp || emp.lastSeen || new Date().toISOString();
              items.push({
                id: `heartbeat_${emp.id}_${lastSignalTime}`,
                type: 'LOST_HEARTBEAT',
                title: `${empName} mất tín hiệu GPS`,
                description: 'Chưa nhận được tín hiệu trên 15 phút trong giờ theo dõi. Cần kiểm tra thiết bị/kết nối; không phải kết luận nghỉ làm.',
                timestamp: lastSignalTime,
                severity: 'high',
                employeeId: emp.id,
                employeeName: empName,
                actionUrl: `/?employee=${emp.id}`,
              });
            }
          }

          // 2. Check-in ngoài vùng Geofence
          if (isGpsDisplayWindow(Date.now()) && !isPrivateSignal(shift.status) && chk && geofenceList.length > 0) {
            const lat = chk.latitude ?? chk.startLatitude;
            const lng = chk.longitude ?? chk.startLongitude;
            if (lat != null && lng != null) {
              const matched = findGeofenceForPoint(lat, lng, geofenceList);
              if (!matched) {
                items.push({
                  id: `geofence_${chk.id || `${emp.id}_${chk.deviceTime}`}`,
                  type: 'GEOFENCE_VIOLATION',
                  title: `${empName} check-in ngoài vùng`,
                  description: 'Tọa độ check-in hiện trường nằm ngoài ranh giới công trình cho phép',
                  timestamp: chk.deviceTime || new Date().toISOString(),
                  severity: 'high',
                  employeeId: emp.id,
                  employeeName: empName,
                  actionUrl: `/?employee=${emp.id}`,
                });
              }
            }
          }

          // 3. Quá 17:30 ca thường chưa kết thúc (nghi quên chốt ca)
          if (isAfter1730 && isWorking) {
            const sDate = shift.startTime ? new Date(shift.startTime) : null;
            const sMin = sDate ? ((sDate.getUTCHours() + 7) % 24) * 60 + sDate.getUTCMinutes() : 0;
            if (sMin < 1050) {
              items.push({
                id: `forgot_end_${emp.id}_${todayStr}`,
                type: 'FORGOT_END_SHIFT',
                title: `${empName} chưa kết thúc ca`,
                description: 'Đã quá 17:30 ca làm thường chưa được kết thúc (hệ thống sẽ tự động chốt)',
                timestamp: shift.startTime || new Date().toISOString(),
                severity: 'medium',
                employeeId: emp.id,
                employeeName: empName,
                actionUrl: `/?employee=${emp.id}`,
              });
            }
          }

          // 4. Bắt đầu tăng ca sau 17:30
          if (isAfter1730 && isWorking) {
            items.push({
              id: `overtime_${emp.id}_${todayStr}`,
              type: 'OVERTIME',
              title: `${empName} đang làm tăng ca`,
              description: 'Nhân viên đang tiếp tục làm việc tăng ca sau khung giờ 17:30',
              timestamp: new Date().toISOString(),
              severity: 'info',
              employeeId: emp.id,
              employeeName: empName,
              actionUrl: `/?employee=${emp.id}`,
            });
          }
        }
      }

      // Stored notifications are already scoped to this account by the server.
      if (storedRes?.ok) {
        const payload = await storedRes.json();
        for (const row of (Array.isArray(payload.data) ? payload.data : [])) {
          if (row.type === 'WEB_READ_RECEIPT') continue;
          const payroll = /PAYROLL|SALARY|TIMESHEET/.test(row.type || '');
          const periodId = typeof row.type === 'string' && row.type.startsWith('WEB_PAYROLL_') ? row.type.split(':')[1] : '';
          const operatorNotice = !!periodId;
          items.push({ id: `stored_${row.id}`, type: payroll ? 'PAYROLL' : 'SYSTEM_MESSAGE', title: row.title || 'Thông báo hệ thống', description: operatorNotice ? row.body || '' : payroll ? 'Mở Công & Lương để kiểm tra tài liệu trong phạm vi tài khoản của bạn.' : row.body || '', timestamp: row.timestamp, severity: 'info', actionUrl: periodId ? `/payroll/${encodeURIComponent(periodId)}` : payroll ? '/timesheets?tab=payroll' : '/help#notifications' });
        }
      }
      if (payrollRes?.ok) {
        const payload = await payrollRes.json();
        const periods = Array.isArray(payload) ? payload : Array.isArray(payload.data) ? payload.data : [];
        for (const period of periods) {
          const time = period.updatedAt || period.createdAt;
          if (!time || Date.parse(time) < Date.now() - 30 * 86400000) continue;
          const status = period.status === 'PUBLISHED' ? 'Bảng công đã phát hành' : period.status === 'REVOKED' ? 'Bảng công đã thu hồi' : 'Kỳ công đang nháp';
          items.push({ id: `payroll_${period.id}_${period.status}_${time}`, type: 'PAYROLL', title: `${status} · ${period.month}/${period.year}`, description: `${period.name || 'Kỳ công'} · ${Number(period.slipCount) || 0} phiếu. Đây là trạng thái hiện tại của kỳ, không phải xác nhận chuyển tiền.`, timestamp: time, severity: period.status === 'REVOKED' ? 'medium' : 'info', actionUrl: `/payroll/${encodeURIComponent(period.id)}` });
        }
      }
      const capped = deduplicateNotices(items);
      const readResponse = await authFetch(`${API_URL}/api/v1/notifications/web/read-state`, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys: capped.map(item => item.id) }) });
      const readPayload = readResponse.ok ? await readResponse.json() : null;
      if (generation !== requestGeneration.current || requestToken !== getToken()) return;
      const cloudReady = Array.isArray(readPayload?.readKeys);
      setReadSyncReady(cloudReady);
      if (cloudReady) setReadIds(previous => new Set([...previous, ...readPayload.readKeys]));
      const sources = [reportsRes, dashboardRes, storedRes, geofencesRes, ...(canManageLeaves ? [leavesRes] : []), ...(canViewPayroll(curUser?.role) ? [payrollRes] : [])];
      const failures = sources.some(response => !response || (!response.ok && response.status !== 403));
      setLoadError(!cloudReady ? 'Chưa đồng bộ được trạng thái đã đọc. Bạn vẫn có thể mở công việc.' : failures || sources.every(response => !response?.ok) ? 'Một số nguồn chưa tải được. Danh sách có thể chưa đầy đủ.' : '');
      setFeedToken(requestToken);
      setNotifications(capped);
      setLastUpdated(new Date().toISOString());
    } catch {
      if (generation === requestGeneration.current && requestToken === getToken()) setLoadError('Không tải được thông báo. Vui lòng thử Làm mới.');
    } finally {
      if (generation === requestGeneration.current) {
        setIsLoading(false);
        isFetchingRef.current = false;
      }
    }
  }, [userInfo]);

  // Initial fetch
  useEffect(() => {
    const execute = async () => {
      await fetchOperationalNotifications(true);
    };
    setFeedToken(null); setNotifications([]); setReadIds(new Set()); setReadSyncReady(false); setReadSaving(false); setLoadError(''); setLastUpdated('');
    void execute();
    return () => { requestGeneration.current++; isFetchingRef.current = false; };
  }, [fetchOperationalNotifications]);

  // Periodic 60s background poll (maxAgeMs = 10s cho poll định kỳ, undefined khi quay lại tab)
  useVisibilityInterval((isPeriodic) => {
    fetchOperationalNotifications(true, isPeriodic ? 10000 : undefined);
  }, 60000);

  // 3. Lắng nghe Socket sự kiện thời gian thực
  useEffect(() => {
    if (!socket) return;

    let lastSocketRefresh = 0;
    const handleNewCheckin = () => {
      if (document.hidden || Date.now() - lastSocketRefresh < 20000) return;
      lastSocketRefresh = Date.now();
      void fetchOperationalNotifications(true, 0);
    };

    const handleGeofenceViolation = handleNewCheckin;

    const handleActivity = (data: { type?: string }) => {
      if (data?.type === 'START_SHIFT' || data?.type === 'END_SHIFT') {
        void fetchOperationalNotifications(true);
      }
    };

    socket.on('connect', handleNewCheckin);
    socket.on('user_location_update', handleNewCheckin);
    socket.on('new_checkin', handleNewCheckin);
    socket.on('geofence_violation', handleGeofenceViolation);
    socket.on('new_activity', handleActivity);

    return () => {
      socket.off('connect', handleNewCheckin);
      socket.off('user_location_update', handleNewCheckin);
      socket.off('new_checkin', handleNewCheckin);
      socket.off('geofence_violation', handleGeofenceViolation);
      socket.off('new_activity', handleActivity);
    };
  }, [socket, fetchOperationalNotifications]);

  // Số lượng chưa đọc
  const unreadCount = useMemo(() => {
    return currentNotifications.filter((n) => !readIds.has(n.id)).length;
  }, [currentNotifications, readIds]);

  // Chỉ hiển thị số lượng chưa đọc khi đã đọc xong trạng thái từ client storage (isHydrated)
  // Ngăn chặn hoàn toàn hiện tượng nháy số huy hiệu (flash of unread badge)
  const effectiveUnreadCount = isHydrated ? unreadCount : 0;
  const isBadgeVisible = isHydrated && effectiveUnreadCount > 0;

  const persistReadIds = async (keys: string[]) => {
    if (!readSyncReady || readSaving || !keys.length) return;
    const token = getToken();
    setReadSaving(true);
    try {
      const response = await authFetch(`${API_URL}/api/v1/notifications/web/read`, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys }) });
      if (!response.ok) throw new Error('read state');
      if (token !== getToken()) return;
      setReadIds(previous => new Set([...previous, ...keys]));
      setLoadError(previous => previous.startsWith('Chưa lưu') ? '' : previous);
    } catch { if (token === getToken()) setLoadError('Chưa lưu được trạng thái đã đọc. Hãy thử lại.'); }
    finally { if (token === getToken()) setReadSaving(false); }
  };
  const visibleNotifications = currentNotifications.filter(item => (group === 'all' || noticeGroup(item.type) === group) && (!unreadOnly || !readIds.has(item.id)));
  const handleMarkAllRead = () => { void persistReadIds(visibleNotifications.filter(item => !readIds.has(item.id)).map(item => item.id)); };
  const handleItemClick = (item: AppNotification) => {
    if (!readIds.has(item.id)) void persistReadIds([item.id]);

    // 2. Đóng popup
    setIsOpen(false);

    // 3. Điều hướng tới trang hoặc mở chi tiết nhân viên
    if (item.actionUrl.startsWith('/?employee=')) {
      const empId = item.employeeId;
      if (pathname === '/') {
        // Nếu đã ở trang Dashboard, phát custom event mở modal nhân viên
        if (empId) {
          window.dispatchEvent(new CustomEvent('select-dashboard-employee', { detail: { id: empId } }));
        }
      } else {
        router.push(item.actionUrl);
      }
    } else {
      router.push(item.actionUrl);
      window.dispatchEvent(new CustomEvent('notification-open-record', { detail: item.actionUrl }));
    }
  };

  return (
    <div className="relative ux u074" ref={containerRef}>
      {/* Nút Chuông Thông Báo Lucian 074 */}
      <button
        type="button"
        ref={bellRef}
        onClick={() => { setIsOpen(!isOpen); if (!isOpen) void fetchOperationalNotifications(false, 0); }}
        className={`u074-bell relative ${isBadgeVisible ? 'ring' : ''}`}
        aria-expanded={isOpen}
        aria-label={`Trung tâm thông báo, ${effectiveUnreadCount} chưa đọc`}
        title="Trung tâm thông báo"
      >
        {isBadgeVisible && (
          <span
            className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-orange-500 animate-ping pointer-events-none"
            aria-hidden="true"
          />
        )}
        <svg viewBox="0 0 22 22" aria-hidden="true">
          <path d="M5.5 15V10a5.5 5.5 0 0 1 11 0v5l1.5 1.5h-14zM9 18.5a2 2 0 0 0 4 0" />
        </svg>
        <span
          className={`u074-badge ${!isBadgeVisible ? 'zero' : ''}`}
          aria-hidden="true"
        >
          {isBadgeVisible ? (effectiveUnreadCount > 99 ? '99+' : effectiveUnreadCount) : ''}
        </span>
      </button>

      {/* Popover Dropdown Panel */}
      {isOpen && (
        <dialog ref={dialogRef} aria-label="Trung tâm thông báo" className={styles.drawer} onCancel={() => setIsOpen(false)} onClose={() => { setIsOpen(false); bellRef.current?.focus(); }} onClick={event => { if (event.target === dialogRef.current) setIsOpen(false); }}>
          {/* Header với 2 Tab */}
          <div className="p-3 border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)]/50 shrink-0">
            <div className="flex items-center justify-between mb-2 px-1">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-[var(--fp-text-primary)] text-sm">Trung tâm thông báo</h3>
                {isBadgeVisible && (
                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-[var(--fp-accent)]/15 text-[var(--fp-accent)] border border-[var(--fp-accent)]/25">
                    {effectiveUnreadCount} chưa đọc
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => fetchOperationalNotifications(false)}
                disabled={isLoading}
                className="p-1 rounded text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] transition-colors disabled:opacity-50"
                title="Làm mới dữ liệu"
              >
                <RefreshCw size={18} className={isLoading ? 'animate-spin' : ''} />
              </button>
            </div>

            <button type="button" aria-label="Đóng trung tâm thông báo" onClick={() => setIsOpen(false)} className="absolute right-12 top-3 p-1 rounded hover:bg-white/10"><X size={18} /></button>
            {/* Navigation 2 Tabs */}
            <div className="grid grid-cols-2 p-0.5 rounded-xl bg-zinc-900 border border-[var(--fp-border)]">
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                className={`py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'notifications'
                    ? 'bg-zinc-800 text-white shadow-sm'
                    : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)]'
                }`}
              >
                <span>Thông báo</span>
                {isBadgeVisible && (
                  <span className="w-2 h-2 rounded-full bg-[var(--fp-accent)]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('changelog')}
                className={`py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'changelog'
                    ? 'bg-zinc-800 text-white shadow-sm'
                    : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-secondary)]'
                }`}
              >
                <span>Hệ thống · Cập nhật</span>
                <span className="text-[10px] px-1 rounded bg-zinc-700 text-zinc-300 font-mono">
                  v{SYSTEM_CHANGELOG[0].version}
                </span>
              </button>
            </div>
          </div>

          {activeTab === 'notifications' && <div className="p-3 space-y-3 border-b border-[var(--fp-border)] shrink-0">
            <div className="grid grid-cols-4 gap-1">{([['action','Cần xử lý'],['payroll','Công & Lương'],['activity','Hoạt động'],['system','Hệ thống']] as const).map(([id,label]) => <button type="button" key={id} aria-pressed={group === id} onClick={() => setGroup(group === id ? 'all' : id)} className="p-2 rounded-xl border border-[var(--fp-border)] text-xs aria-pressed:bg-orange-500/15 aria-pressed:text-orange-400"><strong className="block text-lg">{currentNotifications.filter(item => noticeGroup(item.type) === id).length}</strong>{label}</button>)}</div>
            <div className="flex items-center justify-between text-xs"><button type="button" onClick={() => setGroup('all')} className="text-orange-400">{group === 'all' ? 'Tất cả nhóm' : 'Xem tất cả nhóm'}</button><label className="flex items-center gap-2"><input type="checkbox" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)} />Chỉ chưa đọc</label></div>
            <p className="text-[11px] text-[var(--fp-text-muted)]">Đã đọc không đồng nghĩa đã xử lý. {lastUpdated ? `Kiểm tra lúc ${new Date(lastUpdated).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.` : 'Đang kiểm tra nguồn dữ liệu…'}</p>
          </div>}
          {loadError && <p role="alert" className="p-3 text-xs bg-amber-500/10 text-amber-300">{loadError}</p>}
          {/* TAB 1: THÔNG BÁO VẬN HÀNH */}
          {activeTab === 'notifications' && (
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/60" style={{ scrollbarWidth: 'thin' }}>
              {isLoading && currentNotifications.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--fp-text-muted)] space-y-2">
                  <div className="w-5 h-5 mx-auto border-2 border-zinc-700 border-t-[var(--fp-accent)] rounded-full animate-spin" />
                  <p>Đang kiểm tra thông báo mới...</p>
                </div>
              ) : visibleNotifications.length === 0 ? (
                <div className="py-14 px-4 text-center space-y-2">
                  <div className="w-10 h-10 mx-auto rounded-full bg-zinc-800/80 flex items-center justify-center text-zinc-500">
                    <CheckCircle2 size={20} />
                  </div>
                  <p className="text-sm font-semibold text-white">Không có thông báo trong phạm vi đang xem</p>
                  <p className="text-xs text-[var(--fp-text-muted)] max-w-xs mx-auto">
                    Thử xem tất cả nhóm, tắt Chỉ chưa đọc hoặc Làm mới để kiểm tra lại nguồn dữ liệu.
                  </p>
                </div>
              ) : (
                visibleNotifications.map((item) => {
                  const cfg = NOTIF_CONFIG[item.type] || NOTIF_CONFIG.DAILY_REPORT;
                  const IconComp = cfg.icon;
                  const isRead = readIds.has(item.id);

                  return (
                    <button type="button"
                      key={item.id}
                      onClick={() => handleItemClick(item)}
                      className={`w-full text-left p-4 flex items-start gap-3 cursor-pointer transition-colors relative group hover:bg-zinc-800/40 ${
                        !isRead ? 'bg-zinc-900/60' : 'opacity-85'
                      }`}
                    >
                      {/* Chưa đọc indicator */}
                      {!isRead && (
                        <div
                          className="absolute left-0 top-0 bottom-0 w-1"
                          style={{ background: 'var(--fp-accent)' }}
                        />
                      )}

                      {/* Icon */}
                      <div
                        className={`mt-0.5 p-2 rounded-xl shrink-0 border ${
                          item.severity === 'high'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/25'
                            : item.severity === 'medium'
                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                            : 'bg-blue-500/10 text-blue-400 border-blue-500/25'
                        }`}
                      >
                        <IconComp size={16} />
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4
                            className={`text-xs font-bold leading-5 ${
                              !isRead ? 'text-white' : 'text-[var(--fp-text-secondary)]'
                            }`}
                          >
                            {item.title}
                          </h4>
                          <span
                            className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${cfg.badgeClass}`}
                          >
                            {cfg.badgeLabel}
                          </span>
                        </div>

                        <p className="text-[11px] text-[var(--fp-text-muted)] line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>

                        <div className="flex items-center justify-between pt-0.5 text-[10px] text-zinc-500 font-medium">
                          <time dateTime={item.timestamp} title={new Date(item.timestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}>{formatRelativeTimeVN(item.timestamp)} · {new Date(item.timestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</time>
                          <span className="text-[var(--fp-accent)] flex items-center gap-0.5">
                            {noticeAction(item.type)} <ExternalLink size={10} />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: CẬP NHẬT PHIÊN BẢN (CHANGELOG) */}
          {activeTab === 'changelog' && (
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/60" style={{ scrollbarWidth: 'thin' }}>
              {SYSTEM_CHANGELOG.map((item, idx) => {
                const typeCfg = CHANGELOG_TYPE_CONFIG[item.type] || CHANGELOG_TYPE_CONFIG.feature;

                return (
                  <div key={item.version} className="p-3.5 space-y-1.5 hover:bg-zinc-800/30 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">v{item.version}</span>
                        {idx === 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-[var(--fp-accent)] text-white">
                            Mới nhất
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.2 rounded ${typeCfg.color}`}
                          style={{ background: typeCfg.bgColor }}
                        >
                          {typeCfg.label}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-500 font-mono">
                        {item.releaseDate}
                      </span>
                    </div>

                    <h5 className="text-xs font-semibold text-zinc-200">{item.title}</h5>
                    <p className="text-[11px] text-[var(--fp-text-secondary)] leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div className="p-2.5 bg-[var(--fp-bg-base)]/90 border-t border-[var(--fp-border)] flex items-center justify-between shrink-0">
            {activeTab === 'notifications' && (
              <>
                <span className="text-[11px] text-zinc-500">
                  {visibleNotifications.length}/{currentNotifications.length} mục đã tải
                </span>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={!readSyncReady || readSaving || !visibleNotifications.some(item => !readIds.has(item.id))}
                  className="text-xs font-semibold text-[var(--fp-text-muted)] hover:text-[var(--fp-accent)] transition-colors flex items-center gap-1.5 disabled:opacity-40"
                >
                  <CheckCheck size={14} />
                  <span>{readSaving ? 'Đang lưu…' : 'Đã đọc các mục đang xem'}</span>
                </button>
              </>
            )}
            {activeTab === 'changelog' && (
              <div className="w-full text-center text-[11px] text-zinc-500">
                Lịch sử cập nhật hệ thống FieldPulse
              </div>
            )}
          </div>
        </dialog>
      )}
    </div>
  );
}
