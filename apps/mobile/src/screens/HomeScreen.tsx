import HomeDashboard from '../components/home/HomeDashboard';
import React, { useState, useEffect, useCallback, useRef } from "react";
import { ScrollView, RefreshControl, Animated, DeviceEventEmitter } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import NetInfo from "@react-native-community/netinfo";
import { getUnsyncedLocations } from "../services/LocationQueue";
import { getUnsyncedCheckins } from "../services/CheckinQueue";
import { getUnsyncedAttendances } from "../services/AttendanceQueue";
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


const ATTENDANCE_STATUS_KEY = "attendance_shift_status";
const ATTENDANCE_START_TIME_KEY = "attendance_shift_start_time";

export default function HomeScreen({ navigation }: any) {
  const [profile, setProfile] = useState<any>(null);
  const [shiftStatus, setShiftStatus] = useState<string>("NO_SHIFT");
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [queueCount, setQueueCount] = useState<number>(0);
  const [hasLocationPerm, setHasLocationPerm] = useState(true);
  const [elapsedTime, setElapsedTime] = useState("00h 00m");

  // Check-in transition state: 'idle' | 'processing' | 'success'
  const [checkinStage, setCheckinStage] = useState<'idle' | 'processing' | 'success'>('idle');

  // Payroll & Salary alerts and unread status
  const [hasUnreadPayroll, setHasUnreadPayroll] = useState(false);
  const [payrollNotification, setPayrollNotification] = useState<any>(null);
  const [hasUnreadSalary, setHasUnreadSalary] = useState(false);
  const [salaryNotification, setSalaryNotification] = useState<any>(null);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const successScaleAnim = useRef(new Animated.Value(0)).current;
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
    const startTimeStr = await AsyncStorage.getItem(ATTENDANCE_START_TIME_KEY);
    if (startTimeStr) {
      const startMs = parseInt(startTimeStr, 10);
      let nowMs = Date.now();

      const savedStatus = await AsyncStorage.getItem(ATTENDANCE_STATUS_KEY);
      const isOvertime = savedStatus === "OVERTIME";

      const vnStartMs = startMs + 25200000; // UTC+7
      const vnDayStartMs = vnStartMs - (vnStartMs % 86400000);
      const cutoffHours = isOvertime ? 22 : 17.5;
      const vnCutoffMs = vnDayStartMs + (cutoffHours * 3600000);
      const capMs = vnCutoffMs - 25200000;

      if (nowMs > capMs) {
        nowMs = capMs;
      }

      // Trừ đi thời gian của các khoảng tạm rời ca (breaks)
      let breakDurationMs = 0;
      try {
        const breaksStr = await AsyncStorage.getItem("attendance_shift_breaks");
        if (breaksStr) {
          const list = JSON.parse(breaksStr);
          for (const b of list) {
            const bStart = new Date(b.startTime).getTime();
            const bEnd = b.endTime ? new Date(b.endTime).getTime() : nowMs;
            breakDurationMs += Math.max(0, bEnd - bStart);
          }
        }
      } catch {}

      let diffMs = nowMs - startMs - breakDurationMs;
      if (diffMs < 0) diffMs = 0;
      const h = Math.floor(diffMs / 3600000);
      const m = Math.floor((diffMs % 3600000) / 60000);
      setElapsedTime(
        `${h.toString().padStart(2, "0")}h ${m.toString().padStart(2, "0")}m`,
      );
    }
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
    const t0 = Date.now();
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
                !prev || prev.id !== parsed.id ? parsed : prev,
              );
          }
        } catch (e) {}
      }

      if (isMounted.current && savedStatus) setShiftStatus(savedStatus);
      if (isMounted.current) setHasLocationPerm(permResult.status === "granted");
      if (isMounted.current) setIsOnline(!!net.isConnected);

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
    try {
      const [slips, salarySlips, notifs, lastSeenId, lastSeenSalaryId] = await Promise.all([
        getMyPayrollSlips().catch(() => []),
        getMySalarySlips().catch(() => []),
        getMyNotifications().catch(() => []),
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
      }
    } catch (e) {}
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
      checkPayrollAlerts();
    }, [loadData, checkPayrollAlerts])
  );

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('payroll-data-changed', checkPayrollAlerts);
    return () => subscription.remove();
  }, [checkPayrollAlerts]);

  const handleCheckinPress = () => {
    if (isActive) {
      hapticFeedback.touch();
      navigation.navigate("TrackingTab");
      return;
    }

    if (checkinStage !== 'idle') return;

    hapticFeedback.action();
    setCheckinStage('processing');

    setTimeout(() => {
      if (!isMounted.current) return;
      setCheckinStage('success');
      successScaleAnim.setValue(0);

      hapticFeedback.success();

      Animated.spring(successScaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 60,
        useNativeDriver: true,
      }).start();

      setTimeout(() => {
        if (!isMounted.current) return;
        navigation.navigate("TrackingTab");
        setTimeout(() => {
          if (isMounted.current) {
            setCheckinStage('idle');
            successScaleAnim.setValue(0);
          }
        }, 600);
      }, 700);
    }, 450);
  };

  useEffect(() => {
    loadData();
    const unsubscribeNet = NetInfo.addEventListener((state) => {
      if (isMounted.current) setIsOnline(!!state.isConnected);
    });
    const unsubscribeFocus = navigation.addListener("focus", () => {
      if (isMounted.current) loadData();
    });
    return () => {
      unsubscribeNet();
      unsubscribeFocus();
    };
  }, [loadData, navigation]);

  const isActive = shiftStatus === "ACTIVE" || shiftStatus === "ON_BREAK" || shiftStatus === "OVERTIME";

  const openNotice = (kind: 'salary' | 'payroll') => {
    const notice = kind === 'salary' ? salaryNotification : payrollNotification;
    if (!notice) return;
    hapticFeedback.action();
    markNotificationRead(notice.id).catch(() => {});
    const slipId = notice.data?.slipId || notice.slipId;
    if (kind === 'salary') setSalaryNotification(null); else setPayrollNotification(null);
    if (slipId) navigation.navigate(kind === 'salary' ? 'SalaryDetail' : 'PayrollDetail', { slipId, notificationId: notice.id });
    else navigation.navigate(kind === 'salary' ? 'SalaryList' : 'PayrollList');
  };
  const notices = [
    ...(salaryNotification ? [{ id: salaryNotification.id, title: salaryNotification.title, body: salaryNotification.body, onPress: () => openNotice('salary') }] : []),
    ...(payrollNotification ? [{ id: payrollNotification.id, title: payrollNotification.title, body: payrollNotification.body, onPress: () => openNotice('payroll') }] : []),
  ];
  return <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 36 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} tintColor={theme.colors.primary} />}>
      <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
        <HomeDashboard ownerId={profile?.id} name={profile?.fullName || profile?.username || 'Bạn'} employeeCode={profile?.employeeCode} avatarUrl={profile?.avatarUrl}
          status={shiftStatus} elapsed={elapsedTime} online={isOnline} pending={queueCount} locationPermission={hasLocationPerm} loading={isLoading && !profile}
          stage={checkinStage} salaryUnread={hasUnreadSalary} payrollUnread={hasUnreadPayroll} showStaff={profile?.role !== 'EMPLOYEE'} notices={notices}
          onWork={handleCheckinPress} onNavigate={route => { hapticFeedback.touch(); navigation.navigate(route); }} />
      </Animated.View>
    </ScrollView>
  </SafeAreaView>;
}
