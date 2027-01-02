import HomeDashboard, { FinanceToday, HomeAction, TeamToday, Todo } from '../components/home/HomeDashboard';
import { sendKept } from '../accounting/receiptFlow';
import { DIRECTORY_ROLES, gonTabs, homeCards, teamRoute } from '../navigation/roleGroups';
import { gonOn, UI_GON } from '../navigation/uiGon';
import HomeGon, { GonMoney, GonNeeds } from '../components/home/HomeGon';
import { UI_HUONG } from '../theme/uiHuong';
import { HomeKeypad, HomeKeys } from '../components/look/keypad';
import { HomeDayline } from '../components/look/dayline';
import { HomeExpressive } from '../components/look/bloomHome';
import { useJustStarted } from '../components/look/bloomVui';
import { getCashFlow, untaggedDay } from '../api/cashFlow';
import { getAdvances } from '../api/salaryAdvance';
import { listPapers, sendKeptPapers } from '../api/papers';
import { FINANCE_ROLES, getAccountingTasks, getMissingDocuments, getPendingAdjustments, hubKey, openTaskCount, prefetchHub } from '../api/finance';
import { share } from '../api/cacheFirst';
import React, { useState, useEffect, useCallback, useRef } from "react";
import { RefreshControl, Animated, DeviceEventEmitter, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import NetInfo from "@react-native-community/netinfo";
import axios from "axios";
import { countLocationsSince, getUnsyncedLocations } from "../services/LocationQueue";
import { getUnsyncedCheckins } from "../services/CheckinQueue";
import { getUnsyncedAttendances } from "../services/AttendanceQueue";
import { getAuthToken } from "../services/TokenStorage";
import { fetchTasks } from "../services/TaskQueue";
import { TASK_QUEUE_DRAINED } from "../services/TaskQueueDrain";
import { overtimeStartOf, parseShiftPlan, privacyDay, SHIFT_HOURS, SHIFT_PLAN_KEY, SHIFT_TIMES } from "../services/ShiftPrivacy";
import { fixShiftGps, getShiftGpsProblem, type ShiftGpsProblem } from "../services/BackgroundTasks";
import { canStartAttendance } from "../utils/trackingPolicy";
import {
  getMyPayrollSlips,
  getMySalarySlips,
  getMyNotifications,
  markNotificationRead,
} from "../api/payroll";
import { theme, dockTop, stateBlocks, blockKey, UI_KIEU, slab } from "../theme";
import { isReduceMotionEnabled } from "../theme/motion";
import { hapticFeedback } from "../utils/haptics";
import { CUSTOM_TAB_BAR_HEIGHT } from "../navigation/AppNavigator";
import { loadHomeToday } from "../services/HomeTodayData";
import { CLOCK_SKEW_KEY } from "../services/ClockSkew";
import { buildTimeline, composeDayReport, routeModel, RouteModel, TimelineItem } from "../utils/homeToday";
import { ROUTE_W, ROUTE_H } from "../components/home/RouteWeek";
import RefreshMark from "../components/brand/RefreshMark";

const API_URL = process.env.EXPO_PUBLIC_API_URL || "https://tracking-ih70.onrender.com";
const ATTENDANCE_STATUS_KEY = "attendance_shift_status";
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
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
  const [locationOn, setLocationOn] = useState(true);
  // B251 L1: ShiftPrivacyBridge reports what keeps background GPS off during the shift; Hôm nay shows one red card for it.
  const [gpsProblem, setGpsProblem] = useState<ShiftGpsProblem>(getShiftGpsProblem());
  useEffect(() => { const sub = DeviceEventEmitter.addListener('shift_gps_problem', setGpsProblem); return () => sub.remove(); }, []);
  const [clockSkew, setClockSkew] = useState<number | null>(null);
  const [elapsedTime, setElapsedTime] = useState("00h 00m");
  // hướng H: the mascot cheers when the shift has just started while Hôm nay is up (look/bloomVui; never in other looks)
  const justStarted = useJustStarted(shiftStatus, UI_HUONG === 'h' && !isLoading);
  const [now, setNow] = useState(Date.now());
  const [todos, setTodos] = useState<Todo[] | null>(null);
  const [todoError, setTodoError] = useState(false);
  // Đề xuất B240: the action stub is pinned above the dock; the page pads its end by the stub's height.
  const insets = useSafeAreaInsets();
  const [stubHeight, setStubHeight] = useState(0);

  // Payroll & Salary alerts and unread status
  const [hasUnreadPayroll, setHasUnreadPayroll] = useState(false);
  const [payrollNotification, setPayrollNotification] = useState<any>(null);
  const [hasUnreadSalary, setHasUnreadSalary] = useState(false);
  const [salaryNotification, setSalaryNotification] = useState<any>(null);
  const [noticeError, setNoticeError] = useState<unknown>(undefined);
  // Direction A Hôm nay: facts already on the phone or behind existing read APIs.
  const [unreadCount, setUnreadCount] = useState(0);
  const [shiftStart, setShiftStart] = useState<number | null>(null);
  const [breakMinutes, setBreakMinutes] = useState(0);
  const [overtimeStart, setOvertimeStart] = useState<number | null>(null);
  const [pointsToday, setPointsToday] = useState<number | null>(null);
  const [salary, setSalary] = useState<{ month: number; year: number; net?: number | null } | null | undefined>(undefined);
  const [timesheet, setTimesheet] = useState<{ month: number; year: number; actual?: number | null; standard?: number | null } | null | undefined>(undefined);
  const [payError, setPayError] = useState(false);
  const [team, setTeam] = useState<TeamToday | null>(null);
  const [teamError, setTeamError] = useState(false);
  const [finance, setFinance] = useState<FinanceToday | null | undefined>(undefined);
  const [financeError, setFinanceError] = useState(false);
  // Ideas 1–4: timeline, mini route and week strip, all read from this phone.
  const [timeline, setTimeline] = useState<TimelineItem[] | null>(null);
  const [route, setRoute] = useState<RouteModel | null>(null);
  const [routeCheckins, setRouteCheckins] = useState(0);
  const [weekStarts, setWeekStarts] = useState<number[]>([]);
  // Đề xuất B240f (navigation/uiGon.ts): what the slimmed Hôm nay shows besides the shift.
  const [openTasks, setOpenTasks] = useState<any[] | null>(null);
  // vòng 2 (C4): the tasks finished today while today's report is not sent yet (null: sent, or the role has no reports)
  const [doneToday, setDoneToday] = useState<any[] | null>(null);
  const [reportSend, setReportSend] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const sentOn = useRef<string | null>(null); // the VN day this screen sent the report
  const sendReport = async (content: string) => {
    if (reportSend === 'busy') return;
    setReportSend('busy');
    try {
      const token = await getAuthToken();
      // one report a day: the server keeps today's and replaces it, so a second send changes nothing
      await axios.post(`${API_URL}/api/v1/reports`, { content }, { headers: { Authorization: `Bearer ${token}` }, timeout: 30000 });
      sentOn.current = new Date(privacyDay() + 25200000).toISOString().slice(0, 10);
      hapticFeedback.success(); if (isMounted.current) setReportSend('sent');
    } catch { hapticFeedback.error(); if (isMounted.current) setReportSend('error'); }
  };
  // C4: a shift that ends while the app is open sends the report by itself once the day shows the end (staff only, the
  // accountant keeps the Báo cáo ngày row); opened after the shift, or the send failed: one tap on Gửi báo cáo
  const sawActive = useRef(false);
  useEffect(() => {
    if (shiftStatus === 'ACTIVE') sawActive.current = true;
    if (!gonOn() || gonTabs(profile?.role)?.includes('flow') || shiftStatus !== 'ENDED' || !sawActive.current || !doneToday
      || !timeline?.some(i => i.kind === 'end') || reportSend !== 'idle') return;
    sawActive.current = false;
    void sendReport(composeDayReport(timeline, doneToday));
  }, [shiftStatus, doneToday, timeline]);
  const [gonMoney, setGonMoney] = useState<GonMoney | null | undefined>(undefined);
  const [gonNeeds, setGonNeeds] = useState<GonNeeds | null>(null);
  const [planHours, setPlanHours] = useState<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  // Đề xuất B240b kiểu B: the page's scroll drives the greeting's light parallax (HomeDashboard).
  const scrollY = useRef(new Animated.Value(0)).current;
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
    const start = parseInt(startTimeStr, 10), list = Array.isArray(breaks) ? breaks : [], nowMs = Date.now();
    setElapsedTime(elapsedLabel(start, nowMs, savedStatus === "OVERTIME" || !!overtimeStart, list));
    if (!isMounted.current) return;
    setShiftStart(Number.isFinite(start) ? start : null);
    setOvertimeStart(Number.isFinite(start) ? overtimeStartOf(savedStatus, start, overtimeStart) : null);
    setBreakMinutes(Math.round(list.reduce((sum: number, b: any) => {
      const from = new Date(b?.startTime).getTime(), to = b?.endTime ? new Date(b.endTime).getTime() : nowMs;
      return Number.isFinite(from) && Number.isFinite(to) ? sum + Math.max(0, to - from) : sum;
    }, 0) / 60000));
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
      const [cachedUser, savedStatus, permResult, net, servicesOn, skew] = await Promise.all([
        AsyncStorage.getItem("user"),
        AsyncStorage.getItem(ATTENDANCE_STATUS_KEY),
        Location.getForegroundPermissionsAsync().catch(() => ({ status: "undetermined" as const })),
        NetInfo.fetch().catch(() => ({ isConnected: true })),
        Location.hasServicesEnabledAsync().catch(() => true),
        AsyncStorage.getItem(CLOCK_SKEW_KEY).catch(() => null),
      ]);
      if (isMounted.current) { setLocationOn(servicesOn !== false); setClockSkew(skew ? Number(skew) : null); }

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
      // B240f: the assigned shift as the person knows it (08:00 – 17:00); read on every refresh, login saves it a moment late
      if (UI_GON) AsyncStorage.getItem(SHIFT_PLAN_KEY).then(v => { const p = parseShiftPlan(JSON.parse(v || 'null')); if (isMounted.current) setPlanHours(p ? `${hm(p.startMinute)} – ${hm(p.endMinute)}` : null); }).catch(() => {});

      if (currentUser?.id) {
        const [locs, chks, atts] = await Promise.all([
          getUnsyncedLocations(currentUser.id).catch(() => []),
          getUnsyncedCheckins(currentUser.id).catch(() => []),
          getUnsyncedAttendances(currentUser.id).catch(() => []),
        ]);
        if (isMounted.current)
          setQueueCount(locs.length + chks.length + atts.length);
        const points = await countLocationsSince(currentUser.id, new Date(privacyDay()).toISOString()).catch(() => null);
        if (isMounted.current) setPointsToday(points);
        try {
          const today = await loadHomeToday(currentUser.id);
          if (isMounted.current) {
            const nowMs = Date.now();
            const checkins = (today.checkins || []).filter(row => Date.parse(row.deviceTime) >= privacyDay(nowMs));
            setTimeline(buildTimeline(today, nowMs));
            setRoute(routeModel(today.points, ROUTE_W, ROUTE_H, checkins as any[]));
            setRouteCheckins(checkins.length);
            setWeekStarts(today.weekStarts);
          }
        } catch { if (isMounted.current) setTimeline(prev => prev ?? []); }
      }

      if ((savedStatus === "ACTIVE" || savedStatus === "ON_BREAK" || savedStatus === "OVERTIME") && isMounted.current) {
        await updateElapsedTime();
      } else if (isMounted.current) { setShiftStart(null); setBreakMinutes(0); setOvertimeStart(null); }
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
        getMyPayrollSlips().catch(() => null),
        getMySalarySlips().catch(() => null),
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

        // "Tháng này": newest published salary slip and timesheet; a failed load is shown as an error, not "Chưa có".
        setPayError(!Array.isArray(slips) || !Array.isArray(salarySlips));
        if (Array.isArray(salarySlips)) setSalary(salarySlips[0] ? { month: salarySlips[0].month, year: salarySlips[0].year, net: salarySlips[0].netSalary } : null);
        if (Array.isArray(slips)) setTimesheet(slips[0] ? { month: slips[0].month, year: slips[0].year, actual: slips[0].actualWorkDays, standard: slips[0].standardWorkDays } : null);

        if (Array.isArray(notifs)) {
          setUnreadCount(notifs.filter((n: any) => !n.isRead).length);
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
      if (gonOn()) {
        setOpenTasks((tasks || []).filter((task: any) => task?.status !== 'COMPLETED')); void sendKeptPapers().catch(() => {});
        const day = new Date(privacyDay() + 25200000).toISOString().slice(0, 10);
        const sent = !reports || reports.some((r: any) => (r.userId ?? r.user?.id) === user.id && String(r.date).startsWith(day));
        // sent from here today: keep "Đã gửi" on screen, also when this list was read before the send (the shift-end send races it)
        const mine = sentOn.current === day;
        setDoneToday(sent && !mine ? null : (tasks || []).filter((task: any) => task?.status === 'COMPLETED' && Date.parse(task.completedAt) >= privacyDay()));
        if (!sent && !mine) setReportSend(v => v === 'busy' ? v : 'idle');
      }
      // Cả báo cáo và đơn nghỉ đều lỗi mạng/máy chủ → hiện lỗi + Thử lại thay vì danh sách thiếu.
      setTodoError(failures >= 2);
      setTodos(buildTodos(user, { reports, leaves, tasks }));
    } catch {
      if (isMounted.current) { setTodoError(true); setTodos([]); }
    }
  }, []);

  /** Đội hôm nay (quản lý/admin): same GET /admin/dashboard as the Đội tab; 403 hides the block. */
  const loadTeam = useCallback(async () => {
    try {
      const user = JSON.parse(await AsyncStorage.getItem("user") || "null");
      if (!APPROVER_ROLES.includes(String(user?.role || '').toUpperCase())) { if (isMounted.current) { setTeam(null); setTeamError(false); } return; }
      const token = await getAuthToken();
      const { data } = await axios.get(`${API_URL}/api/v1/admin/dashboard`, { headers: { Authorization: `Bearer ${token}` }, timeout: 20000 });
      if (!isMounted.current) return;
      setTeam({ total: Number(data?.totalEmployees) || 0, checkedIn: Number(data?.checkedIn ?? data?.working) || 0, notCheckedIn: Number(data?.notCheckedIn ?? data?.offline) || 0, stale: Number(data?.staleCount ?? data?.idle) || 0 });
      setTeamError(false);
    } catch (e: any) {
      if (!isMounted.current) return;
      setTeam(null); setTeamError(e?.response?.status !== 403);
    }
  }, []);

  /** Kế toán hôm nay (ACCOUNTANT / SUPER_ADMIN): the same reads as the Kế toán tab; 403 hides the card. */
  const loadFinance = useCallback(async () => {
    try {
      const user = JSON.parse(await AsyncStorage.getItem("user") || "null");
      const role = String(user?.role || '').toUpperCase();
      if (!FINANCE_ROLES.includes(role)) { if (isMounted.current) { setFinance(undefined); setFinanceError(false); } return; }
      if (isMounted.current) setFinance(prev => prev ?? null);
      // Chụp hóa đơn (B116 GĐ1): receipts kept on this phone without network go now, in the background
      void sendKept(user?.id || null).catch(() => {});
      // Same requests (and kept answers) as the Kế toán hub, so opening it right after shows these at once.
      const [groups, missing, adjustments] = await Promise.all([
        share(hubKey(user?.id, 'tasks'), getAccountingTasks), share(hubKey(user?.id, 'missing'), getMissingDocuments),
        role === 'SUPER_ADMIN' ? share(hubKey(user?.id, 'adjustments'), getPendingAdjustments).then(list => list.length) : Promise.resolve(null),
      ]);
      if (!isMounted.current) return;
      setFinance({ tasks: openTaskCount(groups), missing: missing.length, adjustments, route: 'FinanceTab' }); // every accounting role has the Kế toán tab (B116)
      setFinanceError(false);
      if (gonOn()) {
        // B240f: the accountant's Hôm nay — today's money and the "Cần làm" counts, each a read the server already allows.
        const month = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7);
        const [flow, advances, papers] = await Promise.all([getCashFlow().catch(() => null), getAdvances(month).catch(() => []), listPapers().catch(() => [])]);
        if (!isMounted.current) return;
        setGonMoney(flow ? { in: Number(flow.periods?.today?.in || 0), out: Number(flow.periods?.today?.out || 0), cash: flow.balance?.cash ? Number(flow.balance.cash.amount) : null } : null);
        // B259: the employees' advance requests get their own row (Duyệt), so "việc kế toán khác" does not count them again
        const asks = Number(groups.find(g => g.id === 'SALARY_ADVANCE_REQUEST')?.total) || 0;
        setGonNeeds({ untagged: flow?.tags?.untagged || 0, untaggedDay: untaggedDay(flow), asks, advances: advances.filter(a => a.state === 'WAITING_TRANSFER').length, papers: papers.length, missing: missing.length, tasks: openTaskCount(groups) - asks });
      }
      prefetchHub(user?.id, role);
    } catch (e: any) {
      if (!isMounted.current) return;
      if (e?.response?.status === 403) { setFinance(undefined); setFinanceError(false); } else setFinanceError(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
      checkPayrollAlerts();
      loadTodos();
      loadTeam();
      loadFinance();
    }, [loadData, checkPayrollAlerts, loadTodos, loadTeam, loadFinance])
  );

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('payroll-data-changed', checkPayrollAlerts);
    return () => subscription.remove();
  }, [checkPayrollAlerts]);

  // B260: a task update left the offline queue, so the "Việc của tôi" card must show the server's state.
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(TASK_QUEUE_DRAINED, () => { loadTodos(); });
    return () => subscription.remove();
  }, [loadTodos]);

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

  const refresh = () => { setRefreshing(true); loadData(); checkPayrollAlerts(); loadTodos(); loadTeam(); loadFinance(); };

  // Đề xuất B240f: the slimmed Hôm nay (staff, office, accountant); quản lý and the owner keep HomeDashboard.
  const gon = UI_GON && !!gonTabs(profile?.role);
  const endOpen = shiftStatus === 'ACTIVE' && now >= privacyDay(now) + SHIFT_TIMES.overtimeOpen;
  // Same request as Ca làm's own slide: TrackingScreen runs handleEndShift(true), the hold being the confirmation.
  const handleEndPress = () => { hapticFeedback.action(); navigation.navigate("TrackingTab", { endShift: Date.now() }); };
  // The accountant's thumb zone stays for the money: the stub comes back only to start or to end the shift.
  // B270 (theme/uiHuong.ts, two directions shown to the owner, none chosen yet): E draws the slimmed Hôm nay as a sign with its
  // keypad standing on the tab keys; F as the line of the day, which carries the shift's action itself (no pinned block).
  const Gon: React.ComponentType<React.ComponentProps<typeof HomeDayline>> = UI_HUONG === 'e' ? HomeKeypad : UI_HUONG === 'f' ? HomeDayline : UI_HUONG === 'h' ? HomeExpressive : HomeGon;
  // hướng H (B270-2o): the bento carries the shift as its largest block and the shift's keys right under it, in the page like F
  // (a band floating over the tab bar covered the list, Claude chat 02/01 01:46)
  const keys = gon && UI_HUONG === 'e';
  // H pins nothing on the full Hôm nay either: HomeDashboard draws the same keys in the page (pinnedAction off)
  const showStub = !(UI_HUONG === 'h' || (gon && UI_HUONG === 'f')) && (!gon || !gonTabs(profile?.role)?.includes('flow') || shiftStatus === 'NO_SHIFT' || endOpen);
  const gonHours = planHours || `${SHIFT_HOURS.start} – ${SHIFT_HOURS.end}`;

  // Cùng luồng với tab Ca làm: TrackingScreen nhận yêu cầu và chạy handleStartShift (quyền → GPS → API → lưu).
  const handleStartPress = () => {
    hapticFeedback.action();
    navigation.navigate("TrackingTab", { startShift: Date.now() });
  };
  // "Check-in ảnh" ở Hôm nay: Ca làm nhận yêu cầu và mở camera (cùng luồng, cùng điều kiện chặn của nút ở Ca làm).
  const handleCheckinPress = () => {
    hapticFeedback.action();
    navigation.navigate("TrackingTab", { openCheckin: Date.now() });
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
  // White behind the status bar (joins the white app bar of Hôm nay, the app's dark status-bar default); the page is the canvas.
  // B240b: kiểu A paints it the shift's colour block, kiểu B leaves it clear over the sky (palette.screenGround).
  const statusGround = UI_KIEU === 'a' ? stateBlocks[blockKey(shiftStatus)].bg : theme.colors.screenGround;
  return <SafeAreaView style={{ flex: 1, backgroundColor: statusGround }} edges={['top', 'left', 'right']}>
    <Animated.ScrollView style={{ flex: 1, backgroundColor: theme.colors.screenGround }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 36 + (showStub ? stubHeight : 0) }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.navy} />}
      scrollEventThrottle={16} onScroll={UI_KIEU === 'b' ? Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }) : undefined}>
      <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
        {gon ? <Gon shift={{ loading: isLoading && !profile, canStart: canStartAttendance(now, profile?.role || ''), shiftStart, onStart: handleStartPress, onCheckin: handleCheckinPress, onEnd: handleEndPress, endOpen }}
          role={profile?.role} name={profile?.fullName || profile?.username || 'Bạn'} status={shiftStatus} elapsed={elapsedTime}
          hours={gonHours} stub={showStub} online={isOnline} pending={queueCount} gpsOff={!hasLocationPerm || !locationOn} justStarted={justStarted}
          gpsProblem={gpsProblem} onFixGps={() => { void fixShiftGps(); }}
          tasks={openTasks} todos={todos} money={gonMoney} needs={gonNeeds} onNavigate={(r, params) => { hapticFeedback.touch(); navigation.navigate(r, params); }}
          report={shiftStatus === 'ENDED' && doneToday ? { text: composeDayReport(timeline || [], doneToday), state: reportSend } : null} onSendReport={text => void sendReport(text)} />
        : <HomeDashboard ownerId={profile?.id} name={profile?.fullName || profile?.username || 'Bạn'} avatarUrl={profile?.avatarUrl}
          status={shiftStatus} elapsed={elapsedTime} justStarted={justStarted} online={isOnline} pending={queueCount} locationPermission={hasLocationPerm} locationServices={locationOn} clockSkewMs={clockSkew} gpsProblem={gpsProblem} onFixGps={() => { void fixShiftGps(); }} loading={isLoading && !profile}
          canStart={canStartAttendance(now, profile?.role || '')} exempt={profile?.attendanceMode === 'EXEMPT'}
          salaryUnread={hasUnreadSalary} payrollUnread={hasUnreadPayroll} showStaff={DIRECTORY_ROLES.includes(String(profile?.role || '').toUpperCase())}
          notices={notices} noticeError={noticeError} onRetryNotices={checkPayrollAlerts}
          todos={todos} todoError={todoError} onRetryTodos={loadTodos}
          now={now} unreadCount={unreadCount} shiftStart={shiftStart} breakMinutes={breakMinutes} overtimeStart={overtimeStart}
          shiftless={!!profile?.allowTrackingWithoutShift} pointsToday={pointsToday}
          salary={salary} timesheet={timesheet} payError={payError}
          team={team} teamError={teamError} onRetryTeam={loadTeam}
          finance={finance} financeError={financeError} onRetryFinance={loadFinance}
          cards={homeCards(profile?.role)} teamRoute={teamRoute(profile?.role)}
          onCheckin={handleCheckinPress} timeline={timeline} route={route} routeCheckins={routeCheckins} weekStarts={weekStarts}
          pinnedAction={showStub} onStart={handleStartPress} onRefresh={refresh} onNavigate={route => { hapticFeedback.touch(); navigation.navigate(route); }} scrollY={scrollY} />}
      </Animated.View>
    </Animated.ScrollView>
    {/* Đề xuất B240: the one action of Hôm nay as a ticket stub in the thumb zone, standing on the dock's top edge */}
    {/* B240c kiểu C: edge to edge, slid under the tab bar so the two make one forest slab */}
    <View pointerEvents="box-none" style={keys ? { position: 'absolute', left: 0, right: 0, bottom: dockTop(insets.bottom) } : UI_KIEU === 'c' ? { position: 'absolute', left: 0, right: 0, bottom: dockTop(insets.bottom) - slab.overlap } : { position: 'absolute', left: UI_KIEU === 'd' ? 16 : 12, right: UI_KIEU === 'd' ? 16 : 12, bottom: dockTop(insets.bottom) + 8 }}>
      {showStub && keys ? <HomeKeys status={shiftStatus} loading={isLoading && !profile} canStart={canStartAttendance(now, profile?.role || '')} onStart={handleStartPress} onCheckin={handleCheckinPress}
        onEnd={handleEndPress} endOpen={endOpen} onNavigate={route => { hapticFeedback.touch(); navigation.navigate(route); }} onHeight={setStubHeight} />
        : showStub ? <HomeAction style={UI_KIEU === 'c' ? { paddingBottom: slab.overlap } : undefined} status={shiftStatus} elapsed={elapsedTime} loading={isLoading && !profile} canStart={canStartAttendance(now, profile?.role || '')}
        shiftStart={shiftStart} breakMinutes={breakMinutes} onStart={handleStartPress} onCheckin={handleCheckinPress} onEnd={gon ? handleEndPress : undefined} endOpen={endOpen} hours={gon ? gonHours : undefined}
        onNavigate={route => { hapticFeedback.touch(); navigation.navigate(route); }} onHeight={setStubHeight} /> : null}
    </View>
    <RefreshMark refreshing={refreshing} />
  </SafeAreaView>;
}
