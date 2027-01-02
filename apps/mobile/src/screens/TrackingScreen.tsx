import { appendDiagnosticLog } from '../services/DiagnosticHelper';
import ShiftStartPanel from '../components/tracking/ShiftStartPanel';
import TrackingInstrument from '../components/tracking/TrackingInstrument';
import RouteSheet from '../components/tracking/RouteSheet';
import ShiftAction from '../components/tracking/ShiftAction';
import { UI_HUONG } from '../theme/uiHuong';
import { ShiftSign, ShiftKeys } from '../components/look/keypad';
import { BloomShiftSign, BloomShiftKeys } from '../components/look/bloomShift';
import { useJustStarted } from '../components/look/bloomVui';
import { ShiftNow } from '../components/look/dayline';
import { loadHomeToday } from '../services/HomeTodayData';
import type { RoutePoint } from '../utils/homeToday';
import ShiftStatusChips from '../components/tracking/ShiftStatusChips';
import PlaceHint from '../components/tracking/PlaceHint';
import { Button, Card, Chip, ChipTone } from '../components/ui';
import { useVisualMotion } from '../hooks/useVisualMotion';
import { useDeveloperAccess } from '../hooks/useDeveloperAccess';
import { getDeveloperGeneration } from '../services/DeveloperAccessState';
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Alert,
  Platform,
  PermissionsAndroid,
  ScrollView,
  ActivityIndicator,
  Image,
  AppState,
  AppStateStatus,
  LayoutAnimation,
  UIManager,
  Animated,
  Modal,
  DeviceEventEmitter,
  TouchableOpacity,
  Linking,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import {
  X,
  UploadCloud,
  Camera,
  RefreshCw,
  ShieldCheck,
  MapPin,
  Zap,
  History,
  ChevronRight,
} from "lucide-react-native";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import uuid from "react-native-uuid";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import axios from "axios";
import { getAuthToken } from "../services/TokenStorage";
import { readWifi, wifiBody, wifiHint } from "../services/CompanyWifi";
import { outsideSiteMessage } from "../utils/siteMessage";
import { CameraView, useCameraPermissions } from "expo-camera";

import {
  startHeartbeatService,
  stopHeartbeatService,
} from "../services/HeartbeatService";
import { insertLocation, getUnsyncedLocations } from "../services/LocationQueue";
import {
  syncAll,
  startSyncInterval,
  stopSyncInterval,
  getIsSyncing,
  sendCheckinNow,
  isCheckinSending,
} from "../services/SyncService";
import { insertCheckin, getTodayCheckins, getUnsyncedCheckins } from "../services/CheckinQueue";
import {
  insertAttendanceEvent,
  initAttendanceDatabase,
  getUnsyncedAttendances,
} from "../services/AttendanceQueue";
import {
  connectSocket,
  disconnectSocket,
  emitLocationUpdate,
} from "../services/SocketClient";
import { keepLiveFix } from "../services/LiveViewer";
import {
  startBackgroundTracking,
  stopBackgroundTracking,
} from "../services/BackgroundTasks";
import { LocationKalmanFilter } from "../services/LocationKalmanFilter";
import { getTrackingPolicy, canStartAttendance, TrackingPolicy } from "../utils/trackingPolicy";
import { theme, stateBlocks, blockKey, glass, UI_KIEU } from "../theme";
import { isReduceMotionEnabled } from "../theme/motion";
import { BlurView } from "expo-blur";
import AnimatedButton from "../components/AnimatedButton";
import BatteryOptimizationGuard from "../components/BatteryOptimizationGuard";
import DiagnosticModal from "../components/DiagnosticModal";
import LogoMotion from "../components/brand/LogoMotion";
import { canCollectLocation, confirmAfternoonResume, overtimeRegistrationOpen, overtimeStartOf, readOvertimeStart, saveShiftPlan, SHIFT_HOURS, trackingWindowOpen } from '../services/ShiftPrivacy';
import { gpsLocallyPaused } from '../services/DeveloperGpsPrivacyState';
import { CUSTOM_TAB_BAR_HEIGHT } from "../navigation/AppNavigator";
import { gonOn, UI_GON } from "../navigation/uiGon";
import { hapticFeedback } from "../utils/haptics";
import { shrinkCheckinPhoto } from "../utils/checkinPhoto";
import ScreenPurpose from '../components/ui/ScreenPurpose';

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "https://tracking-ih70.onrender.com";
export type ShiftStatus = "NO_SHIFT" | "ACTIVE" | "ON_BREAK" | "OVERTIME" | "ENDED";
const ATTENDANCE_STATUS_KEY = "attendance_shift_status";
const ATTENDANCE_START_TIME_KEY = "attendance_shift_start_time";
const ATTENDANCE_BREAKS_KEY = "attendance_shift_breaks";
const ATTENDANCE_OVERTIME_START_KEY = "attendance_shift_overtime_start";

export const useBottomBarLayout = () => {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 16);
  const bottomOffsetWithTabBar = bottomInset + CUSTOM_TAB_BAR_HEIGHT;
  return {
    insets,
    bottomInset,
    tabBarHeight: CUSTOM_TAB_BAR_HEIGHT,
    bottomOffsetWithTabBar,
  };
};

