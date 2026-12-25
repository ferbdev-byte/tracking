'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback, useSyncExternalStore } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Bell } from '@/icons';
import { getUserInfo, getToken, authFetch } from '@/lib/auth';
import { operationalFetch } from '@/lib/operationalCache';
import { useVisibilityInterval } from '@/hooks/useVisibilityInterval';
import { useSocket } from '@/components/providers/SocketProvider';
import { getTodayDateStringGMT7 } from '@/lib/dateUtils';
import { canSeeOperationalAlerts } from '@/components/calm/usePendingLeaveCount';
import { findGeofenceForPoint, Geofence } from '@/lib/geoUtils';
import {
  isAdminRole,
  getUnifiedEmployeeStatus,
} from '@/lib/trackingStatusUtils';
import { EmployeeDetail } from '@/hooks/useRealtimeTracking';
import { SYSTEM_CHANGELOG } from '@/content/changelog';
import './ui/lucian-074.css';
import styles from './NotificationCenter.module.css';
import { useTrackingPrivacyClock } from '@/hooks/useTrackingPrivacyClock';
import { isGpsDisplayWindow, isPrivateSignal } from '@/lib/shiftPrivacy';
import { deduplicateNotices, noticeGroup, type NoticeGroup } from '@/lib/notificationFeed';
import { NotificationPanel, type AppNotification, type NotificationSeverity } from '@/components/calm/dialogs/NotificationPanel';

export type { AppNotification, NotificationSeverity };

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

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

