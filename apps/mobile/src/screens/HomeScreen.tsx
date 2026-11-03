import HomeDashboard, { Todo } from '../components/home/HomeDashboard';
import React, { useState, useEffect, useCallback, useRef } from "react";
import { ScrollView, RefreshControl, Animated, DeviceEventEmitter } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import NetInfo from "@react-native-community/netinfo";
import axios from "axios";
import { getUnsyncedLocations } from "../services/LocationQueue";
import { getUnsyncedCheckins } from "../services/CheckinQueue";
import { getUnsyncedAttendances } from "../services/AttendanceQueue";
import { getAuthToken } from "../services/TokenStorage";
import { fetchTasks } from "../services/TaskQueue";
import { privacyDay, SHIFT_TIMES } from "../services/ShiftPrivacy";
import { canStartAttendance } from "../utils/trackingPolicy";
import {
  getMyPayrollSlips,
  getMySalarySlips,
  getMyNotifications,
  markNotificationRead,
} from "../api/payroll";
import { theme } from "../theme";
import { isReduceMotionEnabled } from "../theme/motion";
import { hapticFeedback } from "../utils/haptics";
import { CUSTOM_TAB_BAR_HEIGHT } from "../navigation/AppNavigator";

const API_URL = process.env.EXPO_PUBLIC_API_URL || "https://tracking-ih70.onrender.com";
const ATTENDANCE_STATUS_KEY = "attendance_shift_status";
const ATTENDANCE_START_TIME_KEY = "attendance_shift_start_time";
const APPROVER_ROLES = ['MANAGER', 'ADMIN', 'SUPER_ADMIN'];

/** "HHh MMm" từ lúc vào ca, chặn 17:30 (ca có tăng ca: 22:00), trừ các khoảng tạm rời ca. */
export function elapsedLabel(startMs: number, nowMs: number, overtime: boolean, breaks: { startTime: string; endTime?: string | null }[] = []) {
  const cap = privacyDay(startMs) + (overtime ? SHIFT_TIMES.overtimeEnd : SHIFT_TIMES.end);
  const now = Math.min(nowMs, cap);
  let away = 0;
  for (const b of breaks) {
    const from = new Date(b.startTime).getTime(), to = b.endTime ? new Date(b.endTime).getTime() : now;
    if (Number.isFinite(from) && Number.isFinite(to)) away += Math.max(0, to - from);
  }
  const diff = Math.max(0, now - startMs - away);
  return `${String(Math.floor(diff / 3600000)).padStart(2, "0")}h ${String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0")}m`;
}

/** Khối "Việc hôm nay" (IA §1, đề xuất đã duyệt): chỉ đọc API có sẵn. 403 = vai trò không dùng mục đó, bỏ qua. */
export function buildTodos(me: { id: string; role?: string }, src: { reports?: any[] | null; leaves?: any[] | null; tasks?: any[] | null }, now = Date.now()): Todo[] {
  const todos: Todo[] = [];
  const today = new Date(privacyDay(now) + 25200000).toISOString().slice(0, 10);
  if (src.reports && !src.reports.some(r => (r.userId ?? r.user?.id) === me.id && String(r.date).startsWith(today))) {
    todos.push({ key: 'report', count: 1, tone: 'warn', title: 'Báo cáo ngày chưa gửi', sub: 'Hạn trong hôm nay', route: 'ReportScreen' });
  }
  if (src.leaves) {
    const mine = src.leaves.filter(l => (l.userId ?? l.user?.id) === me.id && l.status === 'PENDING');
    if (mine.length) todos.push({ key: 'leave', count: mine.length, tone: 'info', title: mine.length > 1 ? 'Đơn nghỉ đang chờ duyệt' : `Đơn nghỉ ${new Date(mine[0].startDate).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} đang chờ duyệt`, sub: 'Chờ quản lý duyệt', route: 'LeaveScreen' });
    const toApprove = APPROVER_ROLES.includes(String(me.role || '').toUpperCase()) ? src.leaves.filter(l => (l.userId ?? l.user?.id) !== me.id && l.status === 'PENDING') : [];
    if (toApprove.length) todos.push({ key: 'approve', count: toApprove.length, tone: 'warn', title: 'Đơn nghỉ cần bạn duyệt', sub: 'Trong phòng/đội được gán', route: 'LeaveScreen' });
  }
  const open = (src.tasks || []).filter(task => task?.status !== 'COMPLETED');
  if (open.length) todos.push({ key: 'tasks', count: open.length, tone: 'mute', title: 'Công việc đang mở', sub: `${open.filter(task => task.status === 'IN_PROGRESS').length} việc đang xử lý`, route: 'TasksTab' });
  return todos;
}