export default function TrackingScreen({ navigation, route }: any) {
  const { insets, bottomInset, bottomOffsetWithTabBar } = useBottomBarLayout();
  const visualMotion = useVisualMotion();
  const [currentLocation, setCurrentLocation] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
    speed?: number | null;
  } | null>(null);
  const isDeveloper = useDeveloperAccess();
  const [user, setUser] = useState<any>(null);

  const [shiftStatus, setShiftStatus] = useState<ShiftStatus>("NO_SHIFT");
  const [breaks, setBreaks] = useState<any[]>([]);
  const [overtimeStart, setOvertimeStart] = useState<string | null>(null);
  const [isBreakLoading, setIsBreakLoading] = useState(false);
  const [isOvertimeLoading, setIsOvertimeLoading] = useState(false);
  const [todayCheckins, setTodayCheckins] = useState<any[]>([]);
  const [isShiftLoading, setIsShiftLoading] = useState(false);
  const [shiftLoadingStep, setShiftLoadingStep] = useState<string>("");
  const [cameraReady, setCameraReady] = useState(false);
  const [locationPermission, setLocationPermission] = useState<
    "unknown" | "foreground" | "always" | "denied"
  >("unknown");
  const [isOnline, setIsOnline] = useState(true);
  const [elapsedTime, setElapsedTime] = useState("00:00:00");
  const [shiftStart, setShiftStart] = useState<number | null>(null); // kiểu D: where the day ring's worked span begins (ShiftAction)
  const [showBatteryHint, setShowBatteryHint] = useState(false);
  // Hiển thị trạng thái (chip, thẻ đo): đọc lại quy tắc ghi vị trí, không tự bật/tắt GPS.
  const [gpsAllowed, setGpsAllowed] = useState(false);
  const [devPaused, setDevPaused] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  // Đề xuất B240 (Theo dõi): today's points for the route sheet, from Hôm nay's local loader (read-only SQLite, no network),
  // at most every 30 s; and the pinned action stub's height, so the last card scrolls clear of it.
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([]);
  const [stubHeight, setStubHeight] = useState(0);
  // hướng H: the mascot cheers on the shift's block when the shift has just started on this screen (never in other looks)
  const justStarted = useJustStarted(shiftStatus, UI_HUONG === "h");
  // H: Ca làm also cheers for a start it ran itself (its own hold, or Hôm nay's request landing here from the full Hôm nay, which
  // stays on Ca làm): useJustStarted skips the first 2.5 s after the screen mounts, and opening Ca làm to start is that case
  const startAskedRef = useRef(0);
  const [startedHere, setStartedHere] = useState(false);
  useEffect(() => {
    if (shiftStatus === "ACTIVE" && startAskedRef.current && Date.now() - startAskedRef.current < 120000) { startAskedRef.current = 0; setStartedHere(true); }
  }, [shiftStatus]);
  const routeReadAt = useRef(0);
  useEffect(() => {
    if (!user?.id || Date.now() - routeReadAt.current < 30000) return;
    routeReadAt.current = Date.now();
    loadHomeToday(user.id).then(today => setRoutePoints(today.points)).catch(() => {});
  }, [user?.id, currentLocation, shiftStatus]);
  const [syncNote, setSyncNote] = useState<{ text: string; tone: ChipTone } | null>(null);
  const [now, setNow] = useState(Date.now());
  const startRequestRef = useRef<number | null>(null);
  const endRequestRef = useRef<number | null>(null);
  const checkinRequestRef = useRef<number | null>(null);

  const locationWatchRef = useRef<Location.LocationSubscription | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Ref to avoid stale closure in GPS callback
  const userRef = useRef<any>(null);
  // Kalman filter for foreground — persists across re-renders, reset on shift start
  const fgKalman = useRef(new LocationKalmanFilter(0.0001, 0.005)).current;
  // Last emitted position for smart throttle (avoid spamming socket when standing still)
  const lastEmittedRef = useRef<{ lat: number; lng: number } | null>(null);
  const bootInProgressRef = useRef(false);
  const resumeInProgressRef = useRef(false);


  // Check-in UX State
  const [capturedImageUri, setCapturedImageUri] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadingStep, setUploadingStep] = useState<string>("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successSending, setSuccessSending] = useState(false);
  const [checkinType, setCheckinType] = useState<"REGULAR" | "OVERTIME">(
    "REGULAR",
  );
  const [policy, setPolicy] = useState<TrackingPolicy>(
    getTrackingPolicy(Date.now()),
  );

  // AI Camera Check-in State
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  // Smaller copy of the last photo, made in the background while the user reviews it (see utils/checkinPhoto).
  const shrunkPhotoRef = useRef<{ from: string; task: Promise<string> } | null>(null);

  // Hidden Diagnostic Modal State (chạm 5 lần vào huy hiệu)
  const [isDiagModalVisible, setIsDiagModalVisible] = useState(false);
  const diagTapCountRef = useRef(0);
  const diagTapTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!isDeveloper) {
      setIsDiagModalVisible(false);
      diagTapCountRef.current = 0;
      if (diagTapTimerRef.current) clearTimeout(diagTapTimerRef.current);
    }
  }, [isDeveloper]);

  const handleDiagBadgePress = () => {
    if (!isDeveloper) return;
    diagTapCountRef.current += 1;
    if (diagTapTimerRef.current) clearTimeout(diagTapTimerRef.current);
    if (diagTapCountRef.current >= 5) {
      diagTapCountRef.current = 0;
      hapticFeedback.action();
      setIsDiagModalVisible(true);
    } else {
      diagTapTimerRef.current = setTimeout(() => {
        diagTapCountRef.current = 0;
      }, 2000);
    }
  };



  // Keep userRef in sync so GPS callback always has the latest user (avoids stale closure)
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    const interval = setInterval(() => {
      setPolicy(getTrackingPolicy(Date.now()));
      setNow(Date.now());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const refreshStatusView = async () => {
    const currentUser = userRef.current;
    if (!currentUser?.id) return;
    const [allowed, paused, locs, chks, atts] = await Promise.all([
      canCollectLocation(Date.now(), currentUser.id),
      gpsLocallyPaused(currentUser.id).catch(() => false),
      getUnsyncedLocations(currentUser.id).catch(() => []),
      getUnsyncedCheckins(currentUser.id).catch(() => []),
      getUnsyncedAttendances(currentUser.id).catch(() => []),
    ]);
    setGpsAllowed(allowed);
    setDevPaused(paused);
    setPendingCount(locs.length + chks.length + atts.length);
  };
  useEffect(() => {
    void refreshStatusView().catch(() => {});
    const sub = DeviceEventEmitter.addListener('developer_gps_privacy_changed', () => { void refreshStatusView().catch(() => {}); });
    return () => sub.remove();
  }, [shiftStatus, user?.id, user?.allowTrackingWithoutShift, now, overtimeStart, todayCheckins.length, isOnline]);

  // Check one-off battery optimization hint on Android
  useEffect(() => {
    if (Platform.OS === "android") {
      AsyncStorage.getItem("@battery_hint_dismissed").then((val) => {
        if (val !== "1") {
          setShowBatteryHint(true);
        }
      });
    }
  }, []);

  const handleDismissBatteryHint = async () => {
    setShowBatteryHint(false);
    await AsyncStorage.setItem("@battery_hint_dismissed", "1");
  };

  const handleOpenBatterySettings = async () => {
    await handleDismissBatteryHint();
    Linking.openSettings();
  };

  const updateElapsedTime = async () => {
    const startTimeStr = await AsyncStorage.getItem(ATTENDANCE_START_TIME_KEY);
    if (startTimeStr) {
      const startMs = parseInt(startTimeStr, 10);
      let nowMs = Date.now();
      
      const currentStatus = await AsyncStorage.getItem(ATTENDANCE_STATUS_KEY);
      const isOvertime = currentStatus === "OVERTIME" || !!(await AsyncStorage.getItem(ATTENDANCE_OVERTIME_START_KEY));

      const vnStartMs = startMs + 25200000; // UTC+7
      const vnDayStartMs = vnStartMs - (vnStartMs % 86400000);
      // Mốc giới hạn: 22:00 nếu là OVERTIME, 17:30 nếu là ca thường
      const cutoffHours = isOvertime ? 22 : 17.5;
      const vnCutoffMs = vnDayStartMs + (cutoffHours * 3600000);
      const capMs = vnCutoffMs - 25200000;

      if (nowMs > capMs) {
        nowMs = capMs;
      }

      // Trừ đi thời gian của các khoảng tạm rời ca (breaks)
      let breakDurationMs = 0;
      try {
        const breaksStr = await AsyncStorage.getItem(ATTENDANCE_BREAKS_KEY);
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
      const s = Math.floor((diffMs % 60000) / 1000);
      setElapsedTime(
        `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`,
      );
      setShiftStart(startMs);
    } else {
      setElapsedTime("00:00:00");
      setShiftStart(null);
    }
  };

  const checkExistingShift = async () => {
    const authGeneration = getDeveloperGeneration();
    const t0 = Date.now();
    if (__DEV__) console.log(`[PERF][${t0}] TrackingScreen checkExistingShift started`);
    try {
      const [userData, savedStatus, savedBreaks, savedOtStart] = await Promise.all([
        AsyncStorage.getItem("user"),
        AsyncStorage.getItem(ATTENDANCE_STATUS_KEY),
        AsyncStorage.getItem(ATTENDANCE_BREAKS_KEY),
        AsyncStorage.getItem(ATTENDANCE_OVERTIME_START_KEY),
      ]);
      let parsedUser = null;
      if (userData) {
        try {
          parsedUser = JSON.parse(userData);
          setUser(parsedUser);
        } catch {}
      }
      if (savedStatus) setShiftStatus(savedStatus as ShiftStatus);
      if (savedBreaks) {
        try {
          setBreaks(JSON.parse(savedBreaks));
        } catch {}
      }
      if (savedOtStart) setOvertimeStart(savedOtStart);

      await Promise.all([
        initAttendanceDatabase().catch(() => {}),
        parsedUser?.id ? loadCheckins().catch(() => {}) : Promise.resolve(),
      ]);

      if (__DEV__) console.log(`[PERF][${Date.now()}] TrackingScreen checkExistingShift local load took ${Date.now() - t0}ms`);

      // Đồng bộ ca mới nhất từ server theo Single Source of Truth
      getAuthToken().then(async (token) => {
        if (!token) return;
        try {
          const shiftRes = await axios.get(`${API_URL}/api/v1/attendance/current`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 5000,
          });
          const serverShift = shiftRes.data?.data;
          if (serverShift && serverShift.startTime && !serverShift.endTime) {
            const serverStatus = (serverShift.status || "ACTIVE") as ShiftStatus;
            await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, serverStatus);
            const startMs = new Date(serverShift.startTime).getTime();
            await AsyncStorage.setItem(ATTENDANCE_START_TIME_KEY, startMs.toString());
            if (serverShift.breaks) {
              setBreaks(serverShift.breaks);
              await AsyncStorage.setItem(ATTENDANCE_BREAKS_KEY, JSON.stringify(serverShift.breaks));
            }
            if (serverShift.overtimeStart) {
              setOvertimeStart(serverShift.overtimeStart);
              await AsyncStorage.setItem(ATTENDANCE_OVERTIME_START_KEY, serverShift.overtimeStart);
            }
            setShiftStatus(serverStatus);
          } else if (serverShift === null) {
            // Server đã kết thúc ca (cưỡng chế đóng lúc 17:30 hoặc 22:00)
            if (savedStatus && savedStatus !== "NO_SHIFT" && savedStatus !== "ENDED") {
              setShiftStatus("ENDED");
              await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, "ENDED");
              await AsyncStorage.removeItem(ATTENDANCE_START_TIME_KEY);
              await AsyncStorage.removeItem(ATTENDANCE_BREAKS_KEY);
              await AsyncStorage.removeItem(ATTENDANCE_OVERTIME_START_KEY);
            }
          }
        } catch (err) {}

        // Silent token validation ping
        try {
          const meRes = await axios.get(`${API_URL}/api/v1/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 5000,
          });
          if (meRes.data?.user) {
            if (authGeneration !== getDeveloperGeneration()) return;
            const freshUser = { ...(parsedUser || {}), ...meRes.data.user, isDeveloper: meRes.data.user.isDeveloper === true };
            await AsyncStorage.setItem("user", JSON.stringify(freshUser));
            setUser(freshUser);
          }
        } catch (e: any) {
          if (e.response?.status === 401) {
            const { handleUnauthorized } =
              await import("../services/SyncService");
            await handleUnauthorized(e);
          }
        }
      }).catch(() => {});
    } catch (err) {}
  };

  useEffect(() => {
    const handleAppStateChange = async (nextAppState: AppStateStatus, nativeReady = false) => {
      if (nextAppState === "active" && !resumeInProgressRef.current && !bootInProgressRef.current) {
        resumeInProgressRef.current = true;
        try {
          await initAttendanceDatabase();
          const { initCheckinDatabase } =
            await import("../services/CheckinQueue");
          const { initDatabase: initLocationDatabase } =
            await import("../services/LocationQueue");
          await initCheckinDatabase();
          await initLocationDatabase();

          const currentUser = userRef.current;
          if (AppState.currentState === 'active' && currentUser?.id && await canCollectLocation(Date.now(), currentUser.id)) {
            // Registration can survive a stalled provider; refresh only while visible and admitted.
            stopForegroundWatch();
            connectSocket();
            const nativeStarted = nativeReady || await startBackgroundTracking();
            await appendDiagnosticLog(`[GPS_RESUME] nativeStarted=${nativeStarted}`);
            await startForegroundWatch();
            startHeartbeatService();
            startSyncInterval(currentUser.id);
            void syncAll(currentUser.id).catch(console.error);
          }
        } catch (e) {}
        finally { resumeInProgressRef.current = false; }
      }
    };
    const subscription = AppState.addEventListener(
      "change",
      handleAppStateChange,
    );
    const shiftSub = DeviceEventEmitter.addListener(
      "shift_restored",
      checkExistingShift,
    );

    const gpsSub = DeviceEventEmitter.addListener('developer_gps_privacy_changed', ({ paused, nativeReady }) => {
      if (paused) { stopForegroundWatch(); setCurrentLocation(null); }
      else void handleAppStateChange('active', nativeReady === true);
    });
    checkExistingShift();

    return () => {
      gpsSub.remove();
      subscription.remove();
      shiftSub.remove();
      if (locationWatchRef.current) locationWatchRef.current.remove();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  useEffect(() => {
    if (user) loadCheckins();
  }, [user]);

  const bootShift = async () => {
    if (bootInProgressRef.current || !user) return;

    bootInProgressRef.current = true;
    const BOOT_KEY = "boot_in_progress";
    const STEP_KEY = "boot_last_step";
    try {
      if ((await AsyncStorage.getItem(BOOT_KEY)) === "1") {
        const step = await AsyncStorage.getItem(STEP_KEY);
        await AsyncStorage.removeItem(BOOT_KEY);
        Alert.alert(
          "Lỗi khởi động ca",
          `Tiến trình văng tại bước: ${step}. Hãy chụp lại màn hình này và báo cáo logcat.`,
          [
            {
              text: "Thoát ca",
              onPress: async () => {
                await AsyncStorage.removeItem(ATTENDANCE_STATUS_KEY);
                setShiftStatus("NO_SHIFT");
              },
            },
            {
              text: "Thử lại",
              onPress: () => {
                bootInProgressRef.current = false;
                bootShift();
              },
            },
          ],
        );
        return;
      }

      await AsyncStorage.setItem(BOOT_KEY, "1");

      await AsyncStorage.setItem(STEP_KEY, "socket");
      connectSocket();

      // Start the native service before waiting for a foreground GPS fix.
      await AsyncStorage.setItem(STEP_KEY, "bgTracking");
      await startBackgroundTracking().catch((err) =>
        console.warn("[TrackingScreen] Background tracking start failed:", err),
      );

      await AsyncStorage.setItem(STEP_KEY, "fgWatch");
      await startForegroundWatch();

      await AsyncStorage.setItem(STEP_KEY, "heartbeat");
      startHeartbeatService();

      await AsyncStorage.setItem(STEP_KEY, "sync");
      startSyncInterval(user.id);

      updateElapsedTime();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = setInterval(updateElapsedTime, 1000);
    } finally {
      await AsyncStorage.removeItem(BOOT_KEY);
      bootInProgressRef.current = false;
    }
  };

  useEffect(() => {
    let unsubscribeNetInfo: (() => void) | undefined;

    if ((shiftStatus === "ACTIVE" || shiftStatus === "OVERTIME") && user) {
      bootShift();

      unsubscribeNetInfo = NetInfo.addEventListener((state) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setIsOnline(!!state.isConnected);
        if (state.isConnected) {
          syncAll(user.id)
            .then(() => loadCheckins())
            .catch(console.error);
        }
      });
    } else if (user?.allowTrackingWithoutShift) {
      // User được bật cờ allowTrackingWithoutShift: tự chạy background tracking trong khung giờ cho phép
      const runShiftlessTracking = async () => {
        const policyNow = getTrackingPolicy(Date.now());
        if (policyNow === "ALLOWED") {
          const { status: bgStatus } = await Location.getBackgroundPermissionsAsync();
          if (bgStatus === "granted") {
            connectSocket();
            await startBackgroundTracking().catch((err) =>
              console.warn("[TrackingScreen] Shiftless tracking start failed:", err),
            );
            startSyncInterval(user.id);
          }
        } else {
          await stopBackgroundTracking().catch(() => {});
        }
      };

      runShiftlessTracking();

      unsubscribeNetInfo = NetInfo.addEventListener((state) => {
        setIsOnline(!!state.isConnected);
        if (state.isConnected) {
          syncAll(user.id).catch(console.error);
        }
      });
    }

    return () => {
      stopForegroundWatch();
      stopHeartbeatService();
      stopSyncInterval();
      // We don't disconnectSocket or stopBackgroundTracking here because they should survive re-renders.
      // They are explicitly stopped in handleEndShift.
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (unsubscribeNetInfo) unsubscribeNetInfo();
    };
  }, [shiftStatus, user?.id, user?.allowTrackingWithoutShift]);

  const startForegroundWatch = async () => {
    if (!await canCollectLocation()) return;
    // Check permission directly from API, not from stale state
    if (locationWatchRef.current) return;
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted") return;

    const currentPolicy = getTrackingPolicy(Date.now());
    if ((currentPolicy === "BEFORE_WORK" || currentPolicy === "AFTER_WORK") && !trackingWindowOpen(Date.now(), await readOvertimeStart())) {
      console.log(
        `[GPS] Outside working hours (${currentPolicy}), forcing foreground GPS off for privacy.`,
      );
      return;
    }

    try {
      // Reset Kalman filter at the start of each watch session
      fgKalman.reset();
      lastEmittedRef.current = null;

      // Get an immediate first fix — try last known first (fast), then fresh with timeout
      const tFg = Date.now();
      let initialLoc = await Location.getLastKnownPositionAsync({ maxAge: 15_000 });
      if (!initialLoc || (initialLoc.coords.accuracy ?? 999) > 100) {
        try {
          const freshPromise = Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          const timeoutPromise = new Promise<null>((_, reject) =>
            setTimeout(() => reject(new Error("FG_GPS_TIMEOUT")), 8000)
          );
          const fresh: any = await Promise.race([freshPromise, timeoutPromise]);
          if (fresh) initialLoc = fresh;
        } catch {
          // If fresh fix times out or fails, fallback to initialLoc if exists
        }
      }
      if (__DEV__) console.log(`[PERF][${Date.now()}] startForegroundWatch initial fix took ${Date.now() - tFg}ms`);
      if (initialLoc) {
        const acc = initialLoc.coords.accuracy ?? 50;
        const smoothed = fgKalman.process(
          initialLoc.coords.latitude,
          initialLoc.coords.longitude,
          acc,
        );
        setCurrentLocation({
          latitude: smoothed.latitude,
          longitude: smoothed.longitude,
          accuracy: acc,
          speed: initialLoc.coords.speed,
        });
        const currentUser = userRef.current;
        if (currentUser) {
          await insertLocation(
            uuid.v4() as string,
            currentUser.id,
            smoothed.latitude,
            smoothed.longitude,
            acc,
            initialLoc.coords.speed ?? 0,
            initialLoc.coords.heading ?? 0,
            new Date(initialLoc.timestamp).toISOString(),
          );
        }
        // Emit initial position immediately
        emitLocationUpdate(
          smoothed.latitude,
          smoothed.longitude,
          acc,
          new Date(initialLoc.timestamp).toISOString(),
        );
        lastEmittedRef.current = {
          lat: smoothed.latitude,
          lng: smoothed.longitude,
        };
      }

      // Start continuous watch — Google Maps uses BestForNavigation (FusedLocationProviderClient)
      // which combines GPS satellites + WiFi positioning + cell tower + device IMU
      locationWatchRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High, // sensor fusion
          timeInterval: 2000, // 1 second — same as Maps foreground
        },
        async (loc) => {
          if (!await canCollectLocation(loc.timestamp)) { stopForegroundWatch(); return; }
          const { latitude, longitude, accuracy, speed, heading } = loc.coords;
          const acc = accuracy ?? 50;

          // Skip implausible readings (> 500m accuracy means GPS not locked)
          if (acc > 500) return;
          if (!keepLiveFix({ latitude, longitude, accuracy: acc, time: loc.timestamp })) return; // B239: no leap on the live map

          // Apply Kalman filter — smooths jitter the same way Google Maps does
          if (fgKalman.shouldReset(latitude, longitude)) {
            console.log("[GPS] Large jump detected — resetting Kalman filter");
            fgKalman.reset();
          }
          const smoothed = { latitude, longitude }; // Bypass Kalman

          // Update UI marker
          setCurrentLocation({
            latitude: smoothed.latitude,
            longitude: smoothed.longitude,
            accuracy: acc,
            speed,
          });

          // Persist to SQLite queue (ensures offline data is never lost)
          const currentUser = userRef.current;
          if (currentUser) {
            await insertLocation(
              uuid.v4() as string,
              currentUser.id,
              smoothed.latitude,
              smoothed.longitude,
              acc,
              speed ?? 0,
              heading ?? 0,
              new Date(loc.timestamp).toISOString(),
            );
          }

          // Smart socket emit: only send if moved at least 2m from last emission
          // This prevents flooding the socket when user is standing still
          const last = lastEmittedRef.current;
          let shouldEmit = !last;
          if (last) {
            const dLat = (smoothed.latitude - last.lat) * 111320;
            const dLng =
              (smoothed.longitude - last.lng) *
              111320 *
              Math.cos((smoothed.latitude * Math.PI) / 180);
            const distMoved = Math.sqrt(dLat * dLat + dLng * dLng);
            shouldEmit = true; // Emit all points
          }
          if (shouldEmit) {
            emitLocationUpdate(
              smoothed.latitude,
              smoothed.longitude,
              acc,
              new Date(loc.timestamp).toISOString(),
              speed,
              heading,
            );
            lastEmittedRef.current = {
              lat: smoothed.latitude,
              lng: smoothed.longitude,
            };
          }
        },
      );
    } catch (err) {
      console.error("[GPS] startForegroundWatch error:", err);
    }
  };

  const stopForegroundWatch = () => {
    if (locationWatchRef.current) {
      locationWatchRef.current.remove();
      locationWatchRef.current = null;
    }
  };

  const loadCheckins = async () => {
    try {
      if (!user) return;
      const data = await getTodayCheckins(user.id);
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setTodayCheckins(data);
    } catch (err) {}
  };

  const handleManualSync = async () => {
    if (!user) return;
    hapticFeedback.touch();
    try {
      const netState = await NetInfo.fetch();
      if (!netState.isConnected) {
        setSyncNote({ text: "Ngoại tuyến · Thiết bị đang không có kết nối mạng.", tone: "warn" });
        return;
      }
      // Không ép: syncAll vẫn tôn trọng khoá, backoff và Retry-After của SyncService.
      setSyncNote({ text: "Đã yêu cầu đồng bộ. Nếu vừa lỗi, app chờ hết thời gian thử lại (tối đa 60 s) rồi mới gửi.", tone: "info" });
      await syncAll(user.id);
      await loadCheckins();
      await refreshStatusView();
    } catch (e) {
      console.error(e);
    }
  };

  const requestPermissions = async (): Promise<boolean> => {
    const { status: fgStatus } =
      await Location.requestForegroundPermissionsAsync();
    if (fgStatus !== "granted") {
      setLocationPermission("denied");
      Alert.alert(
        "Cần quyền vị trí",
        "Vui lòng cấp quyền Vị trí cho ứng dụng.",
        [
          { text: "Để sau", style: "cancel" },
          { text: "Mở cài đặt", onPress: () => Linking.openSettings() },
        ]
      );
      return false;
    }
    setLocationPermission("foreground");

    let { status: bgStatus } =
      await Location.getBackgroundPermissionsAsync();
    if (bgStatus !== "granted") {
      const res = await Location.requestBackgroundPermissionsAsync();
      bgStatus = res.status;
    }

    if (bgStatus !== "granted") {
      setLocationPermission("foreground");
      Alert.alert(
        "Cần quyền 'Luôn cho phép'",
        "Để gửi vị trí khi thoát app, hãy chọn Luôn cho phép trong Cài đặt ứng dụng.",
        [
          { text: "Để sau", style: "cancel" },
          { text: "Mở cài đặt", onPress: () => Linking.openSettings() },
        ]
      );
      return false;
    }

    setLocationPermission("always");

    if (Platform.OS === "android" && Platform.Version >= 33) {
      await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
    }

    return true;
  };

  const handleStartShift = async () => {
    if (!user) return;
    if (!canStartAttendance(Date.now(), user.role || '')) {
      Alert.alert('Khung giờ vào ca', `Chỉ được bắt đầu ca từ ${SHIFT_HOURS.admission.replace('–', ' đến ')}. Trường hợp ngoại lệ cần quản lý đối soát.`);
      return;
    }
    hapticFeedback.action();
    const tStart = Date.now();
    if (UI_HUONG === "h") startAskedRef.current = tStart;
    if (__DEV__) console.log(`[PERF][${tStart}] handleStartShift initiated`);

    setShiftLoadingStep("Kiểm tra quyền...");
    setIsShiftLoading(true);

    try {
      const tPerm = Date.now();
      const collectStartLocation = getTrackingPolicy(Date.now()) === 'ALLOWED' && !!user?.id && !await gpsLocallyPaused(user.id);
      const hasPerm = collectStartLocation ? await requestPermissions() : true;
      if (__DEV__) console.log(`[PERF][${Date.now()}] requestPermissions took ${Date.now() - tPerm}ms`);
      if (!hasPerm) return;

      setShiftLoadingStep("Đang lấy vị trí GPS...");
      const tGps = Date.now();

      let loc = collectStartLocation ? currentLocation : null;
      if (collectStartLocation && !loc) {
        try {
          // Thử lấy vị trí gần nhất trước (thường mất < 50ms)
          const lastLoc = await Location.getLastKnownPositionAsync({});
          const isRecent = lastLoc && (Date.now() - lastLoc.timestamp < 120000); // 2 phút
          if (isRecent && (lastLoc.coords.accuracy ?? 999) < 200) {
            loc = {
              latitude: lastLoc.coords.latitude,
              longitude: lastLoc.coords.longitude,
              accuracy: lastLoc.coords.accuracy || 0,
            };
            if (__DEV__) console.log(`[PERF][${Date.now()}] Used lastKnownPosition in ${Date.now() - tGps}ms, acc=${loc.accuracy}`);
          } else {
            // Lấy fresh location với timeout 9s (không chờ vô hạn)
            const freshLocPromise = Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            const timeoutPromise = new Promise<null>((_, reject) =>
              setTimeout(() => reject(new Error("GPS_TIMEOUT")), 9000)
            );
            const freshLoc: any = await Promise.race([freshLocPromise, timeoutPromise]);
            if (freshLoc) {
              loc = {
                latitude: freshLoc.coords.latitude,
                longitude: freshLoc.coords.longitude,
                accuracy: freshLoc.coords.accuracy || 0,
              };
              if (__DEV__) console.log(`[PERF][${Date.now()}] getCurrentPositionAsync took ${Date.now() - tGps}ms, acc=${loc.accuracy}`);
            }
          }
        } catch (locErr) {
          if (__DEV__) console.warn(`[PERF][${Date.now()}] GPS fresh fix timed out/failed, attempting lastKnown fallback`);
          try {
            const fallbackLoc = await Location.getLastKnownPositionAsync({});
            if (fallbackLoc && (fallbackLoc.coords.accuracy ?? 999) < 500) {
              loc = {
                latitude: fallbackLoc.coords.latitude,
                longitude: fallbackLoc.coords.longitude,
                accuracy: fallbackLoc.coords.accuracy || 0,
              };
            } else {
              loc = null;
            }
          } catch {
            loc = null;
          }
        }
      }

      setShiftLoadingStep("Đang kết nối máy chủ...");
      let eventId = uuid.v4() as string;
      const deviceTime = new Date().toISOString();
      let isSynced = 0;

      const locIsValid = loc && loc.accuracy < 500;
      const tNet = Date.now();
      const [netState, token] = await Promise.all([
        NetInfo.fetch(),
        getAuthToken(),
      ]);
      // B254: the company Wi-Fi counts as a valid start even when the GPS inside the building is weak.
      const wifiNow = await readWifi(netState);

      if ((locIsValid || wifiNow.bssid) && netState.isConnected && API_URL && token) {
        try {
          const locLat = loc?.latitude ?? 0;
          const locLng = loc?.longitude ?? 0;
          const locAcc = loc?.accuracy ?? 9999;
          const res = await axios.post(
            `${API_URL}/api/v1/attendance/start`,
            {
              eventId,
              userId: user.id,
              deviceTime,
              latitude: locLat,
              longitude: locLng,
              accuracy: locAcc,
              ...wifiBody(wifiNow),
            },
            { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 },
          );
          if (res.data?.data?.startEventId) {
            eventId = res.data.data.startEventId;
            isSynced = 1;
            await saveShiftPlan(res.data.data.shiftPlan ?? null); // B116: this shift follows the server's copy of the assigned shift
          }
          const site = res.data?.data?.site;
          if (site?.status === 'OUTSIDE') Alert.alert('Ngoài công trình', outsideSiteMessage(site));
          if (__DEV__) console.log(`[PERF][${Date.now()}] attendance/start API took ${Date.now() - tNet}ms`);
        } catch (apiErr) {
          console.log(
            "[Tracking] Start shift API failed, falling back to offline queue",
            apiErr,
          );
          const status = (apiErr as any)?.response?.status;
          if (status && [400, 403, 409, 422].includes(status)) {
            const body = (apiErr as any).response?.data;
            if (body?.code === 'ATTENDANCE_START_WINDOW') await saveShiftPlan(body.plan ?? null); // the server's current shift for this person
            Alert.alert('Chưa được vào ca', body?.error || 'Cần quản lý kiểm tra yêu cầu vào ca.');
            return;
          }
          isSynced = 0;
        }
      }

      const wifiNote = locIsValid ? null : wifiHint(wifiNow); // no GPS fix and Android hides the Wi-Fi: one line, the start goes on
      if (wifiNote) Alert.alert('Wi-Fi công ty', wifiNote);

      setShiftLoadingStep("Lưu dữ liệu ca làm...");
      const tDb = Date.now();
      const savedLat = loc?.latitude ?? 0;
      const savedLng = loc?.longitude ?? 0;
      const savedAcc = loc?.accuracy ?? 9999;

      await insertAttendanceEvent(
        eventId,
        user.id,
        "START",
        savedLat,
        savedLng,
        savedAcc,
        deviceTime,
        isSynced,
      );

      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      const startMsStr = Date.now().toString();

      await Promise.all([
        AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, "ACTIVE"),
        AsyncStorage.setItem(ATTENDANCE_START_TIME_KEY, startMsStr),
        (loc && loc.accuracy < 500)
          ? insertLocation(
              uuid.v4() as string,
              user.id,
              loc.latitude,
              loc.longitude,
              loc.accuracy,
              0,
              0,
              new Date().toISOString(),
            )
          : Promise.resolve(),
      ]);

      // Publish only after the GPS admission data is durable.
      setShiftStatus("ACTIVE");
      setElapsedTime("00:00:00");
      hapticFeedback.success();
      if (__DEV__) console.log(`[PERF][${Date.now()}] Local storage & DB save took ${Date.now() - tDb}ms. Total handleStartShift took ${Date.now() - tStart}ms`);

      syncAll(user.id).catch(() => {});
    } catch (error: any) {
      Alert.alert("Lỗi", "Không thể bắt đầu ca làm việc.");
    } finally {
      setIsShiftLoading(false);
      setShiftLoadingStep("");
    }
  };

  // Đề xuất B240: sliding "Trượt để kết thúc ca" is the confirmation itself (confirmed === true); a tap still asks first.
  const handleEndShift = async (confirmed?: unknown) => {
    if (!user) return;
    hapticFeedback.action();
    const finish = async () => {
          hapticFeedback.action();
          setShiftLoadingStep("Đang kết thúc ca...");
          setIsShiftLoading(true);
          try {
            const netState = await NetInfo.fetch();
            let eventId = uuid.v4() as string;
            const deviceTime = new Date().toISOString();
            let isSynced = 0;

            const collectEndLocation = await canCollectLocation();
            let loc = collectEndLocation ? currentLocation : null;
            if (collectEndLocation && !loc) {
              try {
                const lastLoc = await Location.getLastKnownPositionAsync({});
                if (lastLoc && (lastLoc.coords.accuracy ?? 999) < 200) {
                  loc = {
                    latitude: lastLoc.coords.latitude,
                    longitude: lastLoc.coords.longitude,
                    accuracy: lastLoc.coords.accuracy || 0,
                  };
                } else {
                  const freshLocPromise = Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.Balanced,
                  });
                  const timeoutPromise = new Promise<null>((_, reject) =>
                    setTimeout(() => reject(new Error("GPS_TIMEOUT")), 8000)
                  );
                  const freshLoc: any = await Promise.race([freshLocPromise, timeoutPromise]);
                  if (freshLoc) {
                    loc = {
                      latitude: freshLoc.coords.latitude,
                      longitude: freshLoc.coords.longitude,
                      accuracy: freshLoc.coords.accuracy || 0,
                    };
                  }
                }
              } catch (locErr) {
                // Fallback to lastKnown if available
                const fallback = await Location.getLastKnownPositionAsync({}).catch(() => null);
                if (fallback && (fallback.coords.accuracy ?? 999) < 500) {
                  loc = {
                    latitude: fallback.coords.latitude,
                    longitude: fallback.coords.longitude,
                    accuracy: fallback.coords.accuracy || 0,
                  };
                } else {
                  console.warn("[Tracking] GPS unavailable at shift end");
                  loc = null;
                }
              }
            }

            const locIsValid = loc && loc.accuracy < 500;
            if (locIsValid && netState.isConnected && API_URL) {
              try {
                const token = await getAuthToken();
                const locLat = loc?.latitude ?? 0;
                const locLng = loc?.longitude ?? 0;
                const locAcc = loc?.accuracy ?? 9999;
                const res = await axios.post(
                  `${API_URL}/api/v1/attendance/end`,
                  {
                    eventId,
                    userId: user.id,
                    deviceTime,
                    latitude: locLat,
                    longitude: locLng,
                    accuracy: locAcc,
                  },
                  {
                    headers: { Authorization: `Bearer ${token}` },
                    timeout: 15000,
                  },
                );
                if (res.data?.data?.endEventId) {
                  eventId = res.data.data.endEventId;
                  isSynced = 1;
                }
              } catch (apiErr) {
                console.log(
                  "[Tracking] End shift API failed, falling back to offline queue",
                  apiErr,
                );
                isSynced = 0;
              }
            }
            const endLat = loc?.latitude ?? 0;
            const endLng = loc?.longitude ?? 0;
            const endAcc = loc?.accuracy ?? 9999;
            await insertAttendanceEvent(
              eventId,
              user.id,
              "END",
              endLat,
              endLng,
              endAcc,
              deviceTime,
              isSynced,
            );
            LayoutAnimation.configureNext(
              LayoutAnimation.Presets.easeInEaseOut,
            );
            setShiftStatus("ENDED");
            await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, "ENDED");
            await AsyncStorage.removeItem(ATTENDANCE_START_TIME_KEY);
            await AsyncStorage.removeItem(ATTENDANCE_BREAKS_KEY);
            await AsyncStorage.removeItem(ATTENDANCE_OVERTIME_START_KEY);
            setBreaks([]);
            setOvertimeStart(null);

            if (loc && loc.accuracy < 500) {
              await insertLocation(
                uuid.v4() as string,
                user.id,
                loc.latitude,
                loc.longitude,
                loc.accuracy,
                0,
                0,
                new Date().toISOString(),
              );
            }
            if (getIsSyncing()) {
              await new Promise<void>((resolve) => {
                const deadline = setTimeout(resolve, 4000);
                const poll = setInterval(() => {
                  if (!getIsSyncing()) {
                    clearInterval(poll);
                    clearTimeout(deadline);
                    resolve();
                  }
                }, 200);
              });
            }
            await syncAll(user.id).catch(() => {});

            stopHeartbeatService();
            stopSyncInterval();
            // Disconnect socket and stop background GPS
            disconnectSocket();
            await stopBackgroundTracking();
            hapticFeedback.success();
          } catch (error: any) {
            Alert.alert("Lỗi", "Không thể kết thúc ca làm việc.");
          } finally {
            setIsShiftLoading(false);
            setShiftLoadingStep("");
          }
    };
    if (confirmed === true) return finish();
    Alert.alert("Xác nhận", "Kết thúc ca làm việc hôm nay?", [
      { text: "Hủy", style: "cancel" },
      { text: "Kết thúc", style: "destructive", onPress: finish },
    ]);
  };

  const handleStartBreak = async () => {
    if (!user) return;
    hapticFeedback.action();
    const net = await NetInfo.fetch();
    if (!net.isConnected) {
      Alert.alert("Ngoại tuyến", "Cần có kết nối mạng để tạm rời ca.");
      return;
    }

    setIsBreakLoading(true);
    try {
      const token = await getAuthToken();
      const res = await axios.post(
        `${API_URL}/api/v1/attendance/break/start`,
        {
          reason: "Tạm rời ca",
        },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }
      );

      if (res.data?.success) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setShiftStatus("ON_BREAK");
        await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, "ON_BREAK");
        const updatedBreaks = res.data.data.shift?.breaks || [...breaks, res.data.data.break];
        setBreaks(updatedBreaks);
        await AsyncStorage.setItem(ATTENDANCE_BREAKS_KEY, JSON.stringify(updatedBreaks));
        hapticFeedback.success();
        Alert.alert("Tạm rời ca", "Hệ thống đã dừng ghi nhận vị trí trong lúc bạn tạm rời ca.");
      }
    } catch (err: any) {
      console.error("Start break error:", err);
      Alert.alert("Lỗi", err.response?.data?.error || "Không thể bắt đầu tạm rời ca.");
    } finally {
      setIsBreakLoading(false);
    }
  };

  const handleEndBreak = async () => {
    if (!user) return;
    hapticFeedback.action();
    if (!trackingWindowOpen(Date.now(), await readOvertimeStart())) {
      Alert.alert('GPS đang tắt để bảo vệ riêng tư', `Có thể tiếp tục từ ${SHIFT_HOURS.afternoonStart}; không bật GPS trong giờ nghỉ hoặc sau ${SHIFT_HOURS.end} (ca tăng ca: sau ${SHIFT_HOURS.overtimeEnd}).`);
      return;
    }
    const net = await NetInfo.fetch();
    if (!net.isConnected) {
      await insertAttendanceEvent(uuid.v4() as string, user.id, 'RESUME', 0, 0, null, new Date().toISOString());
      await confirmAfternoonResume(user.id);
      await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, 'ACTIVE');
      setShiftStatus('ACTIVE');
      Alert.alert('Đã ghi nhận trên máy', 'Xác nhận làm việc được lưu chờ đồng bộ. Web chỉ nhận dữ liệu khi có mạng trở lại.');
      return;
    }

    setIsBreakLoading(true);
    try {
      const token = await getAuthToken();
      const res = await axios.post(
        `${API_URL}/api/v1/attendance/break/end`,
        { deviceTime: new Date().toISOString() },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }
      );

      if (res.data?.success) {
        const nextStatus = (res.data.data.status || "ACTIVE") as ShiftStatus;
        await confirmAfternoonResume(user.id);
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, nextStatus);
        const updatedBreaks = res.data.data.shift?.breaks || [];
        setBreaks(updatedBreaks);
        await AsyncStorage.setItem(ATTENDANCE_BREAKS_KEY, JSON.stringify(updatedBreaks));
        setShiftStatus(nextStatus);
        hapticFeedback.success();
      }
    } catch (err: any) {
      console.error("End break error:", err);
      Alert.alert("Lỗi", err.response?.data?.error || "Không thể kết thúc tạm rời ca.");
    } finally {
      setIsBreakLoading(false);
    }
  };

  // Tăng ca (§5.3): POST /attendance/overtime/start (có sẵn), 17:00–17:29 khi ca ACTIVE; GPS/heartbeat chạy tiếp tới 22:00.
  const handleStartOvertime = () => {
    if (!user || isOvertimeLoading) return;
    hapticFeedback.action();
    Alert.alert("Bắt đầu tăng ca?", `GPS tiếp tục ghi tới ${SHIFT_HOURS.overtimeEnd}; ca tự kết thúc lúc ${SHIFT_HOURS.overtimeEnd}. Có thể kết thúc ca sớm hơn bất cứ lúc nào.`, [
      { text: "Hủy", style: "cancel" },
      {
        text: "Bắt đầu tăng ca",
        onPress: async () => {
          const net = await NetInfo.fetch();
          if (!net.isConnected) {
            Alert.alert("Ngoại tuyến", "Cần có kết nối mạng để bắt đầu tăng ca.");
            return;
          }
          setIsOvertimeLoading(true);
          try {
            const token = await getAuthToken();
            const res = await axios.post(`${API_URL}/api/v1/attendance/overtime/start`, {}, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 });
            if (res.data?.success) {
              const shift = res.data.data || {};
              const otStart = typeof shift.overtimeStart === "string" ? shift.overtimeStart : new Date().toISOString();
              const nextStatus = (shift.status || "OVERTIME") as ShiftStatus;
              await AsyncStorage.setItem(ATTENDANCE_OVERTIME_START_KEY, otStart);
              await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, nextStatus);
              setOvertimeStart(otStart);
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setShiftStatus(nextStatus);
              hapticFeedback.success();
            }
          } catch (err: any) {
            hapticFeedback.error();
            Alert.alert("Chưa bắt đầu được tăng ca", err.response?.data?.error || "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
          } finally {
            setIsOvertimeLoading(false);
          }
        },
      },
    ]);
  };

  // "Bắt đầu ca" ở Hôm nay: cùng luồng handleStartShift (quyền → GPS → API → lưu) chạy tại đây.
  useEffect(() => {
    const requested = Number(route?.params?.startShift);
    if (!requested || !user || startRequestRef.current === requested) return;
    startRequestRef.current = requested;
    navigation.setParams?.({ startShift: undefined });
    if (Date.now() - requested < 60000 && (shiftStatus === "NO_SHIFT" || shiftStatus === "ENDED") && !isShiftLoading) void handleStartShift();
  }, [route?.params?.startShift, user?.id]);

  // Đề xuất B240f vòng 2: a start, check-in or end asked from the slimmed Hôm nay goes back there once it is done (Ca làm stays
  // one tap away, on the shift hours). Each request goes back once; one older than two minutes is forgotten.
  const homeBackRef = useRef(new Set<number>());
  const backHome = (asked: number | null) => {
    if (!gonOn() || !asked || homeBackRef.current.has(asked) || Date.now() - asked > 120000) return;
    homeBackRef.current.add(asked);
    navigation.navigate("HomeTab");
  };
  useEffect(() => {
    if (isShiftLoading) return;
    if (shiftStatus === "ACTIVE") backHome(startRequestRef.current);
    if (shiftStatus === "ENDED") backHome(endRequestRef.current);
  }, [shiftStatus, isShiftLoading]);

  // Đề xuất B240f: "Giữ để kết thúc ca" ở Hôm nay — giữ nút là xác nhận, cùng handleEndShift(true) như trượt ở đây.
  useEffect(() => {
    const requested = Number(route?.params?.endShift);
    if (!requested || !user || endRequestRef.current === requested) return;
    endRequestRef.current = requested;
    navigation.setParams?.({ endShift: undefined });
    if (Date.now() - requested < 60000 && shiftStatus === "ACTIVE" && !isShiftLoading) void handleEndShift(true);
  }, [route?.params?.endShift, user?.id]);

  useEffect(() => {
    if (shiftStatus !== "ACTIVE") return;

    const checkOvertimeReminder = () => {
      const now = new Date();
      const ms = now.getTime() + 7 * 3600 * 1000;
      const vnDate = new Date(ms);
      const h = vnDate.getUTCHours();
      const m = vnDate.getUTCMinutes();

      // Kiểm tra tại 17:15 và 17:25
      if (h === 17 && (m === 15 || m === 25)) {
        const reminderKey = `ot_reminder_${vnDate.toISOString().slice(0, 10)}_${m}`;
        AsyncStorage.getItem(reminderKey).then((done) => {
          if (!done) {
            AsyncStorage.setItem(reminderKey, "1");
            hapticFeedback.action();
            Alert.alert(
              "Nhắc nhở kết thúc ca",
              `Ca làm sẽ tự kết thúc lúc ${SHIFT_HOURS.end} và GPS sẽ dừng để bảo vệ quyền riêng tư. Cần làm thêm: bấm "Bắt đầu tăng ca" trước ${SHIFT_HOURS.end}.`,
              [{ text: "Đã hiểu" }]
            );
          }
        });
      }
    };

    const interval = setInterval(checkOvertimeReminder, 20000);
    return () => clearInterval(interval);
  }, [shiftStatus]);

  const handleCapturePhoto = async (
    type: "REGULAR" | "OVERTIME" = "REGULAR",
  ) => {
    hapticFeedback.action();
    setCheckinType(type);

    if (type === "OVERTIME") {
      await confirmAndUploadCheckin(true, "OVERTIME");
      return;
    }

    if (!cameraPermission?.granted) {
      const permission = await requestCameraPermission();
      if (!permission.granted) {
        Alert.alert(
          "Lỗi camera",
          "Cần cấp quyền Camera để chụp ảnh hiện trường.",
        );
        return;
      }
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCameraReady(false);
    setIsCheckingIn(true);
  };

  const takePicture = async () => {
    if (!cameraRef.current) {
      Alert.alert("Lỗi camera", "Camera chưa sẵn sàng, vui lòng thử lại.");
      return;
    }
    hapticFeedback.action();
    setIsUploading(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.5 });
      if (photo && photo.uri) {
        const tShrink = Date.now();
        shrunkPhotoRef.current = { from: photo.uri, task: shrinkCheckinPhoto(photo).then(uri => { void appendDiagnosticLog(`[CHECKIN_TIME] shrink=${Date.now() - tShrink}ms`); return uri; }) };
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setCapturedImageUri(photo.uri);
        setIsCheckingIn(false);
        setUploadError(null);
      }
    } catch (e) {
      Alert.alert("Lỗi camera", "Không thể chụp ảnh.");
    } finally {
      setIsUploading(false);
    }
  };

  const cancelCamera = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsCheckingIn(false);
    setCameraReady(false);
  };

  const cancelCheckin = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCapturedImageUri(null);
    setUploadError(null);
  };

  const retakeCheckin = () => {
    if (isUploading) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCapturedImageUri(null);
    setUploadError(null);
    setIsCheckingIn(true);
  };

  const confirmAndUploadCheckin = async (
    bypassImage = false,
    typeOverride?: "REGULAR" | "OVERTIME",
    allowNoGps = false,
  ) => {
    const tCheckinStart = Date.now();
    if (__DEV__) console.log(`[PERF][${tCheckinStart}] confirmAndUploadCheckin started`);

    const effectiveType = typeOverride ?? checkinType;
    if (!bypassImage && !capturedImageUri) return;
    if (!user) return;
    hapticFeedback.action();
    setIsUploading(true);
    setUploadError(null);

    try {
      let persistentUri = "";
      let photoMs = 0, gpsMs = 0; // B244c: step times for the app log
      if (capturedImageUri) {
        setUploadingStep("Lưu trữ ảnh...");
        const tImg = Date.now();
        // Nếu đã là file persistent trong documentDirectory (từ lần bấm trước), tái sử dụng ngay
        if (capturedImageUri.startsWith(FileSystem.documentDirectory || "")) {
          persistentUri = capturedImageUri;
        } else {
          const filename = uuid.v4() + ".jpg";
          persistentUri = (FileSystem.documentDirectory || "") + filename;
          const shrunk = shrunkPhotoRef.current?.from === capturedImageUri ? shrunkPhotoRef.current.task : null;
          const source = (shrunk && await shrunk) || capturedImageUri;
          try {
            await FileSystem.copyAsync({
              from: source,
              to: persistentUri,
            });
            // Cập nhật capturedImageUri thành persistentUri để các lần bấm thử lại không bị mất file
            setCapturedImageUri(persistentUri);
            if (__DEV__) console.log(`[PERF][${Date.now()}] Image copy took ${Date.now() - tImg}ms`);
          } catch (fileErr) {
            console.warn("[Checkin] File copy failed, using original uri:", fileErr);
            persistentUri = source;
          }
        }
        photoMs = Date.now() - tImg;
      }

      let loc: { latitude: number; longitude: number; accuracy: number } | null = null;
      let locationUnavailable = false;
      if (user?.id && await gpsLocallyPaused(user.id)) throw new Error('GPS đang tạm dừng. Bật lại GPS trong Phòng kỹ thuật trước khi check-in.');

      if (effectiveType === "OVERTIME") {
        loc = null;
        locationUnavailable = true;
      } else {
        setUploadingStep("Đang xác định GPS...");
        const tGps = Date.now();
        try {
          if (currentLocation && currentLocation.accuracy < 100) {
            loc = currentLocation;
            if (__DEV__) console.log(`[PERF][${Date.now()}] Used existing currentLocation for checkin in ${Date.now() - tGps}ms`);
          } else {
            const freshPromise = Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            const timeoutPromise = new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("CHECKIN_GPS_TIMEOUT")), 8000),
            );
            const fresh: any = await Promise.race([freshPromise, timeoutPromise]);
            loc = {
              latitude: fresh.coords.latitude,
              longitude: fresh.coords.longitude,
              accuracy: fresh.coords.accuracy ?? 50,
            };
            if (__DEV__) console.log(`[PERF][${Date.now()}] Fresh checkin GPS fix took ${Date.now() - tGps}ms`);
          }
        } catch {
          // Fallback an toàn: Thử currentLocation hoặc lastKnownPosition
          if (currentLocation && currentLocation.accuracy < 500) {
            loc = currentLocation;
          } else {
            try {
              const last = await Location.getLastKnownPositionAsync({});
              if (last && (last.coords.accuracy ?? 999) < 500) {
                loc = {
                  latitude: last.coords.latitude,
                  longitude: last.coords.longitude,
                  accuracy: last.coords.accuracy ?? 100,
                };
              } else {
                console.warn("[Checkin] Không lấy được GPS hợp lệ");
                loc = null;
              }
            } catch {
              console.warn("[Checkin] Lỗi đọc lastKnownPosition");
              loc = null;
            }
          }
        }
        gpsMs = Date.now() - tGps;

        // Nếu không lấy được GPS và người dùng chưa xác nhận tiếp tục không GPS
        if (!loc && !allowNoGps) {
          Alert.alert(
            "Chưa có vị trí GPS",
            "Thiết bị chưa xác định được tọa độ GPS. Hãy ra chỗ thoáng rồi thử lại, hoặc tiếp tục gửi ảnh không kèm vị trí.",
            [
              {
                text: "Thử lại",
                style: "cancel",
                onPress: () => {
                  setIsUploading(false);
                  setUploadingStep("");
                },
              },
              {
                text: "Vẫn gửi (Không GPS)",
                onPress: () => {
                  confirmAndUploadCheckin(bypassImage, typeOverride, true);
                },
              },
            ]
          );
          setIsUploading(false);
          setUploadingStep("");
          return;
        }

        if (!loc) {
          locationUnavailable = true;
        }
      }

      const eventId = uuid.v4() as string;
      const deviceTime = new Date().toISOString();

      setUploadingStep("Lưu cơ sở dữ liệu...");
      const tSave = Date.now();
      const netState = await NetInfo.fetch();
      // B244c: queue first, as offline mode does, and show "Đã check-in" now; the photo goes up in the background.
      const row = {
        eventId,
        latitude: loc ? loc.latitude : null,
        longitude: loc ? loc.longitude : null,
        accuracy: loc ? loc.accuracy : null,
        deviceTime,
        imageUri: persistentUri,
        type: effectiveType,
        locationUnavailable: locationUnavailable ? 1 : 0,
      };
      await insertCheckin(eventId, user.id, row.latitude, row.longitude, row.accuracy, deviceTime, persistentUri, 0, effectiveType, row.locationUnavailable);
      // Started right after the insert with no await in between, so the sync pass already skips this row.
      const sending = netState.isConnected && API_URL ? sendCheckinNow(user.id, row) : null;

      // --- Update Marker (chỉ cập nhật khi có tọa độ thực sự) ---
      if (effectiveType !== "OVERTIME" && loc && !locationUnavailable) {
        await insertLocation(
          uuid.v4() as string,
          user.id,
          loc.latitude,
          loc.longitude,
          loc.accuracy,
          0,
          0,
          deviceTime,
        );
        emitLocationUpdate(
          loc.latitude,
          loc.longitude,
          loc.accuracy,
          deviceTime,
        );
      }

      await loadCheckins();
      setSuccessSending(!!sending);
      setShowSuccess(true);
      hapticFeedback.success();
      void appendDiagnosticLog(`[CHECKIN_TIME] photo=${photoMs}ms gps=${gpsMs}ms save=${Date.now() - tSave}ms shown=${Date.now() - tCheckinStart}ms`);
      if (__DEV__) console.log(`[PERF][${Date.now()}] Total confirmAndUploadCheckin took ${Date.now() - tCheckinStart}ms`);
      // A refusal (outside the shift, bad photo...) used to block this screen; it now comes back a few seconds later.
      sending?.then(refused => {
        if (refused) Alert.alert("Máy chủ không nhận check-in", `Chi tiết: ${refused}\n\nẢnh vẫn lưu trên máy. Báo quản lý nếu cần check-in lại.`);
      }).catch(() => {}).finally(() => { void loadCheckins(); });
      setTimeout(() => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setShowSuccess(false);
        setCapturedImageUri(null);
        backHome(checkinRequestRef.current);
        syncAll(user.id)
          .then(() => loadCheckins())
          .catch(() => {});
      }, 1500);
    } catch (e: any) {
      hapticFeedback.error();
      const stepName = uploadingStep || "Xử lý dữ liệu";
      const errorMsg = e?.message || (typeof e === 'string' ? e : 'Lỗi không xác định');
      console.error(`[Checkin Error] Tại bước: ${stepName}`, e);
      setUploadError(`Lỗi tại [${stepName}]: ${errorMsg}`);
      Alert.alert(
        "Lỗi tải lên check-in",
        `Không thể hoàn tất check-in.\n\n[Chi tiết kỹ thuật]\nBước: ${stepName}\nLỗi: ${errorMsg}\n\nẢnh vẫn được giữ lại để bạn bấm "TẢI LÊN" thử lại.`,
        [{ text: "Đóng" }]
      );
    } finally {
      setIsUploading(false);
      setUploadingStep("");
    }
  };

  // -----------------------------------------------------
  // UX/UI RENDER - Evondev Style (Dark Mode, Bento Boxes, Glassmorphism)
  // -----------------------------------------------------

  // Thêm useEffect cho timeout cameraReady
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (isCheckingIn && !cameraReady) {
      timer = setTimeout(() => {
        setCameraReady(true);
      }, 3000);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isCheckingIn, cameraReady]);

  // B244: every hook stays above the camera/preview early returns below. A hook under them ran on some renders only and
  // React threw "Rendered fewer hooks than expected" the moment "Check-in ảnh" opened the camera (blank app).
  const checkinBlocked = (shiftStatus === "ACTIVE" && policy !== "ALLOWED") || devPaused;
  // "Check-in ảnh" ở Hôm nay: mở camera một lần cho mỗi yêu cầu (hết hạn sau 60 giây). Khi bị chặn (ngoài giờ GPS,
  // GPS tạm dừng) chỉ mở màn này, nơi checkinWhy giải thích lý do.
  useEffect(() => {
    const requested = Number(route?.params?.openCheckin);
    if (!requested || !user || checkinRequestRef.current === requested) return;
    if (shiftStatus !== "ACTIVE" && shiftStatus !== "OVERTIME") return;
    checkinRequestRef.current = requested;
    navigation.setParams?.({ openCheckin: undefined });
    if (Date.now() - requested < 60000 && !checkinBlocked && !capturedImageUri && !isCheckingIn) void handleCapturePhoto("REGULAR");
  }, [route?.params?.openCheckin, user?.id, shiftStatus, checkinBlocked]);

  // Đề xuất B240f vòng 2 (C2): the check-in photo goes by itself 5 seconds after the shot; "Chụp lại" or "Hủy" stops it
  // (the check-in is saved on the phone first, as before, so a lost network does not lose it)
  useEffect(() => {
    if (!gonOn() || !capturedImageUri || checkinType !== "REGULAR" || showSuccess || uploadError || isUploading) return;
    const t = setTimeout(() => { void confirmAndUploadCheckin(false); }, 5000);
    return () => clearTimeout(t);
  }, [capturedImageUri, showSuccess, uploadError, isUploading]);

  if (isCheckingIn) {
    return (
      <Modal
        visible={isCheckingIn}
        transparent={false}
        animationType="slide"
        onRequestClose={cancelCamera}
      >
        <View style={styles.cameraRoot}>
          <CameraView
            ref={cameraRef}
            style={styles.cameraFull}
            facing="back"
            onCameraReady={() => setCameraReady(true)}
          >
            <SafeAreaView style={styles.cameraOverlay}>
              <View style={styles.cameraHeader}>
                <AnimatedButton onPress={cancelCamera} style={styles.iconBtnOnDark} accessibilityRole="button" accessibilityLabel="Đóng camera">
                  <X size={24} color={CAM.on} />
                </AnimatedButton>
                <Text style={styles.cameraTitle} accessibilityRole="header">Chụp ảnh tại điểm check-in</Text>
                <View style={{ width: 44 }} />
              </View>
              <View style={styles.finder} />
              <View style={[styles.cameraPanel, { marginBottom: bottomInset + 16 }]}>
                <Text style={styles.sub}>Hướng camera vào khu vực cần ghi nhận rồi bấm chụp</Text>
                <View style={styles.row}><ShieldCheck color={c.successText} size={20} /><Text style={[styles.body, { flex: 1 }]}>Ảnh được gửi qua kết nối bảo mật tới quản lý của bạn</Text></View>
                <View style={styles.row}><MapPin color={c.inkMuted} size={20} /><Text style={[styles.body, { flex: 1 }]}>Ảnh và vị trí GPS được gửi về quản lý để xác nhận bạn có mặt</Text></View>
                <Button title="Chụp ảnh" size="lg" pearl={KIEU_D ? Camera : undefined} onPress={takePicture} disabled={isUploading || !cameraReady} loading={isUploading} accessibilityLabel="Chụp ảnh hiện trường" />
              </View>
            </SafeAreaView>
          </CameraView>
        </View>
      </Modal>
    );
  }

  if (capturedImageUri) {
    return (
      <Modal
        visible={!!capturedImageUri}
        transparent={false}
        animationType="fade"
        statusBarTranslucent={true}
        onRequestClose={cancelCheckin}
      >
        {showSuccess ? (
          <SafeAreaView style={styles.successContainer}>
            <View style={[styles.successCircle, { backgroundColor: successSending ? c.successTint : c.warningTint }]}>
              <LogoMotion size={112} state={successSending ? 'checkIn' : 'offline'} />
            </View>
            <Text style={styles.successText} accessibilityRole="alert">Đã check-in</Text>
            <Text style={[styles.sub, { textAlign: "center" }]}>{successSending ? "Ảnh đang gửi lên máy chủ. Xem trạng thái ở Nhật ký hoạt động." : "Máy chưa có mạng. Ảnh sẽ tự gửi khi có mạng."}</Text>
          </SafeAreaView>
        ) : (
          <View style={styles.cameraRoot}>
            <Image
              source={{ uri: capturedImageUri }}
              style={styles.previewImage}
              resizeMode="cover"
              accessibilityLabel="Ảnh vừa chụp"
            />
            <SafeAreaView style={styles.previewHeader}>
              <AnimatedButton onPress={cancelCheckin} disabled={isUploading} style={styles.iconBtnOnDark} accessibilityRole="button" accessibilityLabel="Đóng xem trước">
                <X size={24} color={CAM.on} />
              </AnimatedButton>
              <View style={styles.previewBadge}>
                <Text style={styles.previewBadgeText}>
                  {sentence(checkinType === "OVERTIME" ? "XÁC NHẬN TĂNG CA" : "XÁC NHẬN CHECK-IN")}
                </Text>
              </View>
              <View style={{ width: 44 }} />
            </SafeAreaView>

            <View style={[styles.cameraPanel, styles.previewPanel, { bottom: bottomInset + 16 }]}>
              {uploadError && <Text style={styles.errorText} accessibilityRole="alert">{uploadError}</Text>}
              {gonOn() && checkinType === "REGULAR" && !uploadError && !isUploading ? <Text style={styles.autoSend} accessibilityRole="alert">Tự gửi sau 5 giây.</Text> : <Button
                title={isUploading ? uploadingStep || "Đang tải lên..." : "Tải lên"}
                size="lg"
                pearl={KIEU_D ? UploadCloud : undefined}
                onPress={() => confirmAndUploadCheckin(false)}
                disabled={isUploading}
                icon={isUploading ? <ActivityIndicator color={c.onNavy} size="small" /> : <UploadCloud color={c.onNavy} size={20} />}
                iconPosition="right"
                accessibilityLabel="Tải lên check-in"
              />}
              <View style={styles.row}>
                <Button title="Chụp lại" variant="secondary" style={{ flex: 1 }} onPress={retakeCheckin} disabled={isUploading} icon={<RefreshCw size={16} color={c.ink} />} />
                <Button title="Hủy" variant="danger" style={{ flex: 1 }} onPress={cancelCheckin} disabled={isUploading} icon={<X size={16} color={c.dangerText} />} />
              </View>
              <Text style={styles.note}>{UI_GON ? 'Mất mạng thì máy giữ ảnh và tự gửi sau.' : 'Lưu ảnh → xác định GPS → tải lên; mất mạng thì lưu hàng đợi và tự gửi lại.'}</Text>
            </View>
          </View>
        )}
      </Modal>
    );
  }

  const inShift = shiftStatus === "ACTIVE" || shiftStatus === "ON_BREAK" || shiftStatus === "OVERTIME";
  const overtimeMs = overtimeStartOf(shiftStatus, now, overtimeStart);
  const overtimeNow = policy === "AFTER_WORK" && trackingWindowOpen(Date.now(), overtimeMs);
  const lockedAfterCutoff = shiftStatus === "ACTIVE" && policy === "AFTER_WORK";
  const policyLine = policy === "LUNCH_BREAK" ? `Nghỉ trưa ${SHIFT_HOURS.lunch.replace("–", " - ")}: GPS và chấm công tạm nghỉ`
    : overtimeNow ? `Tăng ca: GPS ghi tới ${SHIFT_HOURS.overtimeEnd}, tự kết thúc lúc ${SHIFT_HOURS.overtimeEnd} · cập nhật mỗi 60 giây`
    : policy === "ALLOWED" ? `Trong giờ GPS (${SHIFT_HOURS.gps}) · cập nhật mỗi 60 giây`
    : `Ngoài giờ GPS (${SHIFT_HOURS.gps})`;
  const banner = shiftStatus === "ON_BREAK" ? (policy === "LUNCH_BREAK" ? `NGHỈ TRƯA ${SHIFT_HOURS.lunch.replace("–", " - ")} (GPS TẠM DỪNG)` : "ĐANG TẠM RỜI CA (GPS TẠM DỪNG)")
    : shiftStatus === "OVERTIME" ? `ĐANG TĂNG CA · GPS THEO DÕI ĐẾN ${SHIFT_HOURS.overtimeEnd}` : null;
  const checkinWhy = devPaused ? "GPS đang tạm dừng. Bật lại GPS trong Phòng kỹ thuật trước khi check-in."
    : shiftStatus === "ACTIVE" && policy !== "ALLOWED" ? "Check-in chỉ mở trong giờ GPS."
    : !isOnline ? "Ngoại tuyến: ảnh và vị trí lưu trên máy, tự gửi khi có mạng." : "";

  const resumeOpen = trackingWindowOpen(Date.now(), overtimeMs);
  const showOvertimeStart = shiftStatus === "ACTIVE" && overtimeRegistrationOpen(Date.now());
  const openHistory = () => { hapticFeedback.touch(); navigation.navigate("CheckinHistory", { from: "shift" }); };
  // Đề xuất B240b (theme/uiKieu.ts): kiểu A sets the header on the shift's colour block; kiểu B lays today's route full screen
  // under a glass sheet that the page scrolls up over.
  const tone = stateBlocks[blockKey(shiftStatus)];
  const endPad = bottomOffsetWithTabBar + 24 + (inShift ? stubHeight : 0);

  return (
    <>
      <SafeAreaView style={styles.container} edges={["left", "right"]}>
        {KIEU_B && <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <RouteSheet full top={insets.top + 72} points={routePoints} checkins={todayCheckins} live={shiftStatus !== "ON_BREAK"} paused={shiftStatus === "ON_BREAK" || !gpsAllowed || devPaused} />
        </View>}
        <View style={KIEU_A ? [styles.block, { backgroundColor: tone.bg, paddingTop: insets.top }] : undefined}>
        <View style={[styles.header, { paddingTop: (KIEU_A ? 0 : insets.top) + sp.s3 }]}>
          <Text style={[styles.headerTitle, KIEU_A && { color: tone.on }]} accessibilityRole="header">Ca làm</Text>
          {/* Chạm 5 lần trong 2 giây để mở bảng chẩn đoán (chỉ developer). */}
          {isDeveloper && <Button title="Chẩn đoán" variant="secondary" size="sm" haptic={false} onPress={handleDiagBadgePress} accessibilityLabel="Chẩn đoán đang bật, chạm 5 lần để mở" />}
          <AnimatedButton onPress={openHistory} style={[styles.iconBtn, KIEU_A && { backgroundColor: tone.chip, borderColor: tone.chip }]} accessibilityRole="button" accessibilityLabel="Lịch sử check-in và ca">
            <History size={22} color={KIEU_A ? tone.on : c.ink} />
          </AnimatedButton>
        </View>
        {KIEU_A && <Text style={[styles.blockWord, { color: tone.on }]}>{BLOCK_WORD[shiftStatus] || "Chưa vào ca"}</Text>}
        </View>
        {!KIEU_B && <ScreenPurpose guide="Tracking" style={{ paddingHorizontal: sp.s4 }} />}
        <ScrollView
          contentContainerStyle={[styles.scrollContent, !KIEU_B && { paddingBottom: endPad }]}
          showsVerticalScrollIndicator={false}
        >
          {KIEU_B && <View style={styles.mapWindow} pointerEvents="none" />}
          <View style={[styles.sheetBody, KIEU_B && [styles.sheet, { paddingBottom: endPad }]]}>
          {KIEU_B && <BlurView pointerEvents="none" intensity={50} tint="default" style={StyleSheet.absoluteFill} />}
          {KIEU_B && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.sheetVeil]} />}
          {KIEU_B && <ScreenPurpose guide="Tracking" style={{ paddingHorizontal: sp.s4 }} />}
          {/* B270 (theme/uiHuong.ts, two directions shown to the owner, none chosen yet): E reads the shift as the sign at the top */}
          {UI_HUONG === "e" && inShift && <ShiftSign status={shiftStatus} elapsed={elapsedTime} />}
          {/* hướng H (chosen 02/01 01:45): the time worked as the shift's block, violet at work, sun on a break */}
          {UI_HUONG === "h" && inShift && <BloomShiftSign status={shiftStatus} elapsed={elapsedTime} hours={`${SHIFT_HOURS.start} – ${SHIFT_HOURS.end}`} cheer={justStarted || startedHere} />}
          <View style={styles.pad}>
            <ShiftStatusChips status={shiftStatus} now={now} overtimeStart={overtimeMs} collecting={gpsAllowed} devPaused={devPaused}
              shiftless={!!user?.allowTrackingWithoutShift} hasLocation={!!currentLocation} online={isOnline} pending={pendingCount} />
          </View>

          {showBatteryHint && (
            <View style={styles.pad}><Card><View style={styles.stack}>
              <View style={styles.row}>
                <Zap size={18} color={c.navy} />
                <Text style={[styles.bodyStrong, { flex: 1 }]}>Mẹo duy trì GPS khi khóa máy</Text>
                <AnimatedButton onPress={handleDismissBatteryHint} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Đóng mẹo duy trì GPS">
                  <X size={18} color={c.inkMuted} />
                </AnimatedButton>
              </View>
              <Text style={styles.sub}>
                Để vị trí không bị ngắt khi app chạy nền hoặc tắt màn hình, hãy chuyển chế độ Pin của ứng dụng sang <Text style={styles.bodyStrong}>Không giới hạn (Không tối ưu)</Text> trong Cài đặt máy.
              </Text>
              <View style={styles.row}>
                <Button title="Mở Cài đặt" size="sm" onPress={handleOpenBatterySettings} />
                <Button title="Đã hiểu" variant="ghost" size="sm" onPress={handleDismissBatteryHint} />
              </View>
            </View></Card></View>
          )}

          {shiftStatus === "NO_SHIFT" || shiftStatus === "ENDED" ? (
            <ShiftStartPanel loading={isShiftLoading} loadingStep={shiftLoadingStep} allowTrackingWithoutShift={!!user?.allowTrackingWithoutShift}
              canStart={canStartAttendance(now, user?.role || "")} isIT={user?.role === "IT"} ended={shiftStatus === "ENDED"} onHistory={openHistory}
              motion={visualMotion} bottomInset={0} onStart={handleStartShift} />
          ) : (
            <View style={styles.activeShiftView}>
              {/* B270 hướng F: the mark of now carries the time worked and every action of the shift */}
              {UI_HUONG === "f" && <View style={{ marginHorizontal: -sp.s4 }}>
                <ShiftNow status={shiftStatus} elapsed={elapsedTime} locked={lockedAfterCutoff} ending={isShiftLoading} endingLabel={shiftLoadingStep} resumeOpen={resumeOpen}
                  resuming={isBreakLoading} breaking={isBreakLoading} online={isOnline} checkinBlocked={checkinBlocked} onCheckin={() => handleCapturePhoto("REGULAR")} onBreak={handleStartBreak}
                  onEnd={() => handleEndShift(true)} onConfirmEnd={() => handleEndShift()} onResume={handleEndBreak} />
              </View>}
              <View>
                <Text style={styles.note}>
                  {new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} · {new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })}
                </Text>
              </View>

              {!KIEU_B && <RouteSheet points={routePoints} checkins={todayCheckins} live={shiftStatus !== "ON_BREAK"} paused={shiftStatus === "ON_BREAK" || !gpsAllowed || devPaused} />}
              <TrackingInstrument elapsed={elapsedTime} status={shiftStatus} location={currentLocation} collecting={gpsAllowed} online={isOnline} motion={visualMotion} onSync={handleManualSync} syncNote={syncNote} />
              <Text style={styles.note} accessibilityRole="text">{policyLine}</Text>

              <Card><View style={styles.stack} accessibilityLabel="Thao tác ca làm">
                {banner && <Text style={[styles.banner, shiftStatus === "OVERTIME" ? styles.bannerInfo : policy === "LUNCH_BREAK" ? styles.bannerMute : styles.bannerWarn]} accessibilityRole="text">{sentence(banner)}</Text>}

                {(shiftStatus === "ACTIVE" || shiftStatus === "OVERTIME") && <>
                  <PlaceHint location={gpsAllowed ? currentLocation : null} />
                  {!MOVED && <Button title="Check-in ảnh" size="lg" pearl={KIEU_D ? Camera : undefined} onPress={() => handleCapturePhoto("REGULAR")} disabled={checkinBlocked} accessibilityLabel="Check In hiện trường" />}
                  {!!checkinWhy && <Text style={styles.note}>{checkinWhy}</Text>}
                </>}

                {shiftStatus === "ON_BREAK" && <>
                  {!resumeOpen ? <Text style={styles.noteBox}>GPS đang tắt để bảo vệ riêng tư · Có thể tiếp tục từ {SHIFT_HOURS.afternoonStart}; không bật GPS trong giờ nghỉ hoặc sau {overtimeMs != null ? SHIFT_HOURS.overtimeEnd : SHIFT_HOURS.end}.</Text>
                    : !isOnline ? <Text style={styles.note}>Ngoại tuyến: bấm sẽ lưu xác nhận trên máy và gửi khi có mạng.</Text> : null}
                </>}

                {showOvertimeStart && <>
                  <Button title="Bắt đầu tăng ca" variant="secondary" onPress={handleStartOvertime} loading={isOvertimeLoading} disabled={!isOnline} accessibilityLabel="Bắt đầu tăng ca" />
                  <Text style={styles.note}>Đăng ký {SHIFT_HOURS.overtime} khi đang trong ca (không đang tạm rời). GPS tiếp tục ghi tới {SHIFT_HOURS.overtimeEnd}.{!isOnline ? " Cần có kết nối mạng." : ""}</Text>
                </>}

                {lockedAfterCutoff ? <>
                  <Button title={`Ca đã kết thúc lúc ${SHIFT_HOURS.end}`} variant="secondary" disabled onPress={() => {}} />
                  <Text style={styles.note}>Máy chủ tự đóng ca lúc {SHIFT_HOURS.end}; trên máy ca chuyển sang "Đã kết thúc" trong vòng 10 giây.</Text>
                </> : MOVED ? null : <View style={styles.row}>
                  {(shiftStatus === "ACTIVE" || shiftStatus === "OVERTIME") && <Button title="Tạm rời ca" variant="secondary" style={{ flex: 1 }} onPress={handleStartBreak} loading={isBreakLoading} disabled={!isOnline} accessibilityLabel="Tạm rời ca" />}
                  {/* Đề xuất B240: in shift, Kết thúc ca is the slide on the action stub (ShiftAction); on a break the stub resumes, so it stays here */}
                  {shiftStatus === "ON_BREAK" && <Button title={isShiftLoading ? shiftLoadingStep || "Đang kết thúc ca..." : "Kết thúc ca"} variant="danger" style={{ flex: 1 }} onPress={() => handleEndShift()} disabled={isShiftLoading} accessibilityLabel="Kết thúc ca" />}
                </View>}
                {!isOnline && (shiftStatus === "ACTIVE" || shiftStatus === "OVERTIME") && !lockedAfterCutoff && <Text style={styles.note}>Cần có kết nối mạng để tạm rời ca.</Text>}
              </View></Card>

              <View style={styles.stack}>
                <View style={styles.row}>
                  <Text style={[styles.h2, { flex: 1 }]} accessibilityRole="header">Nhật ký hoạt động</Text>
                  <Button title="Lịch sử" variant="ghost" size="sm" onPress={openHistory} icon={<ChevronRight size={16} color={c.navy} />} iconPosition="right" accessibilityLabel="Mở lịch sử check-in và ca" />
                </View>
                {todayCheckins.length === 0 ? (
                  <Card><Text style={styles.sub}>Chưa có hoạt động nào trong ca.</Text></Card>
                ) : (
                  <Card padding="xs">
                    {todayCheckins.map((item: any) => {
                      const timeStr = new Date(item.deviceTime).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
                      // -1 is only set when the server refused the check-in (400/403/413/422), never for a network error.
                      const [label, tone]: [string, ChipTone] = item.synced === 1 ? ["Đã đồng bộ máy chủ", "ok"] : item.synced === -1 ? ["Máy chủ không nhận", "danger"]
                        : isCheckinSending(item.eventId) ? ["Đang tải lên...", "info"] : ["Chưa gửi, sẽ tự gửi lại", "warn"];
                      const position = item.locationUnavailable === 1 || item.latitude == null || (item.latitude === 0 && item.longitude === 0)
                        ? (item.type === "OVERTIME" ? "Tăng ca (Không vị trí)" : "Vị trí không xác định")
                        : `${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}`;
                      return (
                        <View key={item.id} style={styles.logRow} accessible accessibilityLabel={`${item.type === "OVERTIME" ? "Check-in tăng ca" : "Check-in"} ${timeStr}, ${position}, ${label}`}>
                          {item.imageUri ? <Image source={{ uri: item.imageUri }} style={styles.logThumb} /> : <View style={[styles.logThumb, styles.logThumbEmpty]}><Text style={styles.note}>{sentence("ẢNH")}</Text></View>}
                          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                            <View style={styles.row}><Text style={[styles.bodyStrong, { flex: 1 }]}>{sentence(item.type === "OVERTIME" ? "CHECK-IN TĂNG CA" : "CHECK-IN")}</Text><Text style={styles.amount}>{timeStr}</Text></View>
                            <Text style={styles.amount}>{position}</Text>
                            <Chip label={label} tone={tone} />
                          </View>
                        </View>
                      );
                    })}
                  </Card>
                )}
                <Text style={styles.note}>Check-in hôm nay trên máy này, mới nhất trước. Ảnh đã đồng bộ được xoá khỏi máy sau 24 giờ.</Text>
              </View>
            </View>
          )}
          </View>
        </ScrollView>
        {inShift && UI_HUONG === "e" && <ShiftKeys status={shiftStatus} locked={lockedAfterCutoff} ending={isShiftLoading} endingLabel={shiftLoadingStep} resumeOpen={resumeOpen} resuming={isBreakLoading}
          breaking={isBreakLoading} online={isOnline} checkinBlocked={checkinBlocked} insetBottom={insets.bottom} onCheckin={() => handleCapturePhoto("REGULAR")} onBreak={handleStartBreak}
          onEnd={() => handleEndShift(true)} onConfirmEnd={() => handleEndShift()} onResume={handleEndBreak} onHeight={setStubHeight} />}
        {inShift && UI_HUONG === "h" && <BloomShiftKeys status={shiftStatus} locked={lockedAfterCutoff} ending={isShiftLoading} endingLabel={shiftLoadingStep} resumeOpen={resumeOpen} resuming={isBreakLoading}
          breaking={isBreakLoading} online={isOnline} checkinBlocked={checkinBlocked} insetBottom={insets.bottom} onCheckin={() => handleCapturePhoto("REGULAR")} onBreak={handleStartBreak}
          onEnd={() => handleEndShift(true)} onConfirmEnd={() => handleEndShift()} onResume={handleEndBreak} onHeight={setStubHeight} />}
        {inShift && UI_HUONG === "d" && <ShiftAction status={shiftStatus} elapsed={elapsedTime} speed={currentLocation?.speed} paused={!gpsAllowed || devPaused}
          locked={lockedAfterCutoff} ending={isShiftLoading} endingLabel={shiftLoadingStep} resumeOpen={resumeOpen} resuming={isBreakLoading}
          insetBottom={insets.bottom} shiftStart={shiftStart} onEnd={() => handleEndShift(true)} onConfirmEnd={() => handleEndShift()} onResume={handleEndBreak} onHeight={setStubHeight} />}
      </SafeAreaView>
      <BatteryOptimizationGuard shiftActive={shiftStatus === "ACTIVE"} />
      {isDeveloper && <DiagnosticModal
        visible={isDiagModalVisible}
        onClose={() => setIsDiagModalVisible(false)}
      />}
    </>
  );
}

const c = theme.colors, t = theme.typography, sp = theme.spacing;
const KIEU_A = UI_KIEU === "a", KIEU_B = UI_KIEU === "b", KIEU_D = UI_KIEU === "d";
// B270 hướng E and F: Check-in, Tạm rời ca and Kết thúc ca leave the page for the direction's own place (keypad / mark of now)
const MOVED = UI_HUONG !== "d";
// The camera and the photo preview are a dark room with light words. Kiểu D takes the dock's pair, which stays dark in its
// dark look too (there `ink` is light and `onNavy` is ink).
const CAM = KIEU_D ? { ground: c.dock, on: c.onDock } : { ground: c.ink, on: c.onNavy };
// D sets no line in capitals: the same words in sentence case (GPS keeps its capitals)
const sentence = (s: string) => KIEU_D ? (s[0] + s.slice(1).toLowerCase()).replace(/gps/g, "GPS") : s;
const BLOCK_WORD: Record<string, string> = { ACTIVE: "Đang trong ca", ON_BREAK: "Đang tạm nghỉ", OVERTIME: "Đang tăng ca", ENDED: "Đã kết thúc ca" };
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  // B240b kiểu A: the header on one colour block with the state in big words; kiểu B: the map window and the glass sheet
  block: { borderBottomLeftRadius: 40, borderBottomRightRadius: 40, paddingBottom: 24, marginBottom: sp.s3 },
  blockWord: { ...t.pageTitleXl, paddingHorizontal: sp.s4 },
  sheetBody: { gap: sp.s4 },
  mapWindow: { height: 250 },
  sheet: { flexGrow: 1, paddingTop: sp.s4, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: "hidden", borderWidth: 1, borderBottomWidth: 0, borderColor: glass.edge },
  sheetVeil: { backgroundColor: glass.sheet },
  // App v2: the large title sits on the page ground like every tab (ui/ScreenHeader); the history button is a white circle.
  header: { flexDirection: "row", alignItems: "center", gap: sp.s2, minHeight: 60, paddingLeft: sp.s4, paddingRight: sp.s4, paddingBottom: sp.s2 },
  headerTitle: { ...t.pageTitle, color: c.ink, flex: 1 },
  scrollContent: { flexGrow: 1, paddingTop: sp.s2, gap: sp.s4 },
  pad: { paddingHorizontal: sp.s4 },
  activeShiftView: { paddingHorizontal: sp.s4, gap: sp.s4 },
  stack: { gap: sp.s3 },
  row: { flexDirection: "row", alignItems: "center", gap: sp.s2 },
  h2: { ...t.sectionTitle, color: c.ink },
  body: { ...t.body, color: c.ink },
  bodyStrong: { ...t.bodyStrong, color: c.ink },
  sub: { ...t.body, color: c.inkMuted },
  note: { ...t.caption, color: c.inkSubtle },
  amount: { ...t.amount, color: c.inkMuted },
  noteBox: { ...t.body, color: c.inkMuted, backgroundColor: c.surfaceSunken, padding: sp.s3, borderRadius: theme.radius.control },
  // D: a round mist button, no edge
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: KIEU_D ? 22 : theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: c.surface },
  banner: { ...t.overline, padding: sp.s3, borderRadius: theme.radius.control, textAlign: "center" },
  bannerWarn: { color: c.warningText, backgroundColor: c.warningTint },
  bannerInfo: { color: c.navy, backgroundColor: c.navyTint },
  bannerMute: { color: c.inkMuted, backgroundColor: c.surfaceSunken },
  logRow: { flexDirection: "row", gap: sp.s3, padding: sp.s3 },
  logThumb: { width: 56, height: 56, borderRadius: theme.radius.control, backgroundColor: c.surfaceSunken },
  logThumbEmpty: { alignItems: "center", justifyContent: "center" },

  cameraRoot: { flex: 1, backgroundColor: CAM.ground },
  cameraFull: { flex: 1 },
  cameraOverlay: { flex: 1, justifyContent: "space-between" },
  cameraHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: sp.s4, paddingVertical: sp.s3, backgroundColor: c.overlay },
  // D: the smaller strong face, so the title stays on one line between the close button and its mirror space
  cameraTitle: { ...(KIEU_D ? t.bodyStrong : t.sectionTitle), color: CAM.on, flex: 1, textAlign: "center" },
  iconBtnOnDark: { width: 44, height: 44, borderRadius: KIEU_D ? 22 : 16, alignItems: "center", justifyContent: "center", backgroundColor: c.overlay },
  finder: { alignSelf: "center", width: 280, height: 200, borderRadius: theme.radius.card, borderWidth: 2, borderColor: CAM.on },
  cameraPanel: { marginHorizontal: sp.s4, padding: sp.s4, gap: sp.s3, borderRadius: theme.radius.sheet, backgroundColor: c.surface },
  previewImage: { flex: 1 },
  previewHeader: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: sp.s4, paddingVertical: sp.s3, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  previewBadge: { paddingHorizontal: sp.s3, paddingVertical: sp.s1, borderRadius: theme.radius.control, backgroundColor: c.overlay },
  previewBadgeText: { ...t.overline, color: CAM.on },
  previewPanel: { position: "absolute", left: 0, right: 0 },
  errorText: { ...t.body, color: c.dangerText, backgroundColor: c.dangerTint, padding: sp.s3, borderRadius: theme.radius.control },
  autoSend: { ...t.bodyStrong, fontSize: 19, lineHeight: 26, color: c.ink, textAlign: "center", paddingVertical: sp.sm },
  successContainer: { flex: 1, backgroundColor: c.canvas, justifyContent: "center", alignItems: "center", gap: sp.s3, padding: sp.s6 },
  successCircle: { width: 112, height: 112, borderRadius: 56, justifyContent: "center", alignItems: "center" },
  successText: { ...t.pageTitle, color: c.ink, textAlign: "center" },
});