/**
 * Trung tâm thông báo (SH-130…155): chuông + ngăn phải 540 px (sheet toàn màn ở mobile).
 * Giữ nguyên mọi nguồn dữ liệu, poll 60 s, socket, đọc-state máy chủ (không localStorage); giao diện theo Calm Enterprise
 * qua `NotificationPanel` (thuần).
 */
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
      // Dữ liệu vận hành chỉ gọi cho vai trò dùng nó; ACCOUNTANT chỉ nhận thông báo của chính mình (notifications/my).
      const canManageLeaves = canSeeOperationalAlerts(curUser?.role);
      const seesOperations = canManageLeaves;

      // Fetch song song các nguồn API có sẵn (geofences chỉ fetch nếu chưa có cache)
      const [leavesRes, reportsRes, dashboardRes, geofencesRes, storedRes] = await Promise.all([
        canManageLeaves ? operationalFetch(`${API_URL}/api/v1/leaves`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null) : Promise.resolve(null),
        seesOperations ? operationalFetch(`${API_URL}/api/v1/reports?date=${todayStr}`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null) : Promise.resolve(null),
        seesOperations ? operationalFetch(`${API_URL}/api/v1/admin/dashboard`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null) : Promise.resolve(null),
        seesOperations ? operationalFetch(`${API_URL}/api/v1/admin/geofences`, { signal: AbortSignal.timeout(20000) }, maxAgeMs).catch(() => null) : Promise.resolve(null),
        authFetch(`${API_URL}/api/v1/notifications/my`, { signal: AbortSignal.timeout(20000) }).catch(() => null),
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
          // Biến động số dư → Sổ quỹ ACB; hồ sơ chờ duyệt → Kế toán. Nội dung (số tiền, lệch ACB) hiện nguyên văn.
          // Nhắc việc kế toán (đợt 5): công nợ đến hạn, thiếu chứng từ → Hôm nay (Cần bạn xem). Không còn nhắc sao kê: sao kê chỉ SUPER_ADMIN làm (06/11/2026).
          // Biến động ACB (07/11/2026): the keeper's reminder of movements waiting for a press opens Biến động ACB itself.
          const accounting = row.type === 'ACCOUNTING_CASH' ? '/accounting/cashbook' : row.type === 'ACCOUNTING_REVIEW' ? '/accounting?muc=hom-nay' : row.type === 'ACCOUNTING_REMINDER' ? (row.resourceId === 'BANK_FEED' ? '/accounting/feed' : '/accounting?muc=hom-nay') : '';
          items.push({ id: `stored_${row.id}`, type: payroll ? 'PAYROLL' : 'SYSTEM_MESSAGE', title: row.title || 'Thông báo hệ thống', description: operatorNotice ? row.body || '' : payroll ? 'Mở Công & Lương để kiểm tra tài liệu trong phạm vi tài khoản của bạn.' : row.body || '', timestamp: row.timestamp, severity: accounting && /LỆCH/.test(row.body || '') ? 'high' : 'info', actionUrl: accounting || (periodId ? `/payroll/${encodeURIComponent(periodId)}` : payroll ? '/timesheets?tab=payroll' : '/help#notifications') });
        }
      }
      const capped = deduplicateNotices(items);
      const readResponse = await authFetch(`${API_URL}/api/v1/notifications/web/read-state`, { method: 'POST', signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keys: capped.map(item => item.id) }) });
      const readPayload = readResponse.ok ? await readResponse.json() : null;
      if (generation !== requestGeneration.current || requestToken !== getToken()) return;
      const cloudReady = Array.isArray(readPayload?.readKeys);
      setReadSyncReady(cloudReady);
      if (cloudReady) setReadIds(previous => new Set([...previous, ...readPayload.readKeys]));
      const sources = [storedRes, ...(seesOperations ? [reportsRes, dashboardRes, geofencesRes] : []), ...(canManageLeaves ? [leavesRes] : [])];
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
    // Biến động thu chi / hồ sơ chờ duyệt: tải ngay, không chờ nhịp làm mới.
    const handleAccounting = () => void fetchOperationalNotifications(true, 0);
    socket.on('accounting_activity', handleAccounting);

    return () => {
      socket.off('accounting_activity', handleAccounting);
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
    <div className="relative u074" ref={containerRef}>
      {/* Nút chuông (SH-130): mở ngăn + fetch mới (maxAge 0); badge ẩn tới khi hydrate */}
      <button
        type="button"
        ref={bellRef}
        onClick={() => { setIsOpen(!isOpen); if (!isOpen) void fetchOperationalNotifications(false, 0); }}
        className={`u074-bell ${isBadgeVisible ? 'has-unread' : ''}`}
        aria-expanded={isOpen}
        aria-label={`Trung tâm thông báo, ${effectiveUnreadCount} chưa đọc`}
        title="Trung tâm thông báo"
      >
        <Bell size={20} aria-hidden="true" />
        {isBadgeVisible && (
          <span className="u074-badge" aria-hidden="true">
            {effectiveUnreadCount > 99 ? '99+' : effectiveUnreadCount}
          </span>
        )}
      </button>

      {/* Ngăn phải 540 px (desktop) / sheet toàn màn (mobile): <dialog> modal, Esc (onCancel) + backdrop + X; focus trả về chuông */}
      {isOpen && (
        <dialog
          ref={dialogRef}
          aria-label="Trung tâm thông báo"
          className={`fp-calm ${styles.drawer}`}
          onCancel={() => setIsOpen(false)}
          onClose={() => { setIsOpen(false); bellRef.current?.focus(); }}
          onClick={event => { if (event.target === dialogRef.current) setIsOpen(false); }}
        >
          <NotificationPanel
            activeTab={activeTab}
            onTabChange={setActiveTab}
            unreadCount={effectiveUnreadCount}
            isLoading={isLoading}
            onRefresh={() => fetchOperationalNotifications(false)}
            onClose={() => setIsOpen(false)}
            feed={currentNotifications}
            visible={visibleNotifications}
            readIds={readIds}
            group={group}
            onGroupChange={setGroup}
            unreadOnly={unreadOnly}
            onUnreadOnlyChange={setUnreadOnly}
            lastUpdated={lastUpdated}
            loadError={loadError}
            readSyncReady={readSyncReady}
            readSaving={readSaving}
            onItemClick={handleItemClick}
            onMarkVisibleRead={handleMarkAllRead}
            changelog={SYSTEM_CHANGELOG}
          />
        </dialog>
      )}
    </div>
  );
}
