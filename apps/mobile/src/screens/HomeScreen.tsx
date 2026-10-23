import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Animated,
  Easing,
  Dimensions,
  TouchableOpacity,
  Image,
  Platform,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Navigation,
  Wifi,
  WifiOff,
  CloudOff,
  Play,
  ArrowRight,
  User,
  Clock,
  CheckCircle2,
  ChevronRight,
  Activity,
  CalendarDays,
  Repeat,
  BarChart2,
  FileText,
  Sparkles,
  Banknote,
  FileSpreadsheet,
  Bell,
} from "lucide-react-native";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import NetInfo from "@react-native-community/netinfo";
import { LinearGradient } from "expo-linear-gradient";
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
import Skeleton from "../components/ui/Skeleton";
import AnimatedButton from "../components/AnimatedButton";
import VietnamClock from "../components/VietnamClock";
import { hapticFeedback } from "../utils/haptics";
import { CUSTOM_TAB_BAR_HEIGHT } from "../navigation/AppNavigator";

const { width } = Dimensions.get("window");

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

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;
  const cardScale = useRef(new Animated.Value(0.96)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const btnPulseAnim = useRef(new Animated.Value(1)).current;
  const glowPulseAnim = useRef(new Animated.Value(0.4)).current;
  const successScaleAnim = useRef(new Animated.Value(0)).current;

  // Stagger animations for Quick Actions (FadeInDown)
  const quickActionAnims = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  const runEntranceAnimation = useCallback(() => {
    if (isReduceMotionEnabled()) {
      fadeAnim.setValue(1);
      slideAnim.setValue(0);
      cardScale.setValue(1);
      quickActionAnims.forEach((anim) => anim.setValue(1));
      return;
    }

    fadeAnim.setValue(0);
    slideAnim.setValue(24);
    cardScale.setValue(0.96);
    quickActionAnims.forEach((anim) => anim.setValue(0));

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: theme.motion.durations.smooth,
        useNativeDriver: true,
        easing: theme.motion.easing.decelerate,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: theme.motion.durations.smooth,
        useNativeDriver: true,
        easing: theme.motion.easing.decelerate,
      }),
      Animated.spring(cardScale, {
        toValue: 1,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
      Animated.stagger(
        70,
        quickActionAnims.map((anim) =>
          Animated.timing(anim, {
            toValue: 1,
            duration: theme.motion.durations.normal,
            easing: theme.motion.easing.decelerate,
            useNativeDriver: true,
          })
        )
      ),
    ]).start();
  }, [fadeAnim, slideAnim, cardScale, quickActionAnims]);

  useEffect(() => {
    if (isReduceMotionEnabled()) return;

    // Continuous Ripple Animation for Avatar
    const rippleLoop = Animated.loop(
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 3000,
        useNativeDriver: true,
        easing: theme.motion.easing.linear,
      }),
    );
    rippleLoop.start();

    // Subtle breathing pulse for ready Check-in button
    const btnPulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(btnPulseAnim, {
          toValue: 1.03,
          duration: 1200,
          easing: theme.motion.easing.decelerate,
          useNativeDriver: true,
        }),
        Animated.timing(btnPulseAnim, {
          toValue: 1,
          duration: 1200,
          easing: theme.motion.easing.accelerate,
          useNativeDriver: true,
        }),
      ])
    );
    btnPulseLoop.start();

    // Outer glow halo pulse
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowPulseAnim, {
          toValue: 0.85,
          duration: 1400,
          easing: theme.motion.easing.decelerate,
          useNativeDriver: true,
        }),
        Animated.timing(glowPulseAnim, {
          toValue: 0.35,
          duration: 1400,
          easing: theme.motion.easing.accelerate,
          useNativeDriver: true,
        }),
      ])
    );
    glowLoop.start();

    return () => {
      rippleLoop.stop();
      btnPulseLoop.stop();
      glowLoop.stop();
    };
  }, [pulseAnim, btnPulseAnim, glowPulseAnim]);

  const updateElapsedTime = useCallback(async () => {
    const startTimeStr = await AsyncStorage.getItem(ATTENDANCE_START_TIME_KEY);
    if (startTimeStr) {
      const startMs = parseInt(startTimeStr, 10);
      let nowMs = Date.now();

      const vnStartMs = startMs + 25200000; // UTC+7
      const vnDayStartMs = vnStartMs - (vnStartMs % 86400000);
      const vn1730Ms = vnDayStartMs + (17.5 * 3600000);
      const capMs = vn1730Ms - 25200000;

      if (nowMs > capMs) {
        nowMs = capMs;
      }

      let diffMs = nowMs - startMs;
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
    runEntranceAnimation();
    return () => {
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

      if (savedStatus === "ACTIVE" && isMounted.current) {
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

  const isActive = shiftStatus === "ACTIVE";

  // Palette - Dark Tech Glassmorphism
  const C = {
    bg: "transparent",
    surface: "rgba(24, 24, 27, 0.78)",
    surfaceElevated: "rgba(39, 39, 42, 0.85)",
    text: theme.colors.textPrimary,
    subText: theme.colors.textSecondary,
    border: "rgba(255, 255, 255, 0.12)",
    borderStrong: "rgba(255, 255, 255, 0.22)",
    accent: theme.colors.primary,
    accentGlow: "rgba(10, 126, 164, 0.25)",
    success: theme.colors.success,
    successGlow: "rgba(52, 199, 89, 0.25)",
    warning: theme.colors.warning,
    shadow: "#000000",
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: C.bg }]}
      edges={["top", "left", "right"]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 24 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor={C.accent}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {isLoading && !profile ? (
          <View style={styles.skeletonContainer}>
            {/* Header Skeleton */}
            <View style={styles.header}>
              <View style={{ flex: 1, gap: 8 }}>
                <Skeleton width={110} height={14} borderRadius={theme.radius.xs} />
                <Skeleton width={180} height={26} borderRadius={theme.radius.sm} />
              </View>
              <Skeleton width={52} height={52} variant="circle" />
            </View>

            {/* Status Pills Skeleton */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 24 }}>
              <Skeleton width={86} height={28} borderRadius={theme.radius.full} />
              <Skeleton width={116} height={28} borderRadius={theme.radius.full} />
            </View>

            {/* Hero Card Skeleton */}
            <Skeleton width="100%" height={210} borderRadius={theme.radius.xxl} style={{ marginBottom: 20 }} />

            {/* Quick Actions Skeleton */}
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 20 }}>
              <Skeleton width={92} height={92} borderRadius={theme.radius.xl} />
              <Skeleton width={92} height={92} borderRadius={theme.radius.xl} />
              <Skeleton width={92} height={92} borderRadius={theme.radius.xl} />
            </View>

            {/* Bento Grid Skeleton */}
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Skeleton width="48%" height={110} borderRadius={theme.radius.xl} />
              <Skeleton width="48%" height={110} borderRadius={theme.radius.xl} />
            </View>
          </View>
        ) : (
          <Animated.View
            style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}
          >
            {/* Top Bar with Profile and Vietnam Clock */}
            <View style={styles.header}>
              <View style={styles.headerTextContainer}>
                <VietnamClock style={{ marginBottom: 4 }} />
                <Text style={[styles.name, { color: C.text }]}>
                  {profile?.fullName || profile?.username || "Nhân viên"}
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => hapticFeedback.touch()}
                style={styles.avatarContainer}
              >
                {/* Ripple Ring 1 */}
                <Animated.View
                  style={[
                    styles.rippleRing,
                    {
                      transform: [
                        {
                          scale: pulseAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.8],
                          }),
                        },
                      ],
                      opacity: pulseAnim.interpolate({
                        inputRange: [0, 0.8, 1],
                        outputRange: [0.5, 0, 0],
                      }),
                      backgroundColor: C.accentGlow,
                    },
                  ]}
                />

                {/* Avatar Center - Glass border */}
                <View style={[styles.avatarCenter, { borderColor: C.border }]}>
                  {profile?.avatarUrl ? (
                    <Image
                      source={{
                        uri:
                          profile.avatarUrl +
                          (profile.avatarUrl.includes("token=")
                            ? ""
                            : (profile.avatarUrl.includes("?") ? "&" : "?") +
                              "v=" +
                              (profile.avatarVersion || "1")),
                      }}
                      style={{ width: "100%", height: "100%" }}
                    />
                  ) : (
                    <User size={24} color={C.accent} strokeWidth={2.5} />
                  )}
                </View>

                <View style={[styles.onlineDotWrapper]}>
                  {isOnline && (
                    <Animated.View
                      style={[
                        styles.onlineDotPulse,
                        {
                          backgroundColor: C.success,
                          transform: [
                            {
                              scale: pulseAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [1, 1.8],
                              }),
                            },
                          ],
                          opacity: pulseAnim.interpolate({
                            inputRange: [0, 0.8, 1],
                            outputRange: [0.6, 0, 0],
                          }),
                        },
                      ]}
                    />
                  )}
                  <View
                    style={[
                      styles.onlineDot,
                      { backgroundColor: isOnline ? C.success : C.warning },
                    ]}
                  />
                </View>
              </TouchableOpacity>
            </View>

            {/* Status Pills */}
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.pill,
                  {
                    backgroundColor: isOnline
                      ? "rgba(52, 199, 89, 0.12)"
                      : "rgba(255, 59, 48, 0.12)",
                    borderColor: isOnline
                      ? "rgba(52, 199, 89, 0.28)"
                      : "rgba(255, 59, 48, 0.28)",
                  },
                ]}
              >
                {isOnline ? (
                  <Wifi size={12} color={C.success} />
                ) : (
                  <WifiOff size={12} color="#FF453A" />
                )}
                <Text
                  style={[
                    styles.pillText,
                    { color: isOnline ? C.success : "#FF453A" },
                  ]}
                >
                  {isOnline ? "ONLINE" : "OFFLINE"}
                </Text>
              </View>
              {queueCount > 0 && (
                <View
                  style={[
                    styles.pill,
                    {
                      backgroundColor: "rgba(255, 159, 10, 0.12)",
                      borderColor: "rgba(255, 159, 10, 0.3)",
                    },
                  ]}
                >
                  <CloudOff size={12} color={C.warning} />
                  <Text style={[styles.pillText, { color: C.warning }]}>
                    {queueCount} ĐANG CHỜ
                  </Text>
                </View>
              )}
            </View>

            {!hasLocationPerm && (
              <View
                style={[
                  styles.warningBox,
                  {
                    backgroundColor: "rgba(255, 59, 48, 0.12)",
                    borderColor: "rgba(255, 59, 48, 0.3)",
                  },
                ]}
              >
                <Text style={[styles.warningText, { color: "#FF453A" }]}>
                  Bạn chưa cấp quyền Vị trí. Ứng dụng không thể thu thập GPS.
                </Text>
              </View>
            )}

            {/* Main Hero Card - Glassmorphism */}
            <Animated.View
              style={[
                styles.heroCard,
                {
                  backgroundColor: C.surface,
                  borderColor: C.border,
                  shadowColor: C.shadow,
                  transform: [{ scale: cardScale }],
                },
              ]}
            >
              <View style={styles.heroContent}>
                <View>
                  <View style={styles.heroBadgeRow}>
                    <Sparkles size={13} color={isActive ? C.success : C.accent} />
                    <Text
                      style={[
                        styles.heroSub,
                        { color: isActive ? C.success : C.accent },
                      ]}
                    >
                      {isActive ? "TRẠNG THÁI CA LÀM" : "SẴN SÀNG LÀM VIỆC"}
                    </Text>
                  </View>
                  <Text style={[styles.heroTitle, { color: C.text }]}>
                    {isActive ? "Đang hoạt động" : "Chưa vào ca"}
                  </Text>
                </View>
                <View
                  style={[
                    styles.heroIconBox,
                    {
                      backgroundColor: isActive
                        ? "rgba(52, 199, 89, 0.15)"
                        : "rgba(10, 126, 164, 0.15)",
                      borderColor: isActive
                        ? "rgba(52, 199, 89, 0.3)"
                        : "rgba(10, 126, 164, 0.3)",
                    },
                  ]}
                >
                  <Activity size={24} color={isActive ? C.success : C.accent} />
                </View>
              </View>

              {isActive && (
                <View style={[styles.timeBlock, { borderTopColor: C.border }]}>
                  <Text style={[styles.timeLabel, { color: C.subText }]}>
                    THỜI GIAN ĐÃ TRÔI QUA
                  </Text>
                  <Text style={[styles.timeValue, { color: C.text }]}>
                    {elapsedTime}
                  </Text>
                </View>
              )}

              {/* Central Hero Check-in Button */}
              <View style={styles.heroButtonArea}>
                {isActive ? (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={handleCheckinPress}
                    style={styles.actionBtnWrapper}
                  >
                    <View
                      style={[
                        styles.actionBtn,
                        styles.actionBtnActive,
                        {
                          backgroundColor: "rgba(255, 255, 255, 0.06)",
                          borderColor: C.borderStrong,
                        },
                      ]}
                    >
                      <Text style={[styles.actionBtnTextActive, { color: C.text }]}>
                        Theo dõi lộ trình
                      </Text>
                      <ArrowRight size={20} color={C.text} />
                    </View>
                  </TouchableOpacity>
                ) : checkinStage === 'processing' ? (
                  <View style={styles.actionBtnWrapper}>
                    <LinearGradient
                      colors={["#0A7EA4", "#065975"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[styles.actionBtn, styles.actionBtnStart]}
                    >
                      <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 10 }} />
                      <Text style={styles.actionBtnTextStart}>
                        Đang chuẩn bị phiên...
                      </Text>
                    </LinearGradient>
                  </View>
                ) : checkinStage === 'success' ? (
                  <View style={styles.actionBtnWrapper}>
                    <LinearGradient
                      colors={["#34C759", "#248A3D"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[styles.actionBtn, styles.actionBtnStart]}
                    >
                      <Animated.View style={{ transform: [{ scale: successScaleAnim }], marginRight: 10 }}>
                        <CheckCircle2 size={24} color="#ffffff" strokeWidth={2.8} />
                      </Animated.View>
                      <Text style={styles.actionBtnTextStart}>
                        Sẵn sàng làm việc!
                      </Text>
                    </LinearGradient>
                  </View>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={handleCheckinPress}
                    style={styles.actionBtnWrapper}
                  >
                    {/* Breathing Glow Ring */}
                    <Animated.View
                      style={[
                        styles.btnGlowHalo,
                        {
                          opacity: glowPulseAnim,
                          transform: [{ scale: btnPulseAnim }],
                        },
                      ]}
                    />

                    <Animated.View style={{ transform: [{ scale: btnPulseAnim }] }}>
                      <LinearGradient
                        colors={["#0A7EA4", "#044E68"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.actionBtn, styles.actionBtnStart]}
                      >
                        <Play
                          size={20}
                          color="#fff"
                          fill="#fff"
                          style={{ marginRight: 8 }}
                        />
                        <Text style={styles.actionBtnTextStart}>
                          Bắt đầu làm việc
                        </Text>
                      </LinearGradient>
                    </Animated.View>
                  </TouchableOpacity>
                )}
              </View>
            </Animated.View>

            {/* Banner Thông báo Lương đã về (Chạm mở thẳng chi tiết) */}
            {salaryNotification && (
              <TouchableOpacity
                activeOpacity={0.88}
                style={[styles.payrollAlertBanner, { borderColor: 'rgba(16, 185, 129, 0.4)', backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}
                onPress={() => {
                  hapticFeedback.action();
                  const notifId = salaryNotification.id;
                  markNotificationRead(notifId).catch(() => {});
                  const slipId = salaryNotification.data?.slipId || salaryNotification.slipId;
                  setSalaryNotification(null);
                  if (slipId) {
                    navigation.navigate("SalaryDetail", { slipId, notificationId: notifId });
                  } else {
                    navigation.navigate("SalaryList");
                  }
                }}
              >
                <View style={[styles.payrollAlertIcon, { backgroundColor: 'rgba(16, 185, 129, 0.2)' }]}>
                  <Banknote size={22} color="#10B981" />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                    <Text style={styles.payrollAlertTitle}>{salaryNotification.title}</Text>
                    <View style={styles.payrollAlertBadge}>
                      <Text style={styles.payrollAlertBadgeText}>MỚI</Text>
                    </View>
                  </View>
                  <Text style={styles.payrollAlertBody}>{salaryNotification.body}</Text>
                </View>
                <ChevronRight size={18} color="#10B981" />
              </TouchableOpacity>
            )}

            {/* Banner Thông báo Bảng công đã có (Chạm mở thẳng chi tiết) */}
            {payrollNotification && (
              <TouchableOpacity
                activeOpacity={0.88}
                style={styles.payrollAlertBanner}
                onPress={() => {
                  hapticFeedback.action();
                  const notifId = payrollNotification.id;
                  markNotificationRead(notifId).catch(() => {});
                  const slipId = payrollNotification.data?.slipId || payrollNotification.slipId;
                  setPayrollNotification(null);
                  if (slipId) {
                    navigation.navigate("PayrollDetail", { slipId, notificationId: notifId });
                  } else {
                    navigation.navigate("PayrollList");
                  }
                }}
              >
                <View style={styles.payrollAlertIcon}>
                  <FileSpreadsheet size={22} color="#0A7EA4" />
                </View>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                    <Text style={styles.payrollAlertTitle}>{payrollNotification.title}</Text>
                    <View style={styles.payrollAlertBadge}>
                      <Text style={styles.payrollAlertBadgeText}>MỚI</Text>
                    </View>
                  </View>
                  <Text style={styles.payrollAlertBody}>{payrollNotification.body}</Text>
                </View>
                <ChevronRight size={18} color="#0A7EA4" />
              </TouchableOpacity>
            )}

            {/* Quick Actions - Staggered Glass Cards */}
            {(() => {
              const actions = [
                {
                  id: "salary",
                  label: "Phiếu lương",
                  Icon: Banknote,
                  color: "#10B981",
                  bgColor: "rgba(16, 185, 129, 0.18)",
                  borderColor: "rgba(16, 185, 129, 0.35)",
                  activeBorderColor: hasUnreadSalary ? "rgba(16, 185, 129, 0.55)" : undefined,
                  hasDot: hasUnreadSalary,
                  anim: quickActionAnims[4],
                  onPress: () => {
                    hapticFeedback.touch();
                    navigation.navigate("SalaryList");
                  },
                },
                {
                  id: "payroll",
                  label: "Bảng công",
                  Icon: FileSpreadsheet,
                  color: "#0A7EA4",
                  bgColor: "rgba(10, 126, 164, 0.16)",
                  borderColor: "rgba(10, 126, 164, 0.3)",
                  activeBorderColor: hasUnreadPayroll ? "rgba(10, 126, 164, 0.45)" : undefined,
                  hasDot: hasUnreadPayroll,
                  anim: quickActionAnims[3],
                  onPress: () => {
                    hapticFeedback.touch();
                    navigation.navigate("PayrollList");
                  },
                },
                {
                  id: "leave",
                  label: "Xin phép",
                  Icon: CalendarDays,
                  color: C.accent,
                  bgColor: "rgba(10, 126, 164, 0.16)",
                  borderColor: "rgba(10, 126, 164, 0.3)",
                  hasDot: false,
                  anim: quickActionAnims[0],
                  onPress: () => {
                    hapticFeedback.touch();
                    navigation.navigate("LeaveScreen");
                  },
                },
                {
                  id: "report",
                  label: "Báo cáo",
                  Icon: BarChart2,
                  color: C.success,
                  bgColor: "rgba(52, 199, 89, 0.16)",
                  borderColor: "rgba(52, 199, 89, 0.3)",
                  hasDot: false,
                  anim: quickActionAnims[1],
                  onPress: () => {
                    hapticFeedback.touch();
                    navigation.navigate("ReportScreen");
                  },
                },
                ...(profile?.role !== "EMPLOYEE"
                  ? [
                      {
                        id: "staff",
                        label: "Nhân sự",
                        Icon: FileText,
                        color: "#BF5AF2",
                        bgColor: "rgba(175, 82, 222, 0.16)",
                        borderColor: "rgba(175, 82, 222, 0.3)",
                        hasDot: false,
                        anim: quickActionAnims[2],
                        onPress: () => {
                          hapticFeedback.touch();
                          navigation.navigate("StaffScreen");
                        },
                      },
                    ]
                  : []),
              ];

              const isScrollable = actions.length > 4;
              // Nếu > 4 ô: tính chiều rộng mỗi ô sao cho để lộ khoảng nửa ô kế tiếp ở mép phải
              const scrollItemWidth = Math.max(86, Math.min(94, Math.round((width - 50) / 3.48)));

              if (!isScrollable) {
                return (
                  <View style={[styles.quickActionsFixed, { gap: width < 360 ? 6 : 8 }]}>
                    {actions.map((item) => (
                      <Animated.View
                        key={item.id}
                        style={{
                          flex: 1,
                          opacity: item.anim,
                          transform: [
                            {
                              translateY: item.anim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [-16, 0],
                              }),
                            },
                          ],
                        }}
                      >
                        <AnimatedButton
                          style={[
                            styles.actionItem,
                            {
                              width: "100%",
                              backgroundColor: C.surface,
                              borderColor: item.activeBorderColor || C.border,
                              shadowColor: C.shadow,
                            },
                          ]}
                          onPress={item.onPress}
                        >
                          <View
                            style={[
                              styles.actionIconBox,
                              {
                                backgroundColor: item.bgColor,
                                borderColor: item.borderColor,
                              },
                            ]}
                          >
                            <item.Icon size={22} color={item.color} />
                            {item.hasDot && <View style={styles.unreadDot} />}
                          </View>
                          <View style={styles.actionLabelContainer}>
                            <Text
                              numberOfLines={2}
                              adjustsFontSizeToFit
                              minimumFontScale={0.8}
                              style={[
                                styles.actionLabel,
                                {
                                  color: C.text,
                                  fontSize: width < 360 ? 11 : 12,
                                },
                              ]}
                            >
                              {item.label}
                            </Text>
                          </View>
                        </AnimatedButton>
                      </Animated.View>
                    ))}
                  </View>
                );
              }

              return (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.quickActionsScroll}
                  contentContainerStyle={[
                    styles.quickActionsScrollContent,
                    { gap: 10, paddingHorizontal: 20 },
                  ]}
                >
                  {actions.map((item) => (
                    <Animated.View
                      key={item.id}
                      style={{
                        width: scrollItemWidth,
                        opacity: item.anim,
                        transform: [
                          {
                            translateY: item.anim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [-16, 0],
                            }),
                          },
                        ],
                      }}
                    >
                      <AnimatedButton
                        style={[
                          styles.actionItem,
                          {
                            width: scrollItemWidth,
                            backgroundColor: C.surface,
                            borderColor: item.activeBorderColor || C.border,
                            shadowColor: C.shadow,
                          },
                        ]}
                        onPress={item.onPress}
                      >
                        <View
                          style={[
                            styles.actionIconBox,
                            {
                              backgroundColor: item.bgColor,
                              borderColor: item.borderColor,
                            },
                          ]}
                        >
                          <item.Icon size={22} color={item.color} />
                          {item.hasDot && <View style={styles.unreadDot} />}
                        </View>
                        <View style={styles.actionLabelContainer}>
                          <Text
                            numberOfLines={2}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                            style={[styles.actionLabel, { color: C.text }]}
                          >
                            {item.label}
                          </Text>
                        </View>
                      </AnimatedButton>
                    </Animated.View>
                  ))}
                </ScrollView>
              );
            })()}

            {/* Bento Stats Grid - Glass Cards */}
            <View style={styles.bentoGrid}>
              {/* GPS Tracking Box */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  hapticFeedback.touch();
                  navigation.navigate("TrackingTab");
                }}
                style={[
                  styles.bentoBox,
                  {
                    backgroundColor: C.surface,
                    borderColor: C.border,
                    shadowColor: C.shadow,
                  },
                ]}
              >
                <View style={styles.bentoHeader}>
                  <View
                    style={[
                      styles.bentoIcon,
                      {
                        backgroundColor: isActive
                          ? "rgba(52, 199, 89, 0.18)"
                          : "rgba(255, 255, 255, 0.06)",
                        borderColor: isActive
                          ? "rgba(52, 199, 89, 0.35)"
                          : C.border,
                      },
                    ]}
                  >
                    <Navigation
                      size={18}
                      color={isActive ? C.success : C.subText}
                    />
                  </View>
                  <ChevronRight size={18} color={C.subText} />
                </View>
                <Text style={[styles.bentoLabel, { color: C.subText }]}>
                  GPS Tracking
                </Text>
                <Text
                  style={[
                    styles.bentoValue,
                    { color: isActive ? C.success : C.text },
                  ]}
                >
                  {isActive ? "Hoạt động" : "Tạm dừng"}
                </Text>
              </TouchableOpacity>

              {/* Sync Box */}
              <View
                style={[
                  styles.bentoBox,
                  {
                    backgroundColor: C.surface,
                    borderColor: C.border,
                    shadowColor: C.shadow,
                  },
                ]}
              >
                <View style={styles.bentoHeader}>
                  <View
                    style={[
                      styles.bentoIcon,
                      {
                        backgroundColor:
                          queueCount === 0
                            ? "rgba(52, 199, 89, 0.18)"
                            : "rgba(255, 159, 10, 0.18)",
                        borderColor:
                          queueCount === 0
                            ? "rgba(52, 199, 89, 0.35)"
                            : "rgba(255, 159, 10, 0.35)",
                      },
                    ]}
                  >
                    <CheckCircle2
                      size={18}
                      color={queueCount === 0 ? C.success : C.warning}
                    />
                  </View>
                </View>
                <Text style={[styles.bentoLabel, { color: C.subText }]}>
                  Trạng thái đồng bộ
                </Text>
                <Text
                  style={[
                    styles.bentoValue,
                    { color: queueCount === 0 ? C.text : C.warning },
                  ]}
                >
                  {queueCount === 0 ? "Đã hoàn tất" : `${queueCount} chờ xử lý`}
                </Text>
              </View>
            </View>

            {/* Activity Timeline - Glass Card */}
            <View
              style={[
                styles.timelineCard,
                {
                  backgroundColor: C.surface,
                  borderColor: C.border,
                  shadowColor: C.shadow,
                },
              ]}
            >
              <Text style={[styles.timelineTitle, { color: C.text }]}>
                Hoạt động hôm nay
              </Text>

              {isActive ? (
                <>
                  <View style={styles.timelineItem}>
                    <View style={styles.timelineLeft}>
                      <View
                        style={[
                          styles.timelineNode,
                          { backgroundColor: C.success },
                        ]}
                      />
                      <View
                        style={[
                          styles.timelineLine,
                          { backgroundColor: C.border },
                        ]}
                      />
                    </View>
                    <View style={styles.timelineRight}>
                      <Text style={[styles.timelineTime, { color: C.subText }]}>
                        08:00 (Mẫu)
                      </Text>
                      <Text style={[styles.timelineDesc, { color: C.text }]}>
                        Đã Check-in thành công
                      </Text>
                    </View>
                  </View>

                  <View style={styles.timelineItem}>
                    <View style={styles.timelineLeft}>
                      <View
                        style={[
                          styles.timelineNode,
                          {
                            backgroundColor: C.accent,
                            shadowColor: C.accent,
                            shadowOffset: { width: 0, height: 2 },
                            shadowOpacity: 0.5,
                            shadowRadius: 4,
                            elevation: 4,
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.timelineRight}>
                      <Text style={[styles.timelineTime, { color: C.accent }]}>
                        Bây giờ
                      </Text>
                      <Text
                        style={[
                          styles.timelineDesc,
                          { color: C.text, fontWeight: "600" },
                        ]}
                      >
                        Đang theo dõi vị trí...
                      </Text>
                    </View>
                  </View>

                  {/* Shift Progress */}
                  <View style={[styles.progressContainer, { borderTopColor: C.border }]}>
                    <View style={styles.progressHeader}>
                      <Text style={[styles.progressLabel, { color: C.subText }]}>
                        Tiến độ ca làm
                      </Text>
                      <Text style={[styles.progressPercent, { color: C.accent }]}>
                        45%
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.progressTrack,
                        { backgroundColor: "rgba(255, 255, 255, 0.08)" },
                      ]}
                    >
                      <View
                        style={[
                          styles.progressFill,
                          { backgroundColor: C.accent, width: "45%" },
                        ]}
                      />
                    </View>
                  </View>
                </>
              ) : (
                <View style={styles.emptyTimeline}>
                  <Text style={[styles.emptyTimelineText, { color: C.subText }]}>
                    Chưa có dữ liệu hoạt động. Hãy bắt đầu ca làm việc của bạn.
                  </Text>
                </View>
              )}
            </View>
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16 },
  skeletonContainer: { paddingTop: 4 },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  headerTextContainer: { flex: 1 },
  name: { fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },

  avatarContainer: {
    width: 56,
    height: 56,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  rippleRing: { position: "absolute", width: 56, height: 56, borderRadius: 28 },
  avatarCenter: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(39, 39, 42, 0.8)",
    borderWidth: 1,
    overflow: "hidden",
  },
  onlineDotWrapper: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  onlineDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#18181b",
    zIndex: 2,
  },
  onlineDotPulse: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    zIndex: 1,
  },

  statusRow: { flexDirection: "row", gap: 8, marginBottom: 20 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  pillText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },

  warningBox: { padding: 12, borderRadius: 12, marginBottom: 20, borderWidth: 1 },
  warningText: { fontSize: 13, fontWeight: "500" },

  heroCard: {
    borderRadius: 24,
    padding: 22,
    marginBottom: 20,
    borderWidth: 1,
    elevation: 6,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
  },
  heroContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 20,
  },
  heroBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  heroSub: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 1,
  },
  heroTitle: { fontSize: 22, fontWeight: "800", letterSpacing: -0.5 },
  heroIconBox: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
  },

  timeBlock: {
    marginBottom: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  timeLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 4,
  },
  timeValue: { fontSize: 30, fontWeight: "800", letterSpacing: -1 },

  heroButtonArea: {
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  btnGlowHalo: {
    position: "absolute",
    width: "100%",
    height: 60,
    borderRadius: 20,
    backgroundColor: "rgba(10, 126, 164, 0.4)",
  },
  actionBtnWrapper: { width: "100%" },
  actionBtn: {
    height: 58,
    borderRadius: 18,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  actionBtnStart: {
    elevation: 4,
    shadowColor: "#0A7EA4",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  actionBtnActive: {
    borderWidth: 1.5,
  },
  actionBtnTextStart: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  actionBtnTextActive: {
    fontSize: 15.5,
    fontWeight: "700",
    marginRight: 8,
  },

  quickActionsFixed: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    paddingHorizontal: 20,
  },
  quickActionsScroll: {
    marginBottom: 20,
    marginHorizontal: -20,
  },
  quickActionsScrollContent: {
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
  },
  actionItem: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 11,
    paddingBottom: 9,
    paddingHorizontal: 4,
    borderRadius: 20,
    height: 104,
    borderWidth: 1,
    elevation: 2,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  actionIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
    borderWidth: 1,
    position: "relative",
  },
  actionLabelContainer: {
    height: 32,
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    paddingHorizontal: 2,
  },
  actionLabel: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: "700",
    textAlign: "center",
  },

  bentoGrid: { flexDirection: "row", gap: 14 },
  bentoBox: {
    flex: 1,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    elevation: 3,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  bentoHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  bentoIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
  },
  bentoLabel: { fontSize: 13, fontWeight: "600", marginBottom: 4 },
  bentoValue: { fontSize: 16, fontWeight: "800" },

  timelineCard: {
    borderRadius: 24,
    padding: 22,
    marginTop: 18,
    borderWidth: 1,
    elevation: 4,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  timelineTitle: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: 18,
  },
  timelineItem: { flexDirection: "row", minHeight: 56 },
  timelineLeft: { width: 30, alignItems: "center" },
  timelineNode: { width: 12, height: 12, borderRadius: 6, zIndex: 2 },
  timelineLine: {
    width: 2,
    flex: 1,
    marginTop: -4,
    marginBottom: -4,
    zIndex: 1,
  },
  timelineRight: { flex: 1, paddingLeft: 12, paddingBottom: 22, marginTop: -3 },
  timelineTime: { fontSize: 12, fontWeight: "700", marginBottom: 4 },
  timelineDesc: { fontSize: 13.5, fontWeight: "500" },
  emptyTimeline: { paddingVertical: 16, alignItems: "center" },
  emptyTimelineText: { fontSize: 13.5, fontStyle: "italic", textAlign: "center" },

  progressContainer: {
    marginTop: 8,
    paddingTop: 18,
    borderTopWidth: 1,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  progressLabel: { fontSize: 13, fontWeight: "600" },
  progressPercent: { fontSize: 13, fontWeight: "800" },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },

  payrollAlertBanner: {
    marginHorizontal: 20,
    marginBottom: 16,
    backgroundColor: "rgba(16, 185, 129, 0.12)",
    borderRadius: 18,
    borderWidth: 1.2,
    borderColor: "rgba(16, 185, 129, 0.35)",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  payrollAlertIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(16, 185, 129, 0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  payrollAlertTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
  },
  payrollAlertBadge: {
    backgroundColor: "#EF4444",
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  payrollAlertBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#ffffff",
  },
  payrollAlertBody: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.75)",
  },
  unreadDot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#EF4444",
    borderWidth: 1.5,
    borderColor: "#18181b",
  },
});