/** Đích của thẻ thông báo lương/bảng công: màn Lương mở đúng phiếu theo slipId, hoặc tháng/năm đọc từ nội dung thông báo. */
export function noticeTarget(kind: 'salary' | 'payroll', notice: { id: string; title?: string; body?: string; data?: any; slipId?: string }) {
  const slipId = notice.data?.slipId || notice.slipId;
  const match = /tháng\s+(\d{1,2})\s*\/\s*(\d{4})/i.exec(`${notice.title || ''} ${notice.body || ''}`);
  const month = notice.data?.month ?? (match ? Number(match[1]) : undefined), year = notice.data?.year ?? (match ? Number(match[2]) : undefined);
  return { ...(kind === 'payroll' ? { tab: 'payroll' as const } : {}), ...(slipId ? { slipId } : month && year ? { month, year } : {}), notificationId: notice.id };
}

export default function HomeScreen({ navigation }: any) {
  const [profile, setProfile] = useState<any>(null);
  const [shiftStatus, setShiftStatus] = useState<string>("NO_SHIFT");
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [queueCount, setQueueCount] = useState<number>(0);
  const [hasLocationPerm, setHasLocationPerm] = useState(true);
  const [elapsedTime, setElapsedTime] = useState("00h 00m");
  const [now, setNow] = useState(Date.now());
  const [todos, setTodos] = useState<Todo[] | null>(null);
  const [todoError, setTodoError] = useState(false);

  // Payroll & Salary alerts and unread status
  const [hasUnreadPayroll, setHasUnreadPayroll] = useState(false);
  const [payrollNotification, setPayrollNotification] = useState<any>(null);
  const [hasUnreadSalary, setHasUnreadSalary] = useState(false);
  const [salaryNotification, setSalaryNotification] = useState<any>(null);
  const [noticeError, setNoticeError] = useState<unknown>(undefined);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const runEntranceAnimation = useCallback(() => {
    if (isReduceMotionEnabled()) { fadeAnim.setValue(1); slideAnim.setValue(0); return; }
    fadeAnim.setValue(0); slideAnim.setValue(8);
    const animation = Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 220, useNativeDriver: true, isInteraction: false }),
      Animated.timing(slideAnim, { toValue: 0, duration: 220, useNativeDriver: true, isInteraction: false }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [fadeAnim, slideAnim]);

  const updateElapsedTime = useCallback(async () => {
    const [startTimeStr, savedStatus, overtimeStart, breaksStr] = await Promise.all([
      AsyncStorage.getItem(ATTENDANCE_START_TIME_KEY), AsyncStorage.getItem(ATTENDANCE_STATUS_KEY),
      AsyncStorage.getItem("attendance_shift_overtime_start"), AsyncStorage.getItem("attendance_shift_breaks"),
    ]);
    if (!startTimeStr) return;
    let breaks = [];
    try { breaks = breaksStr ? JSON.parse(breaksStr) : []; } catch {}
    setElapsedTime(elapsedLabel(parseInt(startTimeStr, 10), Date.now(), savedStatus === "OVERTIME" || !!overtimeStart, Array.isArray(breaks) ? breaks : []));
  }, []);

  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    const stopAnimation = runEntranceAnimation();
    return () => {
      stopAnimation?.();
      isMounted.current = false;
    };
  }, [runEntranceAnimation]);

  const loadData = useCallback(async () => {
    try {
      const [cachedUser, savedStatus, permResult, net] = await Promise.all([
        AsyncStorage.getItem("user"),
        AsyncStorage.getItem(ATTENDANCE_STATUS_KEY),
        Location.getForegroundPermissionsAsync().catch(() => ({ status: "undetermined" as const })),
        NetInfo.fetch().catch(() => ({ isConnected: true })),
      ]);

      let currentUser = null;
      if (cachedUser) {
        try {
          const parsed = JSON.parse(cachedUser);
          if (parsed && typeof parsed === "object" && parsed.id) {
            currentUser = parsed;
            if (isMounted.current)
              setProfile((prev: any) =>
                !prev || prev.id !== parsed.id || prev.role !== parsed.role ? parsed : prev,
              );
          }
        } catch (e) {}
      }

      if (isMounted.current && savedStatus) setShiftStatus(savedStatus);
      if (isMounted.current) setHasLocationPerm(permResult.status === "granted");
      if (isMounted.current) setIsOnline(!!net.isConnected);
      if (isMounted.current) setNow(Date.now());

      if (currentUser?.id) {
        const [locs, chks, atts] = await Promise.all([
          getUnsyncedLocations(currentUser.id).catch(() => []),
          getUnsyncedCheckins(currentUser.id).catch(() => []),
          getUnsyncedAttendances(currentUser.id).catch(() => []),
        ]);
        if (isMounted.current)
          setQueueCount(locs.length + chks.length + atts.length);
      }

      if ((savedStatus === "ACTIVE" || savedStatus === "ON_BREAK" || savedStatus === "OVERTIME") && isMounted.current) {
        await updateElapsedTime();
      }
    } catch (e) {
    } finally {
      if (isMounted.current) {
        setRefreshing(false);
        setIsLoading(false);
      }
    }
  }, [updateElapsedTime]);

  const checkPayrollAlerts = useCallback(async () => {
    let notifError: unknown = undefined;
    try {
      const [slips, salarySlips, notifs, lastSeenId, lastSeenSalaryId] = await Promise.all([
        getMyPayrollSlips().catch(() => []),
        getMySalarySlips().catch(() => []),
        getMyNotifications().catch((e) => { notifError = e ?? new Error('Network Error'); return null; }),
        AsyncStorage.getItem('last_seen_payroll_slip_id').catch(() => null),
        AsyncStorage.getItem('last_seen_salary_slip_id').catch(() => null),
      ]);

      if (isMounted.current) {
        if (Array.isArray(slips) && slips.length > 0) {
          setHasUnreadPayroll(slips[0].id !== lastSeenId);
        } else {
          setHasUnreadPayroll(false);
        }

        if (Array.isArray(salarySlips) && salarySlips.length > 0) {
          setHasUnreadSalary(salarySlips[0].id !== lastSeenSalaryId);
        } else {
          setHasUnreadSalary(false);
        }

        if (Array.isArray(notifs)) {
          const unreadSalary = notifs.find(
            (n: any) => n.type === 'SALARY_SLIP' && !n.isRead
          );
          setSalaryNotification(unreadSalary || null);

          const unreadPayroll = notifs.find(
            (n: any) => n.type === 'PAYROLL' && !n.isRead
          );
          setPayrollNotification(unreadPayroll || null);
        }
        // Lỗi tải thông báo hiện thành lỗi (kèm Thử lại), không che thành "Mọi thứ đã sẵn sàng".
        setNoticeError(notifError);
      }
    } catch (e) {}
  }, []);

  const loadTodos = useCallback(async () => {
    try {
      const user = JSON.parse(await AsyncStorage.getItem("user") || "null");
      if (!user?.id) { if (isMounted.current) { setTodos([]); setTodoError(false); } return; }
      const token = await getAuthToken();
      const config = { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 };
      let failures = 0;
      // 403: vai trò không có quyền mục đó → không phải lỗi, chỉ không có dòng việc.
      const list = (path: string) => axios.get(`${API_URL}/api/v1/${path}`, config).then(r => (Array.isArray(r.data?.data) ? r.data.data : [])).catch((e: any) => { if (e?.response?.status !== 403) failures++; return null; });
      const [reports, leaves, tasks] = await Promise.all([
        list('reports'), list('leaves'),
        fetchTasks(user.id).catch(() => null),
      ]);
      if (!isMounted.current) return;
      // Cả báo cáo và đơn nghỉ đều lỗi mạng/máy chủ → hiện lỗi + Thử lại thay vì danh sách thiếu.
      setTodoError(failures >= 2);
      setTodos(buildTodos(user, { reports, leaves, tasks }));
    } catch {
      if (isMounted.current) { setTodoError(true); setTodos([]); }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
      checkPayrollAlerts();
      loadTodos();
    }, [loadData, checkPayrollAlerts, loadTodos])
  );

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('payroll-data-changed', checkPayrollAlerts);
    return () => subscription.remove();
  }, [checkPayrollAlerts]);

  useEffect(() => {
    loadData();
    const unsubscribeNet = NetInfo.addEventListener((state) => {
      if (isMounted.current) setIsOnline(!!state.isConnected);
    });
    const unsubscribeFocus = navigation.addListener("focus", () => {
      if (isMounted.current) loadData();
    });
    // Đồng hồ ca và khung vào ca thay đổi theo phút.
    const timer = setInterval(() => { if (isMounted.current) loadData(); }, 60000);
    return () => {
      unsubscribeNet();
      unsubscribeFocus();
      clearInterval(timer);
    };
  }, [loadData, navigation]);

  const refresh = () => { setRefreshing(true); loadData(); checkPayrollAlerts(); loadTodos(); };

  // Cùng luồng với tab Ca làm: TrackingScreen nhận yêu cầu và chạy handleStartShift (quyền → GPS → API → lưu).
  const handleStartPress = () => {
    hapticFeedback.action();
    navigation.navigate("TrackingTab", { startShift: Date.now() });
  };

  const openNotice = (kind: 'salary' | 'payroll') => {
    const notice = kind === 'salary' ? salaryNotification : payrollNotification;
    if (!notice) return;
    hapticFeedback.action();
    markNotificationRead(notice.id).catch(() => {});
    if (kind === 'salary') setSalaryNotification(null); else setPayrollNotification(null);
    navigation.navigate('SalaryList', noticeTarget(kind, notice));
  };
  const notices = [
    ...(salaryNotification ? [{ id: salaryNotification.id, kind: 'Phiếu lương', title: salaryNotification.title, body: salaryNotification.body, onPress: () => openNotice('salary') }] : []),
    ...(payrollNotification ? [{ id: payrollNotification.id, kind: 'Bảng công', title: payrollNotification.title, body: payrollNotification.body, onPress: () => openNotice('payroll') }] : []),
  ];
  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.canvas }} edges={['top', 'left', 'right']}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 36 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.navy} />}>
      <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
        <HomeDashboard ownerId={profile?.id} name={profile?.fullName || profile?.username || 'Bạn'} avatarUrl={profile?.avatarUrl}
          status={shiftStatus} elapsed={elapsedTime} online={isOnline} pending={queueCount} locationPermission={hasLocationPerm} loading={isLoading && !profile}
          canStart={canStartAttendance(now, profile?.role || '')}
          salaryUnread={hasUnreadSalary} payrollUnread={hasUnreadPayroll} showStaff={profile?.role !== 'EMPLOYEE'}
          notices={notices} noticeError={noticeError} onRetryNotices={checkPayrollAlerts}
          todos={todos} todoError={todoError} onRetryTodos={loadTodos}
          onStart={handleStartPress} onRefresh={refresh} onNavigate={route => { hapticFeedback.touch(); navigation.navigate(route); }} />
      </Animated.View>
    </ScrollView>
  </SafeAreaView>;
}
