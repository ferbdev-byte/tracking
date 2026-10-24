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
  Easing,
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
  Camera,
  X,
  UploadCloud,
  RefreshCw,
  PowerOff,
  CheckCircle2,
  Wifi,
  WifiOff,
  ShieldCheck,
  MapPin,
  Clock,
  Zap,
  Coffee,
  Play,
  Pause,
} from "lucide-react-native";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import uuid from "react-native-uuid";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import axios from "axios";
import { getAuthToken } from "../services/TokenStorage";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { CameraView, useCameraPermissions } from "expo-camera";

import {
  startHeartbeatService,
  stopHeartbeatService,
} from "../services/HeartbeatService";
import { insertLocation } from "../services/LocationQueue";
import {
  syncAll,
  startSyncInterval,
  stopSyncInterval,
  getIsSyncing,
} from "../services/SyncService";
import { insertCheckin, getTodayCheckins } from "../services/CheckinQueue";
import {
  insertAttendanceEvent,
  initAttendanceDatabase,
} from "../services/AttendanceQueue";
import {
  connectSocket,
  disconnectSocket,
  emitLocationUpdate,
} from "../services/SocketClient";
import {
  startBackgroundTracking,
  stopBackgroundTracking,
} from "../services/BackgroundTasks";
import { LocationKalmanFilter } from "../services/LocationKalmanFilter";
import { getTrackingPolicy, TrackingPolicy } from "../utils/trackingPolicy";
import { theme } from "../theme";
import { isReduceMotionEnabled } from "../theme/motion";
import AnimatedButton from "../components/AnimatedButton";
import BatteryOptimizationGuard from "../components/BatteryOptimizationGuard";
import DiagnosticModal from "../components/DiagnosticModal";
import { CUSTOM_TAB_BAR_HEIGHT } from "../navigation/AppNavigator";
import { hapticFeedback } from "../utils/haptics";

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

