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
  Vibration,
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
  Loader2,
} from "lucide-react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import NetInfo from "@react-native-community/netinfo";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { getUnsyncedLocations } from "../services/LocationQueue";
import { getUnsyncedCheckins } from "../services/CheckinQueue";
import { getUnsyncedAttendances } from "../services/AttendanceQueue";
import { theme } from "../theme";
import { isReduceMotionEnabled } from "../theme/motion";
import Skeleton from "../components/ui/Skeleton";
import AnimatedButton from "../components/AnimatedButton";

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

  // Premium Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;
  const cardScale = useRef(new Animated.Value(0.96)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current; // For ripple & check-in pulse
  const btnPulseAnim = useRef(new Animated.Value(1)).current; // Central check-in pulse
  const successScaleAnim = useRef(new Animated.Value(0)).current; // Tick pop animation

  // Stagger animations for Quick Actions (FadeInDown)
  const quickActionAnims = useRef([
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
          toValue: 1.035,
          duration: 1100,
          easing: theme.motion.easing.decelerate,
          useNativeDriver: true,
        }),
        Animated.timing(btnPulseAnim, {
          toValue: 1,
          duration: 1100,
          easing: theme.motion.easing.accelerate,
          useNativeDriver: true,
        }),
      ])
    );
    btnPulseLoop.start();

    return () => {
      rippleLoop.stop();
      btnPulseLoop.stop();
    };
  }, [pulseAnim, btnPulseAnim]);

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
    if (__DEV__) console.log(`[PERF][${t0}] HomeScreen loadData started`);
    try {
      const [cachedUser, savedStatus, permResult, net] = await Promise.all([
        AsyncStorage.getItem("user"),
        AsyncStorage.getItem(ATTENDANCE_STATUS_KEY),
        Location.getForegroundPermissionsAsync().catch(() => ({ status: "undetermined" as const })),
        NetInfo.fetch().catch(() => ({ isConnected: true })),
      ]);

      if (__DEV__) console.log(`[PERF][${Date.now()}] HomeScreen initial reads fetched in ${Date.now() - t0}ms`);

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
      if (__DEV__) console.log(`[PERF][${Date.now()}] HomeScreen loadData total completed in ${Date.now() - t0}ms`);
    } catch (e) {
    } finally {
      if (isMounted.current) {
        setRefreshing(false);
        setIsLoading(false);
      }
    }
  }, [updateElapsedTime]);

  const handleCheckinPress = () => {
    if (isActive) {
      navigation.navigate("TrackingTab");
      return;
    }

    if (checkinStage !== 'idle') return;

    // Haptic touch
    try {
      if (Platform.OS === 'android') {
        Vibration.vibrate(15);
      } else {
        Vibration.vibrate(10);
      }
    } catch {}

    setCheckinStage('processing');

    setTimeout(() => {
      if (!isMounted.current) return;
      setCheckinStage('success');
      successScaleAnim.setValue(0);

      // Haptic success pattern
      try {
        if (Platform.OS === 'android') {
          Vibration.vibrate([0, 20, 60, 25]);
        } else {
          Vibration.vibrate([0, 15, 40, 20]);
        }
      } catch {}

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

  // --- Enterprise High-Contrast Field Theme ---
  const C = {
    bg: theme.colors.background,
    surface: theme.colors.surface,
    text: theme.colors.textPrimary,
    subText: theme.colors.textSecondary,
    border: theme.colors.border,
    borderStrong: theme.colors.borderStrong,
    accent: theme.colors.primary,
    accentLight: theme.colors.primaryGlow,
    success: theme.colors.success,
    successLight: theme.colors.successLight,
    warning: theme.colors.warning,
    shadow: '#0f172a',
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: C.bg }]}
      edges={["top", "left", "right"]}
    >
      {/* Subtle modern background decoration instead of loud blobs */}
      <View
        style={[
          styles.bgDeco,
          {
            top: -100,
            right: -50,
            width: 300,
            height: 300,
            backgroundColor: C.accentLight,
            borderRadius: 150,
          },
        ]}
      />
      <View
        style={[
          styles.bgDeco,
          {
            bottom: -100,
            left: -100,
            width: 350,
            height: 350,
            backgroundColor: "rgba(52, 199, 89, 0.04)",
            borderRadius: 175,
          },
        ]}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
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
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 28 }}>
              <Skeleton width={86} height={28} borderRadius={theme.radius.full} />
              <Skeleton width={116} height={28} borderRadius={theme.radius.full} />
            </View>

            {/* Hero Card Skeleton */}
            <Skeleton width="100%" height={210} borderRadius={theme.radius.xxl} style={{ marginBottom: 24 }} />

            {/* Quick Actions Skeleton */}
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 24 }}>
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
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTextContainer}>
                <Text style={[styles.greeting, { color: C.subText }]}>
                {new Date().toLocaleDateString("vi-VN", {
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                })}
              </Text>
              <Text style={[styles.name, { color: C.text }]}>
                {profile?.fullName || profile?.username || "Nhân viên"}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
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
                          outputRange: [1, 2],
                        }),
                      },
                    ],
                    opacity: pulseAnim.interpolate({
                      inputRange: [0, 0.8, 1],
                      outputRange: [0.6, 0, 0],
                    }),
                    backgroundColor: C.accentLight,
                  },
                ]}
              />

              {/* Ripple Ring 2 (Delayed) */}
              <Animated.View
                style={[
                  styles.rippleRing,
                  {
                    transform: [
                      {
                        scale: pulseAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 1.5],
                        }),
                      },
                    ],
                    opacity: pulseAnim.interpolate({
                      inputRange: [0, 0.5, 1],
                      outputRange: [0, 0.4, 0],
                    }),
                    backgroundColor: C.accent,
                  },
                ]}
              />

              {/* Avatar Center - Glassmorphism style */}
              <View style={[styles.avatarCenter, { overflow: "hidden" }]}>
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
                    ? C.successLight
                    : "rgba(255, 59, 48, 0.1)",
                },
              ]}
            >
              {isOnline ? (
                <Wifi size={12} color={C.success} />
              ) : (
                <WifiOff size={12} color="#FF3B30" />
              )}
              <Text
                style={[
                  styles.pillText,
                  { color: isOnline ? C.success : "#FF3B30" },
                ]}
              >
                {isOnline ? "ONLINE" : "OFFLINE"}
              </Text>
            </View>
            {queueCount > 0 && (
              <View
                style={[
                  styles.pill,
                  { backgroundColor: "rgba(255, 159, 10, 0.1)" },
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
                { backgroundColor: "rgba(255, 59, 48, 0.1)" },
              ]}
            >
              <Text style={[styles.warningText, { color: "#FF3B30" }]}>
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
                shadowColor: C.shadow,
                transform: [{ scale: cardScale }],
              },
            ]}
          >
            <View style={styles.heroContent}>
              <View>
                <Text
                  style={[
                    styles.heroSub,
                    { color: isActive ? C.success : C.accent },
                  ]}
                >
                  {isActive ? "TRẠNG THÁI CA LÀM" : "SN SÀNG LÀM VIỆC"}
                </Text>
                <Text style={[styles.heroTitle, { color: C.text }]}>
                  {isActive ? "Đang hoạt động" : "Chưa vào ca"}
                </Text>
              </View>
              <View
                style={[
                  styles.heroIconBox,
                  {
                    backgroundColor: isActive ? C.successLight : C.accentLight,
                  },
                ]}
              >
                <Activity size={24} color={isActive ? C.success : C.accent} />
              </View>
            </View>

            {isActive && (
              <View style={styles.timeBlock}>
                <Text style={[styles.timeLabel, { color: C.subText }]}>
                  THỜI GIAN ĐÃ TRÔI QUA
                </Text>
                <Text style={[styles.timeValue, { color: C.text }]}>
                  {elapsedTime}
                </Text>
              </View>
            )}

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={handleCheckinPress}
              style={styles.actionBtnWrapper}
              disabled={checkinStage !== 'idle' && !isActive}
            >
              {isActive ? (
                <View
                  style={[
                    styles.actionBtn,
                    styles.actionBtnActive,
                    { borderColor: C.border },
                  ]}
                >
                  <Text style={[styles.actionBtnTextActive, { color: C.text }]}>
                    Theo dõi lộ trình
                  </Text>
                  <ArrowRight size={20} color={C.text} />
                </View>
              ) : checkinStage === 'processing' ? (
                <LinearGradient
                  colors={[theme.colors.primary, theme.colors.primaryDark]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.actionBtn, styles.actionBtnStart]}
                >
                  <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 10 }} />
                  <Text style={styles.actionBtnTextStart}>
                    Đang chuẩn bị phiên...
                  </Text>
                </LinearGradient>
              ) : checkinStage === 'success' ? (
                <LinearGradient
                  colors={[theme.colors.success, theme.colors.successDark]}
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
              ) : (
                <Animated.View style={{ transform: [{ scale: btnPulseAnim }] }}>
                  <LinearGradient
                    colors={[theme.colors.primary, theme.colors.primaryDark]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.actionBtn, styles.actionBtnStart]}
                  >
                    <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                      <Play
                        size={20}
                        color="#fff"
                        fill="#fff"
                        style={{ marginRight: 8 }}
                      />
                    </Animated.View>
                    <Text style={styles.actionBtnTextStart}>
                      Bắt đầu làm việc
                    </Text>
                  </LinearGradient>
                </Animated.View>
              )}
            </TouchableOpacity>
          </Animated.View>

          {/* Quick Actions - Staggered FadeInDown */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.quickActions}
            contentContainerStyle={{ paddingHorizontal: 20 }}
          >
            <Animated.View
              style={{
                opacity: quickActionAnims[0],
                transform: [
                  {
                    translateY: quickActionAnims[0].interpolate({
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
                  { backgroundColor: C.surface, shadowColor: C.shadow },
                ]}
                onPress={() => navigation.navigate("LeaveScreen")}
              >
                <View
                  style={[
                    styles.actionIconBox,
                    { backgroundColor: "rgba(10, 126, 164, 0.1)" },
                  ]}
                >
                  <CalendarDays size={22} color={C.accent} />
                </View>
                <Text style={[styles.actionLabel, { color: C.text }]}>
                  Xin phép
                </Text>
              </AnimatedButton>
            </Animated.View>

            <Animated.View
              style={{
                opacity: quickActionAnims[1],
                transform: [
                  {
                    translateY: quickActionAnims[1].interpolate({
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
                  { backgroundColor: C.surface, shadowColor: C.shadow },
                ]}
                onPress={() => navigation.navigate("ReportScreen")}
              >
                <View
                  style={[
                    styles.actionIconBox,
                    { backgroundColor: "rgba(52, 199, 89, 0.1)" },
                  ]}
                >
                  <BarChart2 size={22} color={C.success} />
                </View>
                <Text style={[styles.actionLabel, { color: C.text }]}>
                  Báo cáo
                </Text>
              </AnimatedButton>
            </Animated.View>

            {profile?.role !== 'EMPLOYEE' && (
              <Animated.View
                style={{
                  opacity: quickActionAnims[2],
                  transform: [
                    {
                      translateY: quickActionAnims[2].interpolate({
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
                    { backgroundColor: C.surface, shadowColor: C.shadow },
                  ]}
                  onPress={() => navigation.navigate("StaffScreen")}
                >
                  <View
                    style={[
                      styles.actionIconBox,
                      { backgroundColor: "rgba(175, 82, 222, 0.1)" },
                    ]}
                  >
                    <FileText size={22} color="#AF52DE" />
                  </View>
                  <Text style={[styles.actionLabel, { color: C.text }]}>
                    Nhân sự
                  </Text>
                </AnimatedButton>
              </Animated.View>
            )}
          </ScrollView>
          {/* Bento Stats Grid */}
          <View style={styles.bentoGrid}>
            {/* GPS Tracking Box */}
            <View
              style={[
                styles.bentoBox,
                { backgroundColor: C.surface, shadowColor: C.shadow },
              ]}
            >
              <View style={styles.bentoHeader}>
                <View
                  style={[
                    styles.bentoIcon,
                    { backgroundColor: isActive ? C.successLight : C.bg },
                  ]}
                >
                  <Navigation
                    size={18}
                    color={isActive ? C.success : C.subText}
                  />
                </View>
                <TouchableOpacity>
                  <ChevronRight size={20} color={C.border} />
                </TouchableOpacity>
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
            </View>

            {/* Sync Box */}
            <View
              style={[
                styles.bentoBox,
                { backgroundColor: C.surface, shadowColor: C.shadow },
              ]}
            >
              <View style={styles.bentoHeader}>
                <View
                  style={[
                    styles.bentoIcon,
                    {
                      backgroundColor:
                        queueCount === 0
                          ? C.successLight
                          : "rgba(255, 159, 10, 0.1)",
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

          {/* Activity Timeline */}
          <View
            style={[
              styles.timelineCard,
              { backgroundColor: C.surface, shadowColor: C.shadow },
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
                <View style={styles.progressContainer}>
                  <View style={styles.progressHeader}>
                    <Text style={[styles.progressLabel, { color: C.subText }]}>
                      Tiến độ ca làm
                    </Text>
                    <Text style={[styles.progressPercent, { color: C.accent }]}>
                      45%
                    </Text>
                  </View>
                  <View
                    style={[styles.progressTrack, { backgroundColor: C.bg }]}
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
  container: { flex: 1, position: "relative" },
  bgDeco: { position: "absolute" },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 100 },
  skeletonContainer: { paddingTop: 4 },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  headerTextContainer: { flex: 1 },
  greeting: {
    fontSize: 13,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
  },
  name: { fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },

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
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.5)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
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
    borderColor: "#ffffff",
    zIndex: 2,
  },
  onlineDotPulse: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    zIndex: 1,
  },

  statusRow: { flexDirection: "row", gap: 8, marginBottom: 32 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  pillText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },

  warningBox: { padding: 12, borderRadius: 12, marginBottom: 20 },
  warningText: { fontSize: 13, fontWeight: "500" },

  heroCard: {
    borderRadius: 28,
    padding: 24,
    marginBottom: 16,
    elevation: 8,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 1,
    shadowRadius: 20,
  },
  heroContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 24,
  },
  heroSub: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
  },
  heroTitle: { fontSize: 24, fontWeight: "800", letterSpacing: -0.5 },
  heroIconBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },

  timeBlock: {
    marginBottom: 24,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
  },
  timeLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 4,
  },
  timeValue: { fontSize: 32, fontWeight: "800", letterSpacing: -1 },

  actionBtnWrapper: { width: "100%" },
  actionBtn: {
    height: 64,
    borderRadius: 20,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  actionBtnStart: {
    elevation: 6,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
  },
  actionBtnActive: {
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: theme.colors.borderStrong,
  },
  actionBtnTextStart: {
    color: "#FFF",
    fontSize: 16.5,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  actionBtnTextActive: {
    fontSize: 16,
    fontWeight: "700",
    marginRight: 8,
  },

  quickActions: {
    flexDirection: "row",
    marginBottom: 24,
    marginHorizontal: -20,
  },
  actionItem: {
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    borderRadius: 20,
    width: 92,
    minHeight: 92,
    marginRight: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    elevation: 2,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  actionIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  actionLabel: { fontSize: 13, fontWeight: "700", textAlign: "center" },

  bentoGrid: { flexDirection: "row", gap: 14 },
  bentoBox: {
    flex: 1,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    elevation: 3,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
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
  },
  bentoLabel: { fontSize: 13, fontWeight: "600", marginBottom: 4 },
  bentoValue: { fontSize: 16, fontWeight: "800" },

  timelineCard: {
    borderRadius: 24,
    padding: 24,
    marginTop: 16,
    elevation: 4,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
  },
  timelineTitle: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: 20,
  },
  timelineItem: { flexDirection: "row", minHeight: 60 },
  timelineLeft: { width: 30, alignItems: "center" },
  timelineNode: { width: 12, height: 12, borderRadius: 6, zIndex: 2 },
  timelineLine: {
    width: 2,
    flex: 1,
    marginTop: -4,
    marginBottom: -4,
    zIndex: 1,
  },
  timelineRight: { flex: 1, paddingLeft: 12, paddingBottom: 24, marginTop: -3 },
  timelineTime: { fontSize: 12, fontWeight: "700", marginBottom: 4 },
  timelineDesc: { fontSize: 14, fontWeight: "500" },
  emptyTimeline: { paddingVertical: 16, alignItems: "center" },
  emptyTimelineText: { fontSize: 14, fontStyle: "italic", textAlign: "center" },

  progressContainer: {
    marginTop: 8,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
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
});
