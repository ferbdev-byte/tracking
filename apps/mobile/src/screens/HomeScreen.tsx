import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Navigation, Wifi, WifiOff, CloudOff, Play, ArrowRight, User, Clock, CheckCircle } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import NetInfo from '@react-native-community/netinfo';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { getUnsyncedLocations } from '../services/LocationQueue';
import { getUnsyncedCheckins } from '../services/CheckinQueue';
import { getUnsyncedAttendances } from '../services/AttendanceQueue';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';

const ATTENDANCE_STATUS_KEY = 'attendance_shift_status';
const ATTENDANCE_START_TIME_KEY = 'attendance_shift_start_time';

export default function HomeScreen({ navigation }: any) {
  const [profile, setProfile] = useState<any>(null);
  const [shiftStatus, setShiftStatus] = useState<string>('NO_SHIFT');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState(false);
  const [queueCount, setQueueCount] = useState<number>(0);
  const [hasLocationPerm, setHasLocationPerm] = useState(true);
  const [elapsedTime, setElapsedTime] = useState('');

  const updateElapsedTime = useCallback(async () => {
    const startTimeStr = await AsyncStorage.getItem(ATTENDANCE_START_TIME_KEY);
    if (startTimeStr) {
      const startMs = parseInt(startTimeStr, 10);
      const diffMs = Date.now() - startMs;
      const h = Math.floor(diffMs / 3600000);
      const m = Math.floor((diffMs % 3600000) / 60000);
      setElapsedTime(`${h}h ${m}m`);
    }
  }, []);

  const isMounted = React.useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  const loadData = useCallback(async () => {
    try {
      const cachedUser = await AsyncStorage.getItem('user');
      let currentUser = null;
      
      if (cachedUser) {
        try {
          const parsed = JSON.parse(cachedUser);
          if (parsed && typeof parsed === 'object' && parsed.id) {
            currentUser = parsed;
            if (isMounted.current) {
              setProfile((prev: any) => {
                if (!prev || prev.id !== parsed.id) return parsed;
                return prev;
              });
            }
          }
        } catch (e) {
          console.error('[HomeScreen] Failed to parse user from AsyncStorage', e);
        }
      }

      const savedStatus = await AsyncStorage.getItem(ATTENDANCE_STATUS_KEY);
      if (isMounted.current && savedStatus) setShiftStatus(savedStatus);

      const { status } = await Location.getForegroundPermissionsAsync();
      if (isMounted.current) setHasLocationPerm(status === 'granted');

      const net = await NetInfo.fetch();
      if (isMounted.current) setIsOnline(!!net.isConnected);

      if (currentUser?.id) {
        const [locs, chks, atts] = await Promise.all([
          getUnsyncedLocations(currentUser.id).catch(() => []),
          getUnsyncedCheckins(currentUser.id).catch(() => []),
          getUnsyncedAttendances(currentUser.id).catch(() => [])
        ]);
        if (isMounted.current) setQueueCount(locs.length + chks.length + atts.length);
      }
      
      if (savedStatus === 'ACTIVE' && isMounted.current) {
        await updateElapsedTime();
      }
    } catch (e) {
      console.error('[HomeScreen] Error in loadData', e);
    } finally {
      if (isMounted.current) setRefreshing(false);
    }
  }, [updateElapsedTime]);

  useEffect(() => {
    loadData();
    const unsubscribeNet = NetInfo.addEventListener(state => {
      if (isMounted.current) setIsOnline(!!state.isConnected);
    });
    
    const unsubscribeFocus = navigation.addListener('focus', () => {
      if (isMounted.current) loadData();
    });
    
    return () => { 
      unsubscribeNet(); 
      unsubscribeFocus(); 
    };
  }, [loadData, navigation]);

  const isActive = shiftStatus === 'ACTIVE';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Glowing Background Blobs */}
      <View style={styles.blobTopLeft} />
      <View style={styles.blobBottomRight} />

      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} tintColor={theme.colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Section */}
        <View style={styles.header}>
          <View style={styles.headerTextContainer}>
            <Text style={styles.greeting}>Xin chào,</Text>
            <Text style={styles.name}>{profile?.fullName || profile?.username || 'Nhân viên'}</Text>
          </View>
          <View style={styles.avatarWrapper}>
            <LinearGradient 
              colors={[theme.colors.primary, theme.colors.primaryDark]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={styles.avatar}
            >
              <User size={24} color={theme.colors.textPrimary} />
            </LinearGradient>
          </View>
        </View>

        {/* Network & Sync Status - Glass Pill */}
        <View style={styles.statusRow}>
          <BlurView intensity={20} tint="dark" style={styles.glassPill}>
            {isOnline ? <Wifi size={14} color={theme.colors.success} /> : <WifiOff size={14} color={theme.colors.danger} />}
            <Text style={[styles.statusText, { color: isOnline ? theme.colors.success : theme.colors.danger }]}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </Text>
          </BlurView>
          {queueCount > 0 && (
            <BlurView intensity={20} tint="dark" style={styles.glassPillWarning}>
              <CloudOff size={14} color={theme.colors.warning} />
              <Text style={[styles.statusText, { color: theme.colors.warning }]}>
                {queueCount} CHỜ ĐỒNG BỘ
              </Text>
            </BlurView>
          )}
        </View>

        {!hasLocationPerm && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>Bạn chưa cấp quyền Vị trí. Ứng dụng không thể thu thập GPS.</Text>
          </View>
        )}

        {/* Hero Section */}
        <View style={styles.heroSection}>
          <Text style={styles.heroSub}>{isActive ? 'TRẠNG THÁI HIỆN TẠI' : 'BẠN CHƯA VÀO CA'}</Text>
          <Text style={styles.heroTitle}>{isActive ? 'Đang hoạt động' : 'Sẵn sàng làm việc'}</Text>
          {isActive && (
            <View style={styles.timeContainer}>
              <Text style={styles.heroTime}>{elapsedTime}</Text>
            </View>
          )}
        </View>

        {/* Primary Action Button */}
        <AnimatedButton 
          onPress={() => navigation.navigate('TrackingTab')}
          style={{ marginBottom: theme.spacing.xl }}
        >
          {isActive ? (
            <View style={styles.primaryActionActive}>
              <View style={styles.actionIconWrapper}>
                <ArrowRight size={24} color={theme.colors.textPrimary} />
              </View>
              <Text style={styles.primaryActionTextActive}>Mở màn hình Hiện trường</Text>
            </View>
          ) : (
            <LinearGradient 
              colors={[theme.colors.primary, theme.colors.primaryDark]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={styles.primaryAction}
            >
              <Play size={24} color={theme.colors.textPrimary} fill={theme.colors.textPrimary} />
              <Text style={styles.primaryActionText}>Bắt đầu làm việc</Text>
            </LinearGradient>
          )}
        </AnimatedButton>

        {/* Premium Bento Box Grid */}
        <View style={styles.bentoGrid}>
          <View style={styles.bentoRow}>
            {/* GPS Status Box */}
            <BlurView intensity={30} tint="dark" style={[styles.bentoBox, styles.bentoFlex1]}>
              <LinearGradient colors={isActive ? [theme.colors.primary + '20', 'transparent'] : ['transparent', 'transparent']} style={styles.bentoGradientInner}>
                <View style={styles.bentoIconHeader}>
                  <View style={[styles.iconCircle, { backgroundColor: isActive ? theme.colors.primary + '30' : theme.colors.border }]}>
                    <Navigation size={20} color={isActive ? theme.colors.primary : theme.colors.textSecondary} />
                  </View>
                </View>
                <Text style={styles.bentoTitle}>GPS Tracking</Text>
                <Text style={[styles.bentoValue, { color: isActive ? theme.colors.primary : theme.colors.textSecondary }]}>
                  {isActive ? 'Đang thu thập' : 'Tạm dừng'}
                </Text>
              </LinearGradient>
            </BlurView>

            {/* Sync Queue Box */}
            <BlurView intensity={30} tint="dark" style={[styles.bentoBox, styles.bentoFlex1]}>
              <LinearGradient colors={queueCount > 0 ? [theme.colors.warning + '20', 'transparent'] : ['transparent', 'transparent']} style={styles.bentoGradientInner}>
                <View style={styles.bentoIconHeader}>
                  <View style={[styles.iconCircle, { backgroundColor: queueCount > 0 ? theme.colors.warning + '30' : theme.colors.success + '30' }]}>
                    {queueCount > 0 ? (
                      <CloudOff size={20} color={theme.colors.warning} />
                    ) : (
                      <CheckCircle size={20} color={theme.colors.success} />
                    )}
                  </View>
                </View>
                <Text style={styles.bentoTitle}>Dữ liệu chờ</Text>
                <Text style={[styles.bentoValue, { color: queueCount > 0 ? theme.colors.warning : theme.colors.success }]}>
                  {queueCount === 0 ? 'Đã đồng bộ' : `${queueCount} bản ghi`}
                </Text>
              </LinearGradient>
            </BlurView>
          </View>
          
          {/* Full Width Info Box */}
          <BlurView intensity={30} tint="dark" style={[styles.bentoBox, { marginTop: theme.spacing.md }]}>
             <View style={styles.bentoGradientInner}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <View style={[styles.iconCircle, { backgroundColor: theme.colors.surfaceElevated }]}>
                    <Clock size={20} color={theme.colors.textSecondary} />
                  </View>
                  <View style={{ justifyContent: 'center' }}>
                    <Text style={[styles.bentoTitle, { marginBottom: 2, fontSize: 14 }]}>Hôm nay</Text>
                    <Text style={[styles.bentoValueSmall, { lineHeight: 22 }]}>
                      {new Date().toLocaleDateString('vi-VN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </Text>
                  </View>
                </View>
             </View>
          </BlurView>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background, position: 'relative' },
  
  // Ambient Glowing Blobs
  blobTopLeft: {
    position: 'absolute', top: -100, left: -100, width: 300, height: 300,
    backgroundColor: theme.colors.primary, borderRadius: 150, opacity: 0.15,
  },
  blobBottomRight: {
    position: 'absolute', bottom: -50, right: -150, width: 400, height: 400,
    backgroundColor: theme.colors.primaryDark, borderRadius: 200, opacity: 0.1,
  },

  scrollContent: { paddingHorizontal: theme.spacing.xl, paddingTop: theme.spacing.xl, paddingBottom: 120 },
  
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: theme.spacing.md },
  headerTextContainer: { flex: 1 },
  avatarWrapper: { padding: 4, borderRadius: theme.radius.full, backgroundColor: theme.colors.surfaceElevated },
  avatar: { width: 52, height: 52, borderRadius: theme.radius.full, justifyContent: 'center', alignItems: 'center' },
  greeting: { ...theme.typography.body, color: theme.colors.textSecondary, marginBottom: 4 },
  name: { ...theme.typography.h1, color: theme.colors.textPrimary, fontSize: 28 },

  statusRow: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.xxxl },
  glassPill: { 
    flexDirection: 'row', alignItems: 'center', gap: 8, 
    paddingHorizontal: 16, paddingVertical: 8, 
    borderRadius: theme.radius.full, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)'
  },
  glassPillWarning: {
    flexDirection: 'row', alignItems: 'center', gap: 8, 
    paddingHorizontal: 16, paddingVertical: 8, 
    borderRadius: theme.radius.full, overflow: 'hidden',
    borderWidth: 1, borderColor: theme.colors.warning + '40',
    backgroundColor: theme.colors.warning + '10'
  },
  statusText: { ...theme.typography.caption, fontSize: 12, fontWeight: '800', letterSpacing: 1 },

  warningBox: { backgroundColor: theme.colors.dangerLight, padding: theme.spacing.md, borderRadius: theme.radius.md, marginBottom: theme.spacing.lg },
  warningText: { ...theme.typography.caption, color: theme.colors.danger },

  heroSection: { marginBottom: theme.spacing.xl },
  heroSub: { ...theme.typography.caption, color: theme.colors.primary, marginBottom: 8, letterSpacing: 1.5, fontWeight: '800' },
  heroTitle: { ...theme.typography.h1, color: theme.colors.textPrimary, fontSize: 32, letterSpacing: -0.5, marginBottom: 8 },
  timeContainer: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  heroTime: { ...theme.typography.h1, color: theme.colors.textPrimary, fontSize: 56, letterSpacing: -2 },

  primaryAction: {
    height: 72, borderRadius: theme.radius.xl,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12,
    ...theme.shadows.float
  },
  primaryActionActive: {
    height: 72, borderRadius: theme.radius.xl,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  actionIconWrapper: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.primary, justifyContent: 'center', alignItems: 'center' },
  primaryActionText: { ...theme.typography.h2, color: theme.colors.textPrimary, fontSize: 20 },
  primaryActionTextActive: { ...theme.typography.h2, color: theme.colors.textPrimary, fontSize: 18 },

  bentoGrid: { marginTop: theme.spacing.md },
  bentoRow: { flexDirection: 'row', gap: theme.spacing.md },
  bentoFlex1: { flex: 1 },
  bentoBox: {
    borderRadius: theme.radius.xl, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)',
    backgroundColor: 'rgba(24, 24, 27, 0.5)', // semi-transparent zinc-900
  },
  bentoGradientInner: { padding: theme.spacing.lg },
  bentoIconHeader: { marginBottom: theme.spacing.lg, alignItems: 'flex-start' },
  iconCircle: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  bentoTitle: { ...theme.typography.body, color: theme.colors.textSecondary, marginBottom: 4 },
  bentoValue: { ...theme.typography.h2, fontSize: 20, letterSpacing: -0.5 },
  bentoValueSmall: { ...theme.typography.h3, color: theme.colors.textPrimary },
});