export default function TrackingScreen({ navigation }: any) {
  const { insets, bottomInset, bottomOffsetWithTabBar } = useBottomBarLayout();
  const [currentLocation, setCurrentLocation] = useState<{
    latitude: number;
    longitude: number;
    accuracy: number;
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
  const [showBatteryHint, setShowBatteryHint] = useState(false);

  const locationWatchRef = useRef<Location.LocationSubscription | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Ref to avoid stale closure in GPS callback
  const userRef = useRef<any>(null);
  // Kalman filter for foreground — persists across re-renders, reset on shift start
  const fgKalman = useRef(new LocationKalmanFilter(0.0001, 0.005)).current;
  // Last emitted position for smart throttle (avoid spamming socket when standing still)
  const lastEmittedRef = useRef<{ lat: number; lng: number } | null>(null);
  const bootInProgressRef = useRef(false);

  const gpsPulseAnim = useRef(new Animated.Value(0)).current;

  // Check-in UX State
  const [capturedImageUri, setCapturedImageUri] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadingStep, setUploadingStep] = useState<string>("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successSynced, setSuccessSynced] = useState(false);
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

  useEffect(() => {
    if (isReduceMotionEnabled()) {
      gpsPulseAnim.setValue(0.5);
      return;
    }
    const pulseLoop = Animated.loop(
      Animated.timing(gpsPulseAnim, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [gpsPulseAnim]);

  // Keep userRef in sync so GPS callback always has the latest user (avoids stale closure)
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    const interval = setInterval(() => {
      setPolicy(getTrackingPolicy(Date.now()));
    }, 60000);
    return () => clearInterval(interval);
  }, []);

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
      const isOvertime = currentStatus === "OVERTIME";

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
    } else {
      setElapsedTime("00:00:00");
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
            setShiftStatus(serverStatus);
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
    const handleAppStateChange = async (nextAppState: AppStateStatus) => {
      if (nextAppState === "active") {
        try {
          await initAttendanceDatabase();
          const { initCheckinDatabase } =
            await import("../services/CheckinQueue");
          const { initDatabase: initLocationDatabase } =
            await import("../services/LocationQueue");
          await initCheckinDatabase();
          await initLocationDatabase();

          // Kiểm tra và khởi động lại background tracking cho user có cờ allowTrackingWithoutShift
          const currentUser = userRef.current;
          if (currentUser?.allowTrackingWithoutShift && shiftStatus !== "ACTIVE") {
            const policyNow = getTrackingPolicy(Date.now());
            if (policyNow === "ALLOWED") {
              const { status: bgStatus } = await Location.getBackgroundPermissionsAsync();
              if (bgStatus === "granted") {
                connectSocket();
                await startBackgroundTracking().catch(() => {});
              }
            } else {
              await stopBackgroundTracking().catch(() => {});
            }
          }
        } catch (e) {}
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

    checkExistingShift();

    return () => {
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

      await AsyncStorage.setItem(STEP_KEY, "fgWatch");
      await startForegroundWatch();

      await AsyncStorage.setItem(STEP_KEY, "bgTracking");
      await startBackgroundTracking().catch((err) =>
        console.warn("[TrackingScreen] Background tracking start failed:", err),
      );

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

    if (shiftStatus === "ACTIVE" && user) {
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
    // Check permission directly from API, not from stale state
    if (locationWatchRef.current) return;
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted") return;

    const currentPolicy = getTrackingPolicy(Date.now());
    if (currentPolicy === "BEFORE_WORK" || currentPolicy === "AFTER_WORK") {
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
      let initialLoc = await Location.getLastKnownPositionAsync({});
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
            new Date().toISOString(),
          );
        }
        // Emit initial position immediately
        emitLocationUpdate(
          smoothed.latitude,
          smoothed.longitude,
          acc,
          new Date().toISOString(),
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
          const { latitude, longitude, accuracy, speed, heading } = loc.coords;
          const acc = accuracy ?? 50;

          // Skip implausible readings (> 500m accuracy means GPS not locked)
          if (acc > 500) return;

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
              new Date().toISOString(),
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
              new Date().toISOString(),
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
        Alert.alert("Ngoại tuyến", "Thiết bị đang không có kết nối mạng.");
        return;
      }
      await syncAll(user.id);
      await loadCheckins();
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
    hapticFeedback.action();
    const tStart = Date.now();
    if (__DEV__) console.log(`[PERF][${tStart}] handleStartShift initiated`);

    setShiftLoadingStep("Kiểm tra quyền...");
    setIsShiftLoading(true);

    try {
      const tPerm = Date.now();
      const hasPerm = await requestPermissions();
      if (__DEV__) console.log(`[PERF][${Date.now()}] requestPermissions took ${Date.now() - tPerm}ms`);
      if (!hasPerm) return;

      setShiftLoadingStep("Đang lấy vị trí GPS...");
      const tGps = Date.now();

      let loc = currentLocation;
      if (!loc) {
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

      if (locIsValid && netState.isConnected && API_URL && token) {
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
            },
            { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 },
          );
          if (res.data?.data?.startEventId) {
            eventId = res.data.data.startEventId;
            isSynced = 1;
          }
          if (__DEV__) console.log(`[PERF][${Date.now()}] attendance/start API took ${Date.now() - tNet}ms`);
        } catch (apiErr) {
          console.log(
            "[Tracking] Start shift API failed, falling back to offline queue",
            apiErr,
          );
          isSynced = 0;
        }
      }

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
      setShiftStatus("ACTIVE");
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

  const handleEndShift = async () => {
    if (!user) return;
    hapticFeedback.action();
    Alert.alert("Xác nhận", "Kết thúc ca làm việc hôm nay?", [
      { text: "Hủy", style: "cancel" },
      {
        text: "Kết thúc",
        style: "destructive",
        onPress: async () => {
          hapticFeedback.action();
          setShiftLoadingStep("Đang kết thúc ca...");
          setIsShiftLoading(true);
          try {
            const netState = await NetInfo.fetch();
            let eventId = uuid.v4() as string;
            const deviceTime = new Date().toISOString();
            let isSynced = 0;

            let loc = currentLocation;
            if (!loc) {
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
        },
      },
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
    const net = await NetInfo.fetch();
    if (!net.isConnected) {
      Alert.alert("Ngoại tuyến", "Cần có kết nối mạng để tiếp tục làm việc.");
      return;
    }

    setIsBreakLoading(true);
    try {
      const token = await getAuthToken();
      const res = await axios.post(
        `${API_URL}/api/v1/attendance/break/end`,
        {},
        { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }
      );

      if (res.data?.success) {
        const nextStatus = (res.data.data.status || "ACTIVE") as ShiftStatus;
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setShiftStatus(nextStatus);
        await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, nextStatus);
        const updatedBreaks = res.data.data.shift?.breaks || [];
        setBreaks(updatedBreaks);
        await AsyncStorage.setItem(ATTENDANCE_BREAKS_KEY, JSON.stringify(updatedBreaks));
        hapticFeedback.success();
      }
    } catch (err: any) {
      console.error("End break error:", err);
      Alert.alert("Lỗi", err.response?.data?.error || "Không thể kết thúc tạm rời ca.");
    } finally {
      setIsBreakLoading(false);
    }
  };

  const handleStartOvertime = async () => {
    if (!user) return;
    hapticFeedback.action();
    const net = await NetInfo.fetch();
    if (!net.isConnected) {
      Alert.alert("Ngoại tuyến", "Cần có kết nối mạng để đăng ký tăng ca.");
      return;
    }

    setIsOvertimeLoading(true);
    try {
      const token = await getAuthToken();
      const res = await axios.post(
        `${API_URL}/api/v1/attendance/overtime/start`,
        {},
        { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }
      );

      if (res.data?.success) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setShiftStatus("OVERTIME");
        await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, "OVERTIME");
        const otTime = res.data.data.overtimeStart || new Date().toISOString();
        setOvertimeStart(otTime);
        await AsyncStorage.setItem(ATTENDANCE_OVERTIME_START_KEY, otTime);
        hapticFeedback.success();
        Alert.alert("Tăng ca", "Đã đăng ký tiếp tục làm việc tăng ca thành công.");
      }
    } catch (err: any) {
      console.error("Start overtime error:", err);
      Alert.alert("Lỗi", err.response?.data?.error || "Không thể đăng ký tăng ca.");
    } finally {
      setIsOvertimeLoading(false);
    }
  };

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
              "Nhắc nhở kết thúc ca / Tăng ca",
              `Hiện tại là 17:${m.toString().padStart(2, "0")}. Ca làm việc tiêu chuẩn sẽ tự động kết thúc lúc 17:30. Bạn có muốn tiếp tục làm việc (Tăng ca) không?`,
              [
                { text: "Để sau", style: "cancel" },
                {
                  text: "Tiếp tục làm việc (Tăng ca)",
                  onPress: handleStartOvertime,
                },
              ]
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
      if (capturedImageUri) {
        setUploadingStep("Lưu trữ ảnh...");
        const tImg = Date.now();
        // Nếu đã là file persistent trong documentDirectory (từ lần bấm trước), tái sử dụng ngay
        if (capturedImageUri.startsWith(FileSystem.documentDirectory || "")) {
          persistentUri = capturedImageUri;
        } else {
          const filename = uuid.v4() + ".jpg";
          persistentUri = (FileSystem.documentDirectory || "") + filename;
          try {
            await FileSystem.copyAsync({
              from: capturedImageUri,
              to: persistentUri,
            });
            // Cập nhật capturedImageUri thành persistentUri để các lần bấm thử lại không bị mất file
            setCapturedImageUri(persistentUri);
            if (__DEV__) console.log(`[PERF][${Date.now()}] Image copy took ${Date.now() - tImg}ms`);
          } catch (fileErr) {
            console.warn("[Checkin] File copy failed, using original uri:", fileErr);
            persistentUri = capturedImageUri;
          }
        }
      }

      let loc: { latitude: number; longitude: number; accuracy: number } | null = null;
      let locationUnavailable = false;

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
      let isSynced = 0;

      const netState = await NetInfo.fetch();

      if (netState.isConnected && API_URL) {
        setUploadingStep("Đang tải dữ liệu...");
        const tUpload = Date.now();
        try {
          const formData = new FormData();
          formData.append("eventId", eventId);
          formData.append("userId", user.id);
          if (loc && !locationUnavailable) {
            formData.append("latitude", String(loc.latitude));
            formData.append("longitude", String(loc.longitude));
            if (loc.accuracy) formData.append("accuracy", String(loc.accuracy));
          }
          formData.append("deviceTime", deviceTime);
          formData.append("type", effectiveType);
          if (persistentUri) {
            formData.append("photo", {
              uri: persistentUri,
              name: "photo.jpg",
              type: "image/jpeg",
            } as any);
          }

          const token = await getAuthToken();
          await axios.post(`${API_URL}/api/v1/checkins`, formData, {
            headers: {
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
              "Content-Type": "multipart/form-data",
            },
            timeout: 60000,
          });
          isSynced = 1;
          if (__DEV__) console.log(`[PERF][${Date.now()}] Checkin upload took ${Date.now() - tUpload}ms`);
        } catch (apiErr: any) {
          const httpStatus = apiErr.response?.status ?? "network";
          console.warn(`[Checkin] POST /checkins failed: status=${httpStatus}`);
          if (apiErr.response) {
            const errMsg = apiErr.response?.data?.error ?? 'Lỗi không xác định từ máy chủ';
            Alert.alert(
              'Lỗi máy chủ',
              `Gửi dữ liệu thất bại (Mã lỗi: ${httpStatus}).\nChi tiết: ${errMsg}\n\nẢnh chụp vẫn được giữ lại để bạn có thể bấm "TẢI LÊN" thử lại.`
            );
            setIsUploading(false);
            setUploadingStep("");
            return;
          }
          // Network error or timeout: fall back to offline queue with isSynced = 0
          console.log("[Checkin] Lỗi mạng, chuyển sang lưu hàng đợi ngoại tuyến");
          isSynced = 0;
        }
      }

      setUploadingStep("Lưu cơ sở dữ liệu...");
      await insertCheckin(
        eventId,
        user.id,
        loc ? loc.latitude : null,
        loc ? loc.longitude : null,
        loc ? loc.accuracy : null,
        deviceTime,
        persistentUri,
        isSynced,
        effectiveType,
        locationUnavailable ? 1 : 0,
      );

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
      setSuccessSynced(isSynced === 1);
      setShowSuccess(true);
      hapticFeedback.success();
      if (__DEV__) console.log(`[PERF][${Date.now()}] Total confirmAndUploadCheckin took ${Date.now() - tCheckinStart}ms`);
      setTimeout(() => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setShowSuccess(false);
        setCapturedImageUri(null);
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

  if (isCheckingIn) {
    return (
      <Modal
        visible={isCheckingIn}
        transparent={false}
        animationType="slide"
        onRequestClose={cancelCamera}
      >
        <View style={styles.container}>
          <CameraView
            ref={cameraRef}
            style={styles.cameraFull}
            facing="back"
            onCameraReady={() => setCameraReady(true)}
          >
            <View style={styles.scannerOverlay}>
              <SafeAreaView style={styles.privateScanHeader}>
                <AnimatedButton onPress={cancelCamera} style={styles.closeBtn}>
                  <X size={24} color="#1C1C1E" />
                </AnimatedButton>
                <Text style={styles.privateScanTitle}>
                  Chụp ảnh tại điểm check-in
                </Text>
                <View style={{ width: 40 }} />
              </SafeAreaView>

              <View style={styles.scannerWrapper}>
                <View style={styles.sceneFinder} />
              </View>

              <Text style={styles.scannerInstructions}>
                Hướng camera vào khu vực cần ghi nhận rồi bấm chụp
              </Text>

              <BlurView
                intensity={80}
                tint="light"
                style={[
                  styles.privateInfoCard,
                  { marginBottom: bottomOffsetWithTabBar + 16 },
                ]}
              >
                <View style={styles.privateInfoRow}>
                  <ShieldCheck color={C.success} size={20} />
                  <Text style={styles.privateInfoText}>
                    Ảnh được gửi qua kết nối bảo mật tới quản lý của bạn
                  </Text>
                </View>
                <View style={styles.privateInfoRow}>
                  <MapPin color={C.subText} size={20} />
                  <Text style={styles.privateInfoText}>
                    Ảnh và vị trí GPS được gửi về quản lý để xác nhận bạn có mặt
                  </Text>
                </View>

                <AnimatedButton
                  onPress={takePicture}
                  disabled={isUploading || !cameraReady}
                  accessibilityRole="button"
                  accessibilityLabel="Chụp ảnh hiện trường"
                  accessibilityState={{ disabled: isUploading || !cameraReady }}
                >
                  <LinearGradient
                    colors={[theme.colors.primary, theme.colors.primaryDark]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.scanActionBtn}
                  >
                    <Text style={styles.scanActionText}>CHỤP ẢNH</Text>
                  </LinearGradient>
                </AnimatedButton>
              </BlurView>
            </View>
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
            <Animated.View style={styles.successCircle}>
              <CheckCircle2
                color={successSynced ? C.success : "#F59E0B"}
                size={72}
              />
            </Animated.View>
            <Text style={styles.successText}>
              {successSynced
                ? "Đã Check-in"
                : "Đã lưu offline, chưa gửi lên server"}
            </Text>
          </SafeAreaView>
        ) : (
          <View style={styles.previewContainer}>
            <Image
              source={{ uri: capturedImageUri }}
              style={styles.previewImage}
              resizeMode="cover"
            />
            <LinearGradient
              colors={["rgba(0,0,0,0.6)", "transparent"]}
              style={styles.topGradient}
            />

            <SafeAreaView style={styles.previewHeader}>
              <AnimatedButton
                onPress={cancelCheckin}
                disabled={isUploading}
                style={styles.iconBtnRound}
              >
                <X size={24} color="#FFFFFF" />
              </AnimatedButton>
              <View style={styles.previewBadge}>
                <Text style={styles.previewBadgeText}>
                  {checkinType === "OVERTIME" ? "XÁC NHẬN TĂNG CA" : "XÁC NHẬN CHECK-IN"}
                </Text>
              </View>
              <View style={{ width: 44 }} />
            </SafeAreaView>

            <View
              style={[
                styles.previewActionBoxWrapper,
                { bottom: bottomOffsetWithTabBar + 16 },
              ]}
            >
              <BlurView intensity={85} tint="light" style={styles.previewActionBox}>
                {uploadError && <Text style={styles.errorText}>{uploadError}</Text>}
                <AnimatedButton
                  onPress={() => confirmAndUploadCheckin(false)}
                  disabled={isUploading}
                >
                  <LinearGradient
                    colors={[theme.colors.primary, theme.colors.primaryDark]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.primaryAction}
                  >
                    {isUploading ? (
                      <View style={{ flexDirection: "row", alignItems: "center" }}>
                        <ActivityIndicator color="#FFFFFF" size="small" style={{ marginRight: 8 }} />
                        <Text style={styles.primaryActionText}>
                          {uploadingStep || "ĐANG TẢI LÊN..."}
                        </Text>
                      </View>
                    ) : (
                      <>
                        <Text style={styles.primaryActionText}>TẢI LÊN</Text>
                        <UploadCloud color="#FFFFFF" size={20} />
                      </>
                    )}
                  </LinearGradient>
                </AnimatedButton>

                {/* Hàng nút phụ: Chụp lại & Hủy */}
                <View style={styles.previewSecondaryActionsRow}>
                  <AnimatedButton
                    onPress={retakeCheckin}
                    disabled={isUploading}
                    style={styles.secondaryActionBtn}
                  >
                    <RefreshCw size={15} color={C.text} style={{ marginRight: 6 }} />
                    <Text style={styles.secondaryActionBtnText}>Chụp lại</Text>
                  </AnimatedButton>

                  <AnimatedButton
                    onPress={cancelCheckin}
                    disabled={isUploading}
                    style={styles.secondaryActionBtn}
                  >
                    <X size={15} color={C.danger} style={{ marginRight: 6 }} />
                    <Text style={[styles.secondaryActionBtnText, { color: C.danger }]}>Hủy</Text>
                  </AnimatedButton>
                </View>
              </BlurView>
            </View>
          </View>
        )}
      </Modal>
    );
  }

  return (
    <>
      <SafeAreaView
        style={[styles.container, { backgroundColor: C.bg }]}
        edges={["top", "left", "right"]}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: bottomOffsetWithTabBar + 180 },
          ]}
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          {/* Diagnostic Mode Indicator for OTA verification (Chạm 5 lần để mở bảng chẩn đoán ẩn) */}
          {isDeveloper && <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleDiagBadgePress}
            style={{
              backgroundColor: '#FEF3C7',
              paddingVertical: 6,
              paddingHorizontal: 12,
              borderRadius: 8,
              marginHorizontal: 16,
              marginTop: 8,
              marginBottom: 6,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: '#F59E0B',
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#B45309', letterSpacing: 0.5 }}>
              ⚡ DIAGNOSTIC ACTIVE
            </Text>
          </TouchableOpacity>}

          {showBatteryHint && (
            <View style={[styles.batteryHintCard, { backgroundColor: C.surface, borderColor: C.border }]}>
              <View style={styles.batteryHintHeader}>
                <View style={[styles.batteryHintIconBox, { backgroundColor: C.accentLight }]}>
                  <Zap size={15} color={C.accent} />
                </View>
                <Text style={[styles.batteryHintTitle, { color: C.text }]}>Mẹo duy trì GPS khi khóa máy</Text>
                <TouchableOpacity onPress={handleDismissBatteryHint} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <X size={15} color={C.subText} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.batteryHintText, { color: C.subText }]}>
                Để vị trí không bị ngắt khi app chạy nền hoặc tắt màn hình, hãy chuyển chế độ Pin của ứng dụng sang <Text style={{ fontWeight: "700", color: C.text }}>Không giới hạn (Không tối ưu)</Text> trong Cài đặt máy.
              </Text>
              <View style={styles.batteryHintActions}>
                <TouchableOpacity style={[styles.batteryHintButton, { backgroundColor: C.accent }]} onPress={handleOpenBatterySettings}>
                  <Text style={styles.batteryHintButtonText}>Mở Cài đặt</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.batteryHintDismissBtn} onPress={handleDismissBatteryHint}>
                  <Text style={[styles.batteryHintDismissText, { color: C.subText }]}>Đã hiểu</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {shiftStatus === "NO_SHIFT" || shiftStatus === "ENDED" ? (
            <View style={[styles.noShiftView, { paddingBottom: bottomOffsetWithTabBar + 24 }]}>
              {/* Friendly Shift Info Dashboard */}
              <View
                style={[
                  styles.privacyDashboard,
                  {
                    backgroundColor: C.surface,
                    shadowColor: C.shadow,
                    borderColor: C.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.privacyHeader,
                    { borderBottomColor: C.border },
                  ]}
                >
                  <View
                    style={[
                      styles.privacyIconBox,
                      { backgroundColor: C.accentLight },
                    ]}
                  >
                    <CheckCircle2 color={C.accent} size={24} />
                  </View>
                  <Text style={[styles.privacyTitle, { color: C.text }]}>
                    Sẵn sàng làm việc
                  </Text>
                </View>

                <View style={styles.privacyInfoRow}>
                  <View
                    style={[styles.privacyInfoIcon, { backgroundColor: C.bg }]}
                  >
                    <Clock size={16} color={C.subText} />
                  </View>
                  <Text style={[styles.privacyInfoText, { color: C.text }]}>
                    Giờ hành chính: 08:00 - 17:30
                  </Text>
                </View>
                <View style={styles.privacyInfoRow}>
                  <View
                    style={[styles.privacyInfoIcon, { backgroundColor: C.bg }]}
                  >
                    <ShieldCheck size={16} color={C.success} />
                  </View>
                  <Text style={[styles.privacyInfoText, { color: C.text }]}>
                    Bảo vệ quyền riêng tư
                  </Text>
                </View>

                <Text style={[styles.privacySubtitle, { color: C.subText }]}>
                  {user?.allowTrackingWithoutShift
                    ? "Hệ thống tự động theo dõi vị trí trong khung giờ làm việc (08:00 - 17:30)."
                    : "Hệ thống định vị hiện đang tắt. Vị trí của bạn chỉ được ghi nhận trong ca làm việc."}
                </Text>
              </View>

              <View style={{ width: "100%", marginTop: 16 }}>
                <AnimatedButton
                  onPress={handleStartShift}
                  disabled={isShiftLoading}
                  accessibilityRole="button"
                  accessibilityLabel="Bắt đầu ca làm"
                  accessibilityState={{ disabled: isShiftLoading, busy: isShiftLoading }}
                >
                  <LinearGradient
                    colors={[theme.colors.primary, theme.colors.primaryDark]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      height: 58,
                      borderRadius: theme.radius.md,
                      flexDirection: "row",
                      justifyContent: "center",
                      alignItems: "center",
                      ...theme.shadows.float,
                    }}
                  >
                    {isShiftLoading ? (
                      <View style={{ flexDirection: "row", alignItems: "center" }}>
                        <ActivityIndicator color="#ffffff" style={{ marginRight: 8 }} />
                        <Text
                          style={{
                            color: "#ffffff",
                            fontSize: 15,
                            fontWeight: "700",
                          }}
                        >
                          {shiftLoadingStep || "Đang xử lý..."}
                        </Text>
                      </View>
                    ) : (
                      <>
                        <PowerOff
                          color="#ffffff"
                          size={20}
                          style={{ marginRight: 8 }}
                        />
                        <Text
                          style={{
                            color: "#ffffff",
                            fontSize: 16,
                            fontWeight: "800",
                            letterSpacing: 0.5,
                          }}
                        >
                          BẮT ĐẦU CA LÀM
                        </Text>
                      </>
                    )}
                  </LinearGradient>
                </AnimatedButton>
              </View>
            </View>
          ) : (
            <View style={styles.activeShiftView}>
              {/* Header: Greeting & Time */}
              <View style={styles.bentoHeaderRow}>
                <View>
                  <Text style={[styles.greetingText, { color: C.subText }]}>
                    Đang trong ca làm,
                  </Text>
                  <Text style={[styles.userNameText, { color: C.text }]}>
                    {user?.fullName?.split(" ")[0] || user?.username || "Bạn"}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[styles.clockTime, { color: C.text }]}>
                    {new Date().toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                  <Text style={[styles.dateText, { color: C.subText }]}>
                    {new Date().toLocaleDateString("vi-VN", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                  </Text>
                </View>
              </View>

              {/* Bento Map / Radar Box (Placeholder cho Map) */}
              <View
                style={[
                  styles.radarBentoBox,
                  { backgroundColor: C.surface, shadowColor: C.shadow },
                ]}
              >
                <View
                  style={[styles.radarHeader, { borderBottomColor: C.border }]}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <View style={{ position: "relative", width: 14, height: 14, justifyContent: "center", alignItems: "center" }}>
                      <Animated.View
                        style={[
                          styles.pulseDotRing,
                          {
                            backgroundColor: currentLocation ? C.success : C.warning,
                            transform: [
                              {
                                scale: gpsPulseAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [1, 2.4],
                                }),
                              },
                            ],
                            opacity: gpsPulseAnim.interpolate({
                              inputRange: [0, 0.7, 1],
                              outputRange: [0.7, 0.2, 0],
                            }),
                          },
                        ]}
                      />
                      <View
                        style={[styles.pulseDot, { backgroundColor: currentLocation ? C.success : C.warning }]}
                      />
                    </View>
                    <Text style={[styles.radarTitle, { color: C.text }]}>
                      {currentLocation ? "Tọa độ GPS hiện tại" : "Đang lấy tín hiệu GPS..."}
                    </Text>
                  </View>
                  <AnimatedButton
                    onPress={handleManualSync}
                    style={[styles.syncBtn, { backgroundColor: C.bg }]}
                  >
                    <RefreshCw size={16} color={C.subText} />
                  </AnimatedButton>
                </View>

                <View style={styles.radarContainer}>
                  <View
                    style={[
                      styles.radarCircle1,
                      { borderColor: C.accentLight },
                    ]}
                  >
                    <View
                      style={[
                        styles.radarCircle2,
                        { borderColor: "rgba(10, 126, 164, 0.15)" },
                      ]}
                    >
                      <Animated.View
                        style={[
                          styles.radarPing,
                          {
                            backgroundColor: "rgba(2, 132, 199, 0.18)",
                            transform: [
                              {
                                scale: gpsPulseAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0.8, 2.3],
                                }),
                              },
                            ],
                            opacity: gpsPulseAnim.interpolate({
                              inputRange: [0, 0.6, 1],
                              outputRange: [0.6, 0.2, 0],
                            }),
                          },
                        ]}
                      />
                      <Animated.View
                        style={[
                          styles.radarPing,
                          {
                            backgroundColor: "rgba(34, 197, 94, 0.14)",
                            transform: [
                              {
                                scale: gpsPulseAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [1.1, 2.8],
                                }),
                              },
                            ],
                            opacity: gpsPulseAnim.interpolate({
                              inputRange: [0, 0.5, 1],
                              outputRange: [0.45, 0.1, 0],
                            }),
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.locationPin,
                          { backgroundColor: "rgba(10, 126, 164, 0.2)" },
                        ]}
                      >
                        <View
                          style={[
                            styles.locationPinInner,
                            { backgroundColor: C.accent },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                </View>

                <View
                  style={[styles.radarFooter, { borderTopColor: C.border }]}
                >
                  <View style={styles.radarStat}>
                    <Text style={[styles.radarStatLabel, { color: C.subText }]}>
                      Khoảng cách
                    </Text>
                    <Text style={[styles.radarStatValue, { color: C.text }]}>
                      -- km
                    </Text>
                  </View>
                  <View style={styles.radarStat}>
                    <Text style={[styles.radarStatLabel, { color: C.subText }]}>
                      Thời gian
                    </Text>
                    <Text style={[styles.radarStatValue, { color: C.text }]}>
                      {elapsedTime}
                    </Text>
                  </View>
                </View>
              </View>

              {/* History Section */}
              <View style={styles.historyBlock}>
                <Text style={[styles.historyHeaderTitle, { color: C.text }]}>
                  Nhật ký hoạt động
                </Text>
                {todayCheckins.length === 0 ? (
                  <View
                    style={[
                      styles.emptyStateBox,
                      { backgroundColor: C.surface, borderColor: C.border },
                    ]}
                  >
                    <Text style={[styles.emptyText, { color: C.subText }]}>
                      Chưa có hoạt động nào trong ca.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.timeline}>
                    {todayCheckins.map((item: any, index: number) => {
                      const timeStr = new Date(
                        item.deviceTime,
                      ).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      });
                      return (
                        <View key={item.id} style={styles.timelineItem}>
                          <View style={styles.timelineGutter}>
                            <View
                              style={[
                                styles.timelineDot,
                                { backgroundColor: C.accent },
                              ]}
                            />
                            {index !== todayCheckins.length - 1 && (
                              <View
                                style={[
                                  styles.timelineLine,
                                  { backgroundColor: C.border },
                                ]}
                              />
                            )}
                          </View>
                          <View
                            style={[
                              styles.timelineContentBox,
                              {
                                backgroundColor: C.surface,
                                shadowColor: C.shadow,
                                borderColor: C.border,
                              },
                            ]}
                          >
                            <View style={styles.timelineHeaderRow}>
                              <Text
                                style={[
                                  styles.timelineActivity,
                                  { color: C.text },
                                ]}
                              >
                                CHECK-IN
                              </Text>
                              <Text
                                style={[
                                  styles.timelineTime,
                                  { color: C.subText },
                                ]}
                              >
                                {timeStr}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.timelineLocation,
                                { color: C.subText },
                              ]}
                            >
                              {item.locationUnavailable === 1 || item.latitude == null || (item.latitude === 0 && item.longitude === 0)
                                ? (item.type === "OVERTIME" ? "Tăng ca (Không vị trí)" : "Vị trí không xác định")
                                : `${Number(item.latitude).toFixed(5)}, ${Number(item.longitude).toFixed(5)}`}
                            </Text>
                            {item.imageUri && (
                              <Image
                                source={{ uri: item.imageUri }}
                                style={styles.timelineImage}
                              />
                            )}
                            <View style={styles.timelineStatusRow}>
                              <View
                                style={[
                                  styles.statusIndicator,
                                  item.synced === 1
                                    ? { backgroundColor: C.success }
                                    : item.synced === -1
                                      ? { backgroundColor: C.danger }
                                      : { backgroundColor: C.warning },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.timelineStatus,
                                  item.synced === 1
                                    ? { color: C.success }
                                    : item.synced === -1
                                      ? { color: C.danger }
                                      : { color: C.warning },
                                ]}
                              >
                                {item.synced === 1
                                  ? "Đã đồng bộ máy chủ"
                                  : item.synced === -1
                                    ? "Lỗi mạng"
                                    : "Đang tải lên..."}
                              </Text>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          )}
        </ScrollView>

        {/* Floating Action Buttons */}
        {(shiftStatus === "ACTIVE" || shiftStatus === "ON_BREAK" || shiftStatus === "OVERTIME") && (
          <View
            style={[
              styles.floatingActions,
              {
                backgroundColor: "rgba(24, 24, 27, 0.92)",
                borderColor: C.border,
                bottom: bottomOffsetWithTabBar + 10,
              },
            ]}
          >
            {/* Trạng thái TẠM RỜI CA */}
            {shiftStatus === "ON_BREAK" && (
              <View style={{ width: "100%", alignItems: "center", marginBottom: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <Coffee size={16} color={C.warning} />
                  <Text style={{ color: C.warning, fontWeight: "700", fontSize: 13 }}>
                    ĐANG TẠM RỜI CA (GPS TẠM DỪNG)
                  </Text>
                </View>
                <AnimatedButton
                  onPress={handleEndBreak}
                  disabled={isBreakLoading}
                  style={{ width: "100%", marginBottom: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Tiếp tục làm việc"
                >
                  <LinearGradient
                    colors={[theme.colors.success, "#22c55e"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.actionBtnPrimary, { ...theme.shadows.float }]}
                  >
                    {isBreakLoading ? (
                      <ActivityIndicator color="#ffffff" size="small" />
                    ) : (
                      <>
                        <Play color="#ffffff" size={18} strokeWidth={2.4} fill="#ffffff" />
                        <Text style={styles.actionBtnPrimaryText}>TIẾP TỤC LÀM VIỆC</Text>
                      </>
                    )}
                  </LinearGradient>
                </AnimatedButton>
              </View>
            )}

            {/* Trạng thái TĂNG CA */}
            {shiftStatus === "OVERTIME" && (
              <View style={{ width: "100%", alignItems: "center", marginBottom: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <Clock size={16} color="#c084fc" />
                  <Text style={{ color: "#c084fc", fontWeight: "700", fontSize: 13 }}>
                    ĐANG TĂNG CA (THEO DÕI ĐẾN 22:00)
                  </Text>
                </View>
                <View style={{ flexDirection: "row", gap: 10, width: "100%", marginBottom: 8 }}>
                  <AnimatedButton
                    onPress={() => handleCapturePhoto("REGULAR")}
                    style={{ flex: 1 }}
                    accessibilityRole="button"
                    accessibilityLabel="Check In hiện trường"
                  >
                    <LinearGradient
                      colors={[theme.colors.primary, theme.colors.primaryDark]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[styles.actionBtnPrimary, { ...theme.shadows.float }]}
                    >
                      <CheckCircle2 color="#ffffff" size={18} strokeWidth={2.4} />
                      <Text style={styles.actionBtnPrimaryText}>Check In</Text>
                    </LinearGradient>
                  </AnimatedButton>
                  <AnimatedButton
                    onPress={handleStartBreak}
                    disabled={isBreakLoading}
                    style={{ flex: 1 }}
                    accessibilityRole="button"
                    accessibilityLabel="Tạm rời ca"
                  >
                    <View
                      style={[
                        styles.actionBtnSecondary,
                        { backgroundColor: "rgba(245, 158, 11, 0.18)", borderColor: "rgba(245, 158, 11, 0.4)", borderWidth: 1 },
                      ]}
                    >
                      <Coffee color={C.warning} size={16} />
                      <Text style={[styles.actionBtnSecondaryText, { color: C.warning }]}>Tạm Rời Ca</Text>
                    </View>
                  </AnimatedButton>
                </View>
              </View>
            )}

            {/* Trạng thái ACTIVE (Ca thường) */}
            {shiftStatus === "ACTIVE" && (
              <>
                {policy === "LUNCH_BREAK" && (
                  <Text style={{ textAlign: "center", color: C.warning, marginBottom: 8, fontWeight: "500" }}>
                    Nghỉ trưa 11:30 - 13:00: GPS và chấm công tạm nghỉ
                  </Text>
                )}
                {(policy === "BEFORE_WORK" || policy === "AFTER_WORK") && (
                  <Text style={{ textAlign: "center", color: C.danger, marginBottom: 8, fontWeight: "500" }}>
                    Ngoài giờ làm việc (08:00 - 17:30)
                  </Text>
                )}

                {/* Banner cửa sổ đăng ký tăng ca 17:00 - 17:29 */}
                {(() => {
                  const now = new Date();
                  const ms = now.getTime() + 7 * 3600 * 1000;
                  const vn = new Date(ms);
                  const inWindow = vn.getUTCHours() === 17 && vn.getUTCMinutes() < 30;
                  if (inWindow) {
                    return (
                      <AnimatedButton
                        onPress={handleStartOvertime}
                        disabled={isOvertimeLoading}
                        style={{ width: "100%", marginBottom: 10 }}
                        accessibilityRole="button"
                        accessibilityLabel="Đăng ký tăng ca"
                      >
                        <LinearGradient
                          colors={["#8b5cf6", "#6d28d9"]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[styles.actionBtnPrimary, { shadowColor: "#8b5cf6", elevation: 5 }]}
                        >
                          {isOvertimeLoading ? (
                            <ActivityIndicator color="#ffffff" size="small" />
                          ) : (
                            <>
                              <Clock color="#ffffff" size={18} strokeWidth={2.4} />
                              <Text style={styles.actionBtnPrimaryText}>TIẾP TỤC LÀM VIỆC (TĂNG CA)</Text>
                            </>
                          )}
                        </LinearGradient>
                      </AnimatedButton>
                    );
                  }
                  return null;
                })()}

                <View style={{ flexDirection: "row", gap: 10, width: "100%", marginBottom: 10 }}>
                  <AnimatedButton
                    onPress={() => handleCapturePhoto("REGULAR")}
                    style={{ flex: 1 }}
                    disabled={policy !== "ALLOWED"}
                    accessibilityRole="button"
                    accessibilityLabel="Check In hiện trường"
                    accessibilityState={{ disabled: policy !== "ALLOWED" }}
                  >
                    <LinearGradient
                      colors={
                        policy === "ALLOWED"
                          ? [theme.colors.primary, theme.colors.primaryDark]
                          : ["#94a3b8", "#64748b"]
                      }
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[styles.actionBtnPrimary, { ...theme.shadows.float }]}
                    >
                      <CheckCircle2 color="#ffffff" size={18} strokeWidth={2.4} />
                      <Text style={styles.actionBtnPrimaryText}>Check In</Text>
                    </LinearGradient>
                  </AnimatedButton>

                  <AnimatedButton
                    onPress={handleStartBreak}
                    disabled={isBreakLoading}
                    style={{ flex: 1 }}
                    accessibilityRole="button"
                    accessibilityLabel="Tạm rời ca"
                  >
                    <View
                      style={[
                        styles.actionBtnSecondary,
                        { backgroundColor: "rgba(245, 158, 11, 0.18)", borderColor: "rgba(245, 158, 11, 0.4)", borderWidth: 1 },
                      ]}
                    >
                      {isBreakLoading ? (
                        <ActivityIndicator color={C.warning} size="small" />
                      ) : (
                        <>
                          <Coffee color={C.warning} size={16} />
                          <Text style={[styles.actionBtnSecondaryText, { color: C.warning }]}>Tạm Rời Ca</Text>
                        </>
                      )}
                    </View>
                  </AnimatedButton>
                </View>
              </>
            )}

            {/* Nút Kết Thúc Ca chung cho mọi trạng thái */}
            <AnimatedButton
              onPress={handleEndShift}
              disabled={isShiftLoading || (shiftStatus === "ACTIVE" && policy === "AFTER_WORK")}
              style={{ width: "100%" }}
            >
              <View
                style={[
                  styles.actionBtnSecondary,
                  {
                    backgroundColor:
                      shiftStatus === "ACTIVE" && policy === "AFTER_WORK" ? "rgba(255, 255, 255, 0.08)" : C.dangerLight,
                    borderWidth: 1,
                    borderColor: shiftStatus === "ACTIVE" && policy === "AFTER_WORK" ? C.border : "rgba(255, 69, 58, 0.3)",
                  },
                ]}
              >
                {isShiftLoading ? (
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <ActivityIndicator color={C.danger} style={{ marginRight: 8 }} />
                    <Text style={[styles.actionBtnSecondaryText, { color: C.danger }]}>
                      {shiftLoadingStep || "Đang kết thúc ca..."}
                    </Text>
                  </View>
                ) : (
                  <Text
                    style={[
                      styles.actionBtnSecondaryText,
                      { color: shiftStatus === "ACTIVE" && policy === "AFTER_WORK" ? "#9e9e9e" : C.danger },
                    ]}
                  >
                    {shiftStatus === "ACTIVE" && policy === "AFTER_WORK" ? "Ca đã kết thúc lúc 17:30" : "Kết Thúc Ca"}
                  </Text>
                )}
              </View>
            </AnimatedButton>
          </View>
        )}
      </SafeAreaView>
      <BatteryOptimizationGuard shiftActive={shiftStatus === "ACTIVE"} />
      {isDeveloper && <DiagnosticModal
        visible={isDiagModalVisible}
        onClose={() => setIsDiagModalVisible(false)}
      />}
    </>
  );
}

const C = {
  bg: "transparent",
  surface: "rgba(24, 24, 27, 0.78)",
  text: theme.colors.textPrimary,
  subText: theme.colors.textSecondary,
  border: "rgba(255, 255, 255, 0.12)",
  borderStrong: "rgba(255, 255, 255, 0.22)",
  accent: theme.colors.primary,
  accentLight: "rgba(10, 126, 164, 0.18)",
  danger: theme.colors.danger,
  dangerLight: "rgba(255, 69, 58, 0.18)",
  success: theme.colors.success,
  warning: theme.colors.warning,
  shadow: "#000000",
};

const styles = StyleSheet.create({
  container: { flex: 1, position: "relative" },
  bgDeco: { position: "absolute" },
  scrollContent: { flexGrow: 1, paddingBottom: 280, paddingTop: 16 },

  noShiftView: {
    flex: 1,
    padding: 20,
    paddingTop: 24,
    paddingBottom: 40,
    justifyContent: "center",
  },

  privacyDashboard: {
    padding: 24,
    borderRadius: 28,
    borderWidth: 1,
    marginBottom: 40,
    elevation: 8,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 20,
  },
  privacyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  privacyIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  privacyTitle: { fontSize: 20, fontWeight: "800", letterSpacing: -0.5 },
  privacyInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  privacyInfoIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  privacyInfoText: { fontSize: 14, fontWeight: "600" },
  privacySubtitle: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 20,
    fontStyle: "italic",
    textAlign: "center",
  },

  swipeTrackWrapper: { paddingHorizontal: 16, width: "100%" },
  swipeTrack: {
    height: 72,
    borderRadius: 36,
    overflow: "hidden",
    position: "relative",
    justifyContent: "center",
    borderWidth: 1,
  },
  swipeFill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 36,
  },
  swipeTextContainer: {
    position: "absolute",
    width: "100%",
    alignItems: "center",
  },
  swipeText: { fontSize: 14, fontWeight: "700", letterSpacing: 1.5 },
  swipeThumb: {
    width: 64,
    height: 64,
    borderRadius: 32,
    position: "absolute",
    left: 4,
    top: 4,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 5,
  },

  activeShiftView: { paddingHorizontal: 20 },
  bentoHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
    marginTop: 8,
  },
  greetingText: { fontSize: 14, fontWeight: "600" },
  userNameText: { fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  clockTime: { fontSize: 16, fontWeight: "700" },
  dateText: { fontSize: 13, marginTop: 2 },

  radarBentoBox: {
    padding: 0,
    borderRadius: 28,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 28,
    elevation: 8,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 20,
  },
  radarHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    borderBottomWidth: 1,
  },
  pulseDot: { width: 8, height: 8, borderRadius: 4 },
  radarTitle: { fontSize: 15, fontWeight: "700" },
  syncBtn: { padding: 8, borderRadius: 16 },

  radarContainer: {
    height: 240,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  radarCircle1: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  radarCircle2: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  radarPing: {
    position: "absolute",
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  locationPin: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  locationPinInner: { width: 12, height: 12, borderRadius: 6 },

  radarFooter: { flexDirection: "row", padding: 20, borderTopWidth: 1 },
  radarStat: { flex: 1, alignItems: "center" },
  radarStatLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  radarStatValue: { fontSize: 18, fontWeight: "800" },

  historyBlock: { marginTop: 8 },
  historyHeaderTitle: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: 20,
  },
  emptyStateBox: {
    padding: 32,
    alignItems: "center",
    borderRadius: 24,
    borderWidth: 1,
  },
  emptyText: { fontSize: 14, fontWeight: "500" },

  timeline: { paddingLeft: 8 },
  timelineItem: { flexDirection: "row", marginBottom: 24 },
  timelineGutter: { width: 24, alignItems: "center", marginRight: 16 },
  timelineDot: { width: 14, height: 14, borderRadius: 7, zIndex: 2 },
  timelineLine: {
    position: "absolute",
    top: 14,
    bottom: -24,
    width: 2,
    zIndex: 1,
  },
  timelineContentBox: {
    flex: 1,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    elevation: 4,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
  },
  timelineHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  timelineActivity: { fontSize: 13, fontWeight: "800", letterSpacing: 0.5 },
  timelineTime: { fontSize: 12, fontWeight: "600" },
  timelineLocation: { fontSize: 13, marginBottom: 12, fontWeight: "500" },
  timelineImage: {
    width: "100%",
    height: 140,
    borderRadius: 12,
    marginBottom: 16,
  },
  timelineStatusRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  statusIndicator: { width: 8, height: 8, borderRadius: 4 },
  timelineStatus: { fontSize: 13, fontWeight: "600" },
  pulseDotRing: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  floatingActions: {
    position: "absolute",
    left: 16,
    right: 16,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderWidth: 1,
    borderRadius: 24,
    alignItems: "center",
    zIndex: 99,
    elevation: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
  },
  actionBtnPrimary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 56,
    borderRadius: 28,
    elevation: 6,
    shadowColor: "#0A7EA4",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
  },
  actionBtnPrimaryText: { color: "#ffffff", fontWeight: "800", fontSize: 15 },
  actionBtnSecondary: {
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
  actionBtnSecondaryText: { fontSize: 15, fontWeight: "800" },

  cameraFull: { flex: 1 },
  scannerOverlay: {
    flex: 1,
    backgroundColor: "transparent",
    justifyContent: "space-between",
  },
  privateScanHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  privateScanTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.5,
  },

  scannerWrapper: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 32,
    position: "relative",
  },
  sceneFinder: {
    width: 280,
    height: 200,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.6)",
    backgroundColor: "transparent",
  },
  scannerCircle: {
    width: 260,
    height: 260,
    borderRadius: 130,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#0A7EA4",
    shadowColor: "#0A7EA4",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 30,
    elevation: 10,
    backgroundColor: "transparent",
  },
  scannerRing1: {
    position: "absolute",
    width: 290,
    height: 290,
    borderRadius: 145,
    borderWidth: 1,
    borderColor: "#0A7EA4",
    opacity: 0.3,
    borderStyle: "dashed",
  },
  scannerRing2: {
    position: "absolute",
    width: 320,
    height: 320,
    borderRadius: 160,
    borderWidth: 1,
    borderColor: "#0A7EA4",
    opacity: 0.1,
  },

  scannerInstructions: {
    textAlign: "center",
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 24,
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    alignSelf: "center",
    overflow: "hidden",
  },

  privateInfoCard: {
    margin: 24,
    padding: 24,
    borderRadius: 28,
    shadowColor: "rgba(0,0,0,0.05)",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 20,
    elevation: 8,
    gap: 16,
    backgroundColor: "rgba(24, 24, 27, 0.92)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
  },
  privateInfoRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  privateInfoText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#F8FAFC",
    flex: 1,
  },
  scanActionBtn: {
    height: 60,
    borderRadius: 30,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    marginTop: 8,
  },
  scanActionText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 1,
  },

  previewContainer: { flex: 1, backgroundColor: "#09090b" },
  previewImage: { flex: 1 },
  topGradient: { position: "absolute", top: 0, left: 0, right: 0, height: 120 },
  previewHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  previewBadge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  previewBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  iconBtnRound: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.5)",
  },
  previewActionBoxWrapper: {
    position: "absolute",
    bottom: 24,
    left: 20,
    right: 20,
  },
  previewActionBox: {
    padding: 20,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "rgba(24, 24, 27, 0.92)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  primaryAction: {
    height: 56,
    borderRadius: 28,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  primaryActionText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  previewSecondaryActionsRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
    width: "100%",
  },
  secondaryActionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  secondaryActionBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#F8FAFC",
  },
  errorText: {
    color: "#FF453A",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 14,
    fontWeight: "600",
  },

  successContainer: {
    flex: 1,
    backgroundColor: "#09090b",
    justifyContent: "center",
    alignItems: "center",
  },
  successCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(52, 199, 89, 0.15)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
  },
  successText: { fontSize: 24, fontWeight: "800", color: "#F8FAFC", textAlign: "center", paddingHorizontal: 20 },
  batteryHintCard: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  batteryHintHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  batteryHintIconBox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  batteryHintTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
  },
  batteryHintText: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 10,
  },
  batteryHintActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  batteryHintButton: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },
  batteryHintButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  batteryHintDismissBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  batteryHintDismissText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
