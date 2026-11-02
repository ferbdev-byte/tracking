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
  Wallet,
} from 'lucide-react';
import { getUserInfo } from '@/lib/auth';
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
    | 'FUND_TRANSACTION';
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
  FUND_TRANSACTION: {
    icon: Wallet,
    badgeLabel: 'Biến động số dư',
    badgeClass: 'text-sky-400 bg-sky-400/10 border-sky-400/30',
  },
};

// Khoảng thời gian giữ thông báo thu chi trong chuông (ngày)
const FUND_NOTIFICATION_DAYS = 3;

interface FundNotificationSource {
  id: string;
  type: 'IN' | 'OUT';
  categoryLabel?: string;
  amount: number;
  description?: string;
  recipientName?: string | null;
  balanceAfter?: number | null;
  isMatched?: boolean | null;
  mismatchAmount?: number;
  createdAt?: string;
  voidedAt?: string | null;
  creator?: { fullName?: string | null; username?: string } | null;
}

function formatVndShort(amount: number): string {
  return Math.round(amount).toLocaleString('vi-VN').replace(/,/g, '.') + 'đ';
}

function buildFundNotification(tx: FundNotificationSource): AppNotification {
  const sign = tx.type === 'IN' ? '+' : '−';
  const parts = [tx.categoryLabel, tx.recipientName, tx.description].filter(Boolean).join(' · ');
  const balanceText = tx.balanceAfter != null ? ` · Số dư ${formatVndShort(tx.balanceAfter)}` : '';
  const mismatchText = tx.isMatched === false ? ` · LỆCH NH ${formatVndShort(tx.mismatchAmount || 0)}` : '';
  const creatorName = tx.creator?.fullName || tx.creator?.username;
  return {
    id: `fund_${tx.id}`,
    type: 'FUND_TRANSACTION',
    title: `Biến động số dư: ${sign}${formatVndShort(tx.amount)}`,
    description: `${parts}${balanceText}${mismatchText}${creatorName ? ` (${creatorName})` : ''}`,
    timestamp: tx.createdAt || new Date().toISOString(),
    severity: tx.isMatched === false ? 'high' : 'info',
    actionUrl: `/fund?tx=${encodeURIComponent(tx.id)}`,
  };
}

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
  const raw = JSON.stringify(info);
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

// Helper external store cho Read Notification IDs
const NOTIF_STORAGE_EVENT = 'fp-notifications-read-changed';
let cachedReadIdsRaw = '';
let cachedReadIdsSet = new Set<string>();

function getReadIdsSnapshot(key: string): Set<string> {
  if (typeof window === 'undefined') return cachedReadIdsSet;
  try {
    const raw = localStorage.getItem(key) || '[]';
    if (raw !== cachedReadIdsRaw) {
      cachedReadIdsRaw = raw;
      const parsed = JSON.parse(raw);
      cachedReadIdsSet = new Set(Array.isArray(parsed) ? parsed : []);
    }
  } catch {
    // fallback
  }
  return cachedReadIdsSet;
}

function subscribeReadIds(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(NOTIF_STORAGE_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(NOTIF_STORAGE_EVENT, handler);
  };
}

function saveReadIds(key: string, set: Set<string>) {
  try {
    const raw = JSON.stringify(Array.from(set));
    localStorage.setItem(key, raw);
    cachedReadIdsRaw = raw;
    cachedReadIdsSet = new Set(set);
    window.dispatchEvent(new Event(NOTIF_STORAGE_EVENT));
  } catch (err) {
    console.warn('[NotificationCenter] Không thể lưu readIds:', err);
  }
}

const emptySubscribe = () => () => {};

export default function NotificationCenter() {
  const router = useRouter();
  const pathname = usePathname();
  const { socket } = useSocket();

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'notifications' | 'changelog'>('notifications');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(false);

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

  // Storage key theo tài khoản đăng nhập
  const storageKey = useMemo(() => {
    const username = userInfo?.username || 'admin';
    return `fp_read_notifications_${username}`;
  }, [userInfo]);

  const readIds = useSyncExternalStore(
    subscribeReadIds,
    () => getReadIdsSnapshot(storageKey),
    () => cachedReadIdsSet
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef(false);
  const cachedGeofencesRef = useRef<Geofence[] | null>(null);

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
    isFetchingRef.current = true;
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
      const canSeeFund = curUser?.role === 'SUPER_ADMIN';
      const fundFrom = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(now.getTime() - (FUND_NOTIFICATION_DAYS - 1) * 86400000));

      // Fetch song song các nguồn API có sẵn (geofences chỉ fetch nếu chưa có cache)
      const needFetchGeofences = !cachedGeofencesRef.current;
      const [leavesRes, reportsRes, dashboardRes, geofencesRes, fundRes] = await Promise.all([
        canManageLeaves ? operationalFetch(`${API_URL}/api/v1/leaves`, undefined, maxAgeMs).catch(() => null) : Promise.resolve(null),
        operationalFetch(`${API_URL}/api/v1/reports?date=${todayStr}`, undefined, maxAgeMs).catch(() => null),
        operationalFetch(`${API_URL}/api/v1/admin/dashboard`, undefined, maxAgeMs).catch(() => null),
        needFetchGeofences ? operationalFetch(`${API_URL}/api/v1/admin/geofences`, undefined, maxAgeMs).catch(() => null) : Promise.resolve(null),
        canSeeFund
          ? operationalFetch(`${API_URL}/api/v1/admin/fund/transactions?from=${fundFrom}&to=${todayStr}&includeVoided=false`, undefined, maxAgeMs).catch(() => null)
          : Promise.resolve(null),
      ]);

      const items: AppNotification[] = [];

      // 0. Biến động số dư sổ quỹ (chỉ Super Admin)
      if (fundRes && fundRes.ok) {
        const fundJson = await fundRes.json();
        const fundItems: FundNotificationSource[] = Array.isArray(fundJson?.data?.items) ? fundJson.data.items : [];
        for (const tx of fundItems) {
          items.push(buildFundNotification(tx));
        }
      }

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
            const desc = l.reason
              ? `${l.type || 'Nghỉ phép'}: ${l.reason} (${dateRange})`
              : `Xin ${l.type || 'nghỉ phép'} (${dateRange})`;

            items.push({
              id: `leave_${l.id}`,
              type: 'LEAVE_REQUEST',
              title: `${empName} nộp đơn xin phép`,
              description: desc,
              timestamp: l.createdAt || new Date().toISOString(),
              severity: 'medium',
              employeeId: l.userId,
              employeeName: empName,
              actionUrl: '/leaves',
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
            actionUrl: '/reports',
          });
        }
      }

      // C. Phân tích trạng thái từ Dashboard & Geofence
      let geofenceList: Geofence[] = cachedGeofencesRef.current || [];
      if (geofencesRes && geofencesRes.ok) {
        const gfData = await geofencesRes.json();
        if (Array.isArray(gfData)) {
          geofenceList = gfData;
          cachedGeofencesRef.current = gfData;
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
          if (isWorking) {
            const isStale =
              unified.category === 'STALE' ||
              unified.category === 'OFFLINE' ||
              emp.isLocationStale === true;

            if (isStale) {
              const lastSignalTime = emp.lastKnownLocation?.timestamp || emp.lastSeen || new Date().toISOString();
              items.push({
                id: `heartbeat_${emp.id}_${todayStr}`,
                type: 'LOST_HEARTBEAT',
                title: `${empName} mất tín hiệu GPS`,
                description: `Đang trong ca làm việc nhưng thiết bị ngắt tín hiệu quá 15 phút (${unified.statusLabel})`,
                timestamp: lastSignalTime,
                severity: 'high',
                employeeId: emp.id,
                employeeName: empName,
                actionUrl: `/?employee=${emp.id}`,
              });
            }
          }

          // 2. Check-in ngoài vùng Geofence
          if (chk && geofenceList.length > 0) {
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

      // Sắp xếp thời gian giảm dần (mới nhất lên đầu) và giới hạn tối đa 50 mục
      items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      const capped = items.slice(0, 50);

      setNotifications(capped);
    } catch (err) {
      console.warn('[NotificationCenter] Lỗi tải thông báo:', err);
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  }, [userInfo]);

  // Initial fetch
  useEffect(() => {
    const execute = async () => {
      await fetchOperationalNotifications(true);
    };
    void execute();
  }, [fetchOperationalNotifications]);

  // Periodic 60s background poll (maxAgeMs = 10s cho poll định kỳ, undefined khi quay lại tab)
  useVisibilityInterval((isPeriodic) => {
    fetchOperationalNotifications(true, isPeriodic ? 10000 : undefined);
  }, 60000);

  // 3. Lắng nghe Socket sự kiện thời gian thực
  useEffect(() => {
    if (!socket) return;

    const handleNewCheckin = () => {
      // Làm mới nhẹ im lặng để cập nhật checkin & geofence
      void fetchOperationalNotifications(true);
    };

    const handleGeofenceViolation = (data: { userName?: string; userId?: string; timestamp?: string }) => {
      const empName = data?.userName || 'Nhân viên';
      const newNotif: AppNotification = {
        id: `geofence_${data?.userId || 'unknown'}_${Date.now()}`,
        type: 'GEOFENCE_VIOLATION',
        title: `${empName} di chuyển ngoài vùng`,
        description: 'Phát hiện vị trí nhân viên ra ngoài ranh giới cho phép',
        timestamp: data?.timestamp || new Date().toISOString(),
        severity: 'high',
        employeeId: data?.userId,
        employeeName: empName,
        actionUrl: data?.userId ? `/?employee=${data.userId}` : '/',
      };

      setNotifications((prev) => [newNotif, ...prev.filter((p) => p.id !== newNotif.id)].slice(0, 50));
    };

    const handleActivity = (data: { type?: string }) => {
      if (data?.type === 'START_SHIFT' || data?.type === 'END_SHIFT') {
        void fetchOperationalNotifications(true);
      }
    };

    // Sổ quỹ: hiện ngay khoản vừa ghi cho Super Admin (server chỉ gửi tới Super Admin/Kế toán)
    const handleFundTransaction = (data: { action?: string; transaction?: FundNotificationSource }) => {
      const curUser = userInfo || getUserInfo();
      if (curUser?.role !== 'SUPER_ADMIN' || !data?.transaction) return;
      const notifId = `fund_${data.transaction.id}`;
      if (data.action === 'VOIDED') {
        setNotifications((prev) => prev.filter((p) => p.id !== notifId));
        return;
      }
      const newNotif = buildFundNotification(data.transaction);
      setNotifications((prev) => [newNotif, ...prev.filter((p) => p.id !== newNotif.id)].slice(0, 50));
    };

    socket.on('new_checkin', handleNewCheckin);
    socket.on('geofence_violation', handleGeofenceViolation);
    socket.on('new_activity', handleActivity);
    socket.on('fund_transaction', handleFundTransaction);

    return () => {
      socket.off('new_checkin', handleNewCheckin);
      socket.off('geofence_violation', handleGeofenceViolation);
      socket.off('new_activity', handleActivity);
      socket.off('fund_transaction', handleFundTransaction);
    };
  }, [socket, fetchOperationalNotifications, userInfo]);

  // Số lượng chưa đọc
  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !readIds.has(n.id)).length;
  }, [notifications, readIds]);

  // Chỉ hiển thị số lượng chưa đọc khi đã đọc xong trạng thái từ client storage (isHydrated)
  // Ngăn chặn hoàn toàn hiện tượng nháy số huy hiệu (flash of unread badge)
  const effectiveUnreadCount = isHydrated ? unreadCount : 0;
  const isBadgeVisible = isHydrated && effectiveUnreadCount > 0;

  // Lưu trạng thái đã đọc vào localStorage an toàn
  const persistReadIds = (newSet: Set<string>) => {
    saveReadIds(storageKey, newSet);
  };

  // Đánh dấu đã đọc tất cả
  const handleMarkAllRead = () => {
    const updated = new Set(readIds);
    notifications.forEach((n) => updated.add(n.id));
    persistReadIds(updated);
  };

  // Xử lý bấm vào một thông báo
  const handleItemClick = (item: AppNotification) => {
    // 1. Đánh dấu đã đọc
    if (!readIds.has(item.id)) {
      const updated = new Set(readIds);
      updated.add(item.id);
      persistReadIds(updated);
    }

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
    }
  };

  return (
    <div className="relative ux u074" ref={containerRef}>
      {/* Nút Chuông Thông Báo Lucian 074 */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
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
        <div className="fixed left-3 right-3 top-[68px] sm:absolute sm:top-full sm:left-auto sm:right-0 sm:mt-2.5 sm:w-[410px] bg-[var(--fp-bg-panel)]/98 border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-xl)] backdrop-blur-md overflow-hidden animate-fp-fade-up z-[5000] flex flex-col max-h-[85vh] sm:max-h-[560px]">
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
                <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
              </button>
            </div>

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
                <span>Cập nhật</span>
                <span className="text-[10px] px-1 rounded bg-zinc-700 text-zinc-300 font-mono">
                  v{SYSTEM_CHANGELOG[0].version}
                </span>
              </button>
            </div>
          </div>

          {/* TAB 1: THÔNG BÁO VẬN HÀNH */}
          {activeTab === 'notifications' && (
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/60" style={{ scrollbarWidth: 'thin' }}>
              {isLoading && notifications.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--fp-text-muted)] space-y-2">
                  <div className="w-5 h-5 mx-auto border-2 border-zinc-700 border-t-[var(--fp-accent)] rounded-full animate-spin" />
                  <p>Đang kiểm tra thông báo mới...</p>
                </div>
              ) : notifications.length === 0 ? (
                <div className="py-14 px-4 text-center space-y-2">
                  <div className="w-10 h-10 mx-auto rounded-full bg-zinc-800/80 flex items-center justify-center text-zinc-500">
                    <CheckCircle2 size={20} />
                  </div>
                  <p className="text-sm font-semibold text-white">Chưa có thông báo mới</p>
                  <p className="text-xs text-[var(--fp-text-muted)] max-w-xs mx-auto">
                    Mọi hoạt động chấm công, đơn xin phép và tín hiệu hiện trường hôm nay đều đang ở trạng thái bình thường.
                  </p>
                </div>
              ) : (
                notifications.map((item) => {
                  const cfg = NOTIF_CONFIG[item.type] || NOTIF_CONFIG.DAILY_REPORT;
                  const IconComp = cfg.icon;
                  const isRead = readIds.has(item.id);

                  return (
                    <div
                      key={item.id}
                      onClick={() => handleItemClick(item)}
                      className={`p-3.5 flex items-start gap-3 cursor-pointer transition-colors relative group hover:bg-zinc-800/40 ${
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
                            className={`text-xs font-bold truncate ${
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
                          <span>{formatRelativeTimeVN(item.timestamp)}</span>
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[var(--fp-accent)] flex items-center gap-0.5">
                            Xem chi tiết <ExternalLink size={10} />
                          </span>
                        </div>
                      </div>
                    </div>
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
                  {notifications.length} mục hôm nay
                </span>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={unreadCount === 0}
                  className="text-xs font-semibold text-[var(--fp-text-muted)] hover:text-[var(--fp-accent)] transition-colors flex items-center gap-1.5 disabled:opacity-40"
                >
                  <CheckCheck size={14} />
                  <span>Đánh dấu đã đọc tất cả</span>
                </button>
              </>
            )}
            {activeTab === 'changelog' && (
              <div className="w-full text-center text-[11px] text-zinc-500">
                Lịch sử cập nhật hệ thống FieldPulse
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
