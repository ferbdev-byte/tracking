import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, Alert, Platform, PermissionsAndroid,
  ScrollView, ActivityIndicator, Image, AppState, AppStateStatus,
  LayoutAnimation, UIManager, Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, X, UploadCloud, RefreshCw, PowerOff, CheckCircle2, Wifi, WifiOff } from 'lucide-react-native';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import uuid from 'react-native-uuid';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import axios from 'axios';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { CameraView, useCameraPermissions } from 'expo-camera';

import { startHeartbeatService, stopHeartbeatService } from '../services/HeartbeatService';
import { insertLocation } from '../services/LocationQueue';
import { syncAll, startSyncInterval, stopSyncInterval, getIsSyncing } from '../services/SyncService';
import { insertCheckin, getTodayCheckins } from '../services/CheckinQueue';
import { insertAttendanceEvent, initAttendanceDatabase } from '../services/AttendanceQueue';
import { connectSocket, disconnectSocket, emitLocationUpdate } from '../services/SocketClient';
import { startBackgroundTracking, stopBackgroundTracking } from '../services/BackgroundTasks';
import { LocationKalmanFilter } from '../services/LocationKalmanFilter';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';
import BatteryOptimizationGuard from '../components/BatteryOptimizationGuard';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const API_URL = process.env.EXPO_PUBLIC_API_URL;
type ShiftStatus = 'NO_SHIFT' | 'ACTIVE' | 'ENDED';
const ATTENDANCE_STATUS_KEY = 'attendance_shift_status';
const ATTENDANCE_START_TIME_KEY = 'attendance_shift_start_time';

export default function TrackingScreen({ navigation }: any) {
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [user, setUser] = useState<any>(null);

  const [shiftStatus, setShiftStatus] = useState<ShiftStatus>('NO_SHIFT');
  const [todayCheckins, setTodayCheckins] = useState<any[]>([]);
  const [isShiftLoading, setIsShiftLoading] = useState(false);
  const [locationPermission, setLocationPermission] = useState<'unknown' | 'foreground' | 'always' | 'denied'>('unknown');
  const [isOnline, setIsOnline] = useState(true);
  const [elapsedTime, setElapsedTime] = useState('00:00:00');
  
  const locationWatchRef = useRef<Location.LocationSubscription | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Ref to avoid stale closure in GPS callback
  const userRef = useRef<any>(null);
  // Kalman filter for foreground — persists across re-renders, reset on shift start
  const fgKalman = useRef(new LocationKalmanFilter(0.0001, 0.005)).current;
  // Last emitted position for smart throttle (avoid spamming socket when standing still)
  const lastEmittedRef = useRef<{ lat: number; lng: number } | null>(null);
  const bootInProgressRef = useRef(false);

  const gpsPulseAnim = useRef(new Animated.Value(0.4)).current;

  // Check-in UX State
  const [capturedImageUri, setCapturedImageUri] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [checkinType, setCheckinType] = useState<'REGULAR' | 'OVERTIME'>('REGULAR');

  // AI Camera Check-in State
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const aiScannerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isCheckingIn) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(aiScannerAnim, { toValue: 1, duration: 2000, useNativeDriver: true }),
          Animated.timing(aiScannerAnim, { toValue: 0, duration: 2000, useNativeDriver: true })
        ])
      ).start();
    }
  }, [isCheckingIn]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(gpsPulseAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
        Animated.timing(gpsPulseAnim, { toValue: 0.4, duration: 1000, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  // Keep userRef in sync so GPS callback always has the latest user (avoids stale closure)
  useEffect(() => { userRef.current = user; }, [user]);

  const updateElapsedTime = async () => {
    const startTimeStr = await AsyncStorage.getItem(ATTENDANCE_START_TIME_KEY);
    if (startTimeStr) {
      const startMs = parseInt(startTimeStr, 10);
      const diffMs = Date.now() - startMs;
      const h = Math.floor(diffMs / 3600000);
      const m = Math.floor((diffMs % 3600000) / 60000);
      const s = Math.floor((diffMs % 60000) / 1000);
      setElapsedTime(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`);
    } else {
      setElapsedTime('00:00:00');
    }
  };

  useEffect(() => {
    const handleAppStateChange = async (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        try {
          await initAttendanceDatabase();
          const { initCheckinDatabase } = await import('../services/CheckinQueue');
          const { initDatabase: initLocationDatabase } = await import('../services/LocationQueue');
          await initCheckinDatabase();
          await initLocationDatabase();
        } catch (e) {}
      }
    };
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    (async () => {
      try {
        const userData = await AsyncStorage.getItem('user');
        if (userData) setUser(JSON.parse(userData));
        await initAttendanceDatabase();
        const savedStatus = await AsyncStorage.getItem(ATTENDANCE_STATUS_KEY) as ShiftStatus | null;
        if (savedStatus) setShiftStatus(savedStatus);
        await loadCheckins();

        // Silent token validation ping
        try {
          const token = await AsyncStorage.getItem('auth_token');
          if (token) {
            await axios.get(`${API_URL}/api/v1/auth/me`, {
              headers: { Authorization: `Bearer ${token}` }
            });
          }
        } catch (e: any) {
          if (e.response?.status === 401) {
            const { handleUnauthorized } = await import('../services/SyncService');
            await handleUnauthorized(e);
          }
        }
      } catch (err) {}
    })();
    return () => {
      subscription.remove();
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
    const BOOT_KEY = 'boot_in_progress';
    const STEP_KEY = 'boot_last_step';
    try {
      if ((await AsyncStorage.getItem(BOOT_KEY)) === '1') {
        const step = await AsyncStorage.getItem(STEP_KEY);
        await AsyncStorage.removeItem(BOOT_KEY);
        Alert.alert(
          'Lỗi khởi động ca', 
          `Tiến trình văng tại bước: ${step}. Hãy chụp lại màn hình này và báo cáo logcat.`,
          [
            { 
              text: 'Thoát ca', 
              onPress: async () => {
                await AsyncStorage.removeItem(ATTENDANCE_STATUS_KEY);
                setShiftStatus('NO_SHIFT');
              } 
            },
            { 
              text: 'Thử lại', 
              onPress: () => {
                bootInProgressRef.current = false;
                bootShift();
              } 
            }
          ]
        );
        return;
      }
      
      await AsyncStorage.setItem(BOOT_KEY, '1');
      
      await AsyncStorage.setItem(STEP_KEY, 'socket');
      connectSocket();
      
      await AsyncStorage.setItem(STEP_KEY, 'fgWatch');
      await startForegroundWatch();
      
      await AsyncStorage.setItem(STEP_KEY, 'bgTracking');
      await startBackgroundTracking().catch(err => 
        console.warn('[TrackingScreen] Background tracking start failed:', err)
      );
      
      await AsyncStorage.setItem(STEP_KEY, 'heartbeat');
      startHeartbeatService();
      
      await AsyncStorage.setItem(STEP_KEY, 'sync');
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
    
    if (shiftStatus === 'ACTIVE' && user) {
      bootShift();

      unsubscribeNetInfo = NetInfo.addEventListener(state => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setIsOnline(!!state.isConnected);
        if (state.isConnected) {
          syncAll(user.id).then(() => loadCheckins()).catch(console.error);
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
  }, [shiftStatus, user?.id]);

  const startForegroundWatch = async () => {
    // Check permission directly from API, not from stale state
    if (locationWatchRef.current) return;
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return;

    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    if (currentHour > 17 || (currentHour === 17 && currentMinute >= 30)) {
      console.log('[GPS] Past 17:30, forcing foreground GPS off for privacy.');
      return;
    }

    try {
      // Reset Kalman filter at the start of each watch session
      fgKalman.reset();
      lastEmittedRef.current = null;

      // Get an immediate first fix — try last known first (fast), then current (accurate)
      let initialLoc = await Location.getLastKnownPositionAsync({});
      if (!initialLoc || (initialLoc.coords.accuracy ?? 999) > 100) {
        // Last known is stale or inaccurate — get a fresh fix
        initialLoc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
      }
      if (initialLoc) {
        const acc = initialLoc.coords.accuracy ?? 50;
        const smoothed = fgKalman.process(
          initialLoc.coords.latitude,
          initialLoc.coords.longitude,
          acc
        );
        setCurrentLocation({ latitude: smoothed.latitude, longitude: smoothed.longitude, accuracy: acc });
        const currentUser = userRef.current;
        if (currentUser) {
          await insertLocation(
            uuid.v4() as string, currentUser.id,
            smoothed.latitude, smoothed.longitude, acc,
            initialLoc.coords.speed ?? 0, initialLoc.coords.heading ?? 0,
            new Date().toISOString()
          );
        }
        // Emit initial position immediately
        emitLocationUpdate(smoothed.latitude, smoothed.longitude, acc, new Date().toISOString());
        lastEmittedRef.current = { lat: smoothed.latitude, lng: smoothed.longitude };
      }

      // Start continuous watch — Google Maps uses BestForNavigation (FusedLocationProviderClient)
      // which combines GPS satellites + WiFi positioning + cell tower + device IMU
      locationWatchRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High, // sensor fusion
          timeInterval: 2000,   // 1 second — same as Maps foreground
          
        },
        async (loc) => {
          const { latitude, longitude, accuracy, speed, heading } = loc.coords;
          const acc = accuracy ?? 50;

          // Skip implausible readings (> 500m accuracy means GPS not locked)
          if (acc > 500) return;

          // Apply Kalman filter — smooths jitter the same way Google Maps does
          if (fgKalman.shouldReset(latitude, longitude)) {
            console.log('[GPS] Large jump detected — resetting Kalman filter');
            fgKalman.reset();
          }
          const smoothed = { latitude, longitude }; // Bypass Kalman

          // Update UI marker
          setCurrentLocation({ latitude: smoothed.latitude, longitude: smoothed.longitude, accuracy: acc });

          // Persist to SQLite queue (ensures offline data is never lost)
          const currentUser = userRef.current;
          if (currentUser) {
            await insertLocation(
              uuid.v4() as string, currentUser.id,
              smoothed.latitude, smoothed.longitude, acc,
              speed ?? 0, heading ?? 0,
              new Date().toISOString()
            );
          }

          // Smart socket emit: only send if moved at least 2m from last emission
          // This prevents flooding the socket when user is standing still
          const last = lastEmittedRef.current;
          let shouldEmit = !last;
          if (last) {
            const dLat = (smoothed.latitude - last.lat) * 111320;
            const dLng = (smoothed.longitude - last.lng) * 111320 *
              Math.cos(smoothed.latitude * Math.PI / 180);
            const distMoved = Math.sqrt(dLat * dLat + dLng * dLng);
            shouldEmit = true; // Emit all points
          }
          if (shouldEmit) {
            emitLocationUpdate(smoothed.latitude, smoothed.longitude, acc, new Date().toISOString());
            lastEmittedRef.current = { lat: smoothed.latitude, lng: smoothed.longitude };
          }
        }
      );
    } catch (err) {
      console.error('[GPS] startForegroundWatch error:', err);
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
    try {
      const netState = await NetInfo.fetch();
      if (!netState.isConnected) {
        Alert.alert('Ngoại tuyến', 'Thiết bị đang không có kết nối mạng.');
        return;
      }
      await syncAll(user.id);
      await loadCheckins();
    } catch (e) {
      console.error(e);
    }
  };

  const requestPermissions = async (): Promise<boolean> => {
    const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
    if (fgStatus !== 'granted') {
      setLocationPermission('denied');
      Alert.alert('Cần quyền vị trí', 'Vui lòng cấp quyền Vị trí cho ứng dụng.');
      return false;
    }
    setLocationPermission('foreground');
    const { status: bgStatus } = await Location.requestBackgroundPermissionsAsync();
    if (bgStatus === 'granted') setLocationPermission('always');

    if (Platform.OS === 'android' && Platform.Version >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }

    return true;
  };

  const handleStartShift = async () => {
    if (!user) return;
    const hasPerm = await requestPermissions();
    if (!hasPerm) return;

    setIsShiftLoading(true);
    try {
      const netState = await NetInfo.fetch();
      let eventId = uuid.v4() as string;
      const deviceTime = new Date().toISOString();
      let isSynced = 0;

      let loc = currentLocation;
      if (!loc) {
        try {
          const freshLoc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          loc = { latitude: freshLoc.coords.latitude, longitude: freshLoc.coords.longitude, accuracy: freshLoc.coords.accuracy || 0 };
        } catch (locErr) {
          // FIX 2: Do NOT fall back to (0,0) — it creates corrupt data on the server.
          // Use null coords and skip online sync. Data will remain in queue until GPS available.
          console.warn('[Tracking] GPS unavailable at shift start, using null location');
          loc = null;
        }
      }

      // FIX 2: Block online sync if location is null or clearly invalid (accuracy > 500m)
      const locIsValid = loc && loc.accuracy < 500;

      if (locIsValid && netState.isConnected && API_URL) {
        try {
          const token = await AsyncStorage.getItem('auth_token');
          const locLat = loc?.latitude ?? 0;
          const locLng = loc?.longitude ?? 0;
          const locAcc = loc?.accuracy ?? 9999;
          const res = await axios.post(`${API_URL}/api/v1/attendance/start`, { eventId, userId: user.id, deviceTime, latitude: locLat, longitude: locLng, accuracy: locAcc }, { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 });
          if (res.data?.data?.startEventId) { eventId = res.data.data.startEventId; isSynced = 1; }
        } catch (apiErr) {
          console.log('[Tracking] Start shift API failed, falling back to offline queue', apiErr);
          isSynced = 0;
        }
      }
      // Always record attendance event; use 0,0 only in local DB (not synced until valid GPS available)
      const savedLat = loc?.latitude ?? 0;
      const savedLng = loc?.longitude ?? 0;
      const savedAcc = loc?.accuracy ?? 9999;
      await insertAttendanceEvent(eventId, user.id, 'START', savedLat, savedLng, savedAcc, deviceTime, isSynced);
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setShiftStatus('ACTIVE');
      await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, 'ACTIVE');
      await AsyncStorage.setItem(ATTENDANCE_START_TIME_KEY, Date.now().toString());
      setElapsedTime('00:00:00');
      
      // Only insert location point if we have a valid fix
      if (loc && loc.accuracy < 500) {
        await insertLocation(uuid.v4() as string, user.id, loc.latitude, loc.longitude, loc.accuracy, 0, 0, new Date().toISOString());
      }
      syncAll(user.id).catch(() => {});
    } catch (error: any) {
      Alert.alert('Lỗi', 'Không thể bắt đầu ca làm việc.');
    } finally {
      setIsShiftLoading(false);
    }
  };

  const handleEndShift = async () => {
    if (!user) return;
    Alert.alert('Xác nhận', 'Kết thúc ca làm việc hôm nay?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Kết thúc', style: 'destructive', onPress: async () => {
        setIsShiftLoading(true);
        try {
          const netState = await NetInfo.fetch();
          let eventId = uuid.v4() as string;
          const deviceTime = new Date().toISOString();
          let isSynced = 0;

          let loc = currentLocation;
          if (!loc) {
            try {
              const freshLoc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
              loc = { latitude: freshLoc.coords.latitude, longitude: freshLoc.coords.longitude, accuracy: freshLoc.coords.accuracy || 0 };
            } catch (locErr) {
              // FIX 2: Same as start shift — don't use 0,0
              console.warn('[Tracking] GPS unavailable at shift end');
              loc = null;
            }
          }

          const locIsValid = loc && loc.accuracy < 500;
          if (locIsValid && netState.isConnected && API_URL) {
            try {
              const token = await AsyncStorage.getItem('auth_token');
              const locLat = loc?.latitude ?? 0;
              const locLng = loc?.longitude ?? 0;
              const locAcc = loc?.accuracy ?? 9999;
              const res = await axios.post(`${API_URL}/api/v1/attendance/end`, { eventId, userId: user.id, deviceTime, latitude: locLat, longitude: locLng, accuracy: locAcc }, { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 });
              if (res.data?.data?.endEventId) { eventId = res.data.data.endEventId; isSynced = 1; }
            } catch (apiErr) {
              console.log('[Tracking] End shift API failed, falling back to offline queue', apiErr);
              isSynced = 0;
            }
          }
          const endLat = loc?.latitude ?? 0;
          const endLng = loc?.longitude ?? 0;
          const endAcc = loc?.accuracy ?? 9999;
          await insertAttendanceEvent(eventId, user.id, 'END', endLat, endLng, endAcc, deviceTime, isSynced);
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setShiftStatus('ENDED');
          await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, 'ENDED');
          await AsyncStorage.removeItem(ATTENDANCE_START_TIME_KEY);
          
          if (loc && loc.accuracy < 500) {
            await insertLocation(uuid.v4() as string, user.id, loc.latitude, loc.longitude, loc.accuracy, 0, 0, new Date().toISOString());
          }
          if (getIsSyncing()) {
            await new Promise<void>(resolve => {
              const deadline = setTimeout(resolve, 4000);
              const poll = setInterval(() => {
                if (!getIsSyncing()) { clearInterval(poll); clearTimeout(deadline); resolve(); }
              }, 200);
            });
          }
          await syncAll(user.id).catch(() => {});
          
          stopHeartbeatService();
          stopSyncInterval();
          // Disconnect socket and stop background GPS
          disconnectSocket();
          await stopBackgroundTracking();
        } catch (error: any) {
          Alert.alert('Lỗi', 'Không thể kết thúc ca làm việc.');
        } finally {
          setIsShiftLoading(false);
        }
      }}
    ]);
  };

  const handleCapturePhoto = async (type: 'REGULAR' | 'OVERTIME' = 'REGULAR') => {
    if (!cameraPermission?.granted) {
      const permission = await requestCameraPermission();
      if (!permission.granted) {
        Alert.alert('Lỗi camera', 'Cần cấp quyền Camera để nhận diện khuôn mặt.');
        return;
      }
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCheckinType(type);
    setIsCheckingIn(true);
  };

  const takePicture = async () => {
    if (cameraRef.current) {
      setIsUploading(true);
      try {
        const photo = await cameraRef.current.takePictureAsync({ quality: 0.3 });
        if (photo && photo.uri) {
           LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
           setCapturedImageUri(photo.uri);
           setIsCheckingIn(false);
           setUploadError(null);
        }
      } catch (e) {
        Alert.alert('Lỗi camera', 'Không thể chụp ảnh.');
      } finally {
        setIsUploading(false);
      }
    }
  };

  const cancelCamera = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsCheckingIn(false);
  };

  const cancelCheckin = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCapturedImageUri(null);
    setUploadError(null);
  };

  const confirmAndUploadCheckin = async () => {
    if (!capturedImageUri || !user) return;
    setIsUploading(true);
    setUploadError(null);

    try {
      const filename = uuid.v4() + '.jpg';
      const persistentUri = FileSystem.documentDirectory + filename;
      await FileSystem.moveAsync({ from: capturedImageUri, to: persistentUri });

      let loc: { latitude: number; longitude: number; accuracy: number };
      if (checkinType === 'OVERTIME') {
        loc = { latitude: 0, longitude: 0, accuracy: 9999 };
      } else {
        try {
          const fresh = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
          loc = { latitude: fresh.coords.latitude, longitude: fresh.coords.longitude, accuracy: fresh.coords.accuracy ?? 50 };
        } catch {
          if (!currentLocation) throw new Error('Không lấy được GPS');
          loc = currentLocation;
        }
      }

      const eventId = uuid.v4() as string;
      const deviceTime = new Date().toISOString();
      let isSynced = 0;

      const netState = await NetInfo.fetch();
      if (netState.isConnected && API_URL) {
        try {
          const formData = new FormData();
          formData.append('eventId', eventId);
          formData.append('userId', user.id);
          formData.append('latitude', String(loc.latitude));
          formData.append('longitude', String(loc.longitude));
          if (loc.accuracy) formData.append('accuracy', String(loc.accuracy));
          formData.append('deviceTime', deviceTime);
          formData.append('type', checkinType);
          formData.append('photo', { uri: persistentUri, name: 'photo.jpg', type: 'image/jpeg' } as any);

          const token = await AsyncStorage.getItem('auth_token');
          await axios.post(`${API_URL}/api/v1/checkins`, formData, {
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'multipart/form-data' },
            timeout: 60000
          });
          isSynced = 1;
        } catch (apiErr: any) {}
      }

      await insertCheckin(eventId, user.id, loc.latitude, loc.longitude, loc.accuracy, deviceTime, persistentUri, isSynced, checkinType);

      // --- LỖI 2 FIX: Update Marker ---
      await insertLocation(uuid.v4() as string, user.id, loc.latitude, loc.longitude, loc.accuracy, 0, 0, deviceTime);
      emitLocationUpdate(loc.latitude, loc.longitude, loc.accuracy, deviceTime);

      await loadCheckins();
      setShowSuccess(true);
      setTimeout(() => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setShowSuccess(false);
        setCapturedImageUri(null);
        syncAll(user.id).then(() => loadCheckins()).catch(() => {});
      }, 1500);

    } catch (e: any) {
      setUploadError('Lỗi xử lý, vui lòng thử lại.');
    } finally {
      setIsUploading(false);
    }
  };

  // -----------------------------------------------------
  // UX/UI RENDER - Evondev Style (Dark Mode, Bento Boxes, Glassmorphism)
  // -----------------------------------------------------
  
  if (isCheckingIn) {
    const scannerTranslateY = aiScannerAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [-100, 100]
    });

    return (
      <View style={styles.previewContainer}>
        <CameraView style={styles.previewImage} facing="front" ref={cameraRef}>
          <LinearGradient colors={['rgba(0,0,0,0.6)', 'transparent']} style={styles.topGradient} />
          
          <SafeAreaView style={styles.previewHeader}>
            <AnimatedButton onPress={cancelCamera} style={styles.iconBtnRound}>
              <X size={24} color={theme.colors.textPrimary} />
            </AnimatedButton>
          </SafeAreaView>

          {/* AI Face Scanning Frame */}
          <View style={styles.scannerFrameContainer}>
            <View style={styles.scannerFrame}>
              <View style={[styles.scanCorner, styles.scanTopLeft]} />
              <View style={[styles.scanCorner, styles.scanTopRight]} />
              <View style={[styles.scanCorner, styles.scanBottomLeft]} />
              <View style={[styles.scanCorner, styles.scanBottomRight]} />
              <Animated.View style={[styles.scannerLine, { transform: [{ translateY: scannerTranslateY }] }]} />
            </View>
            <Text style={styles.scannerHint}>Đưa khuôn mặt vào khung hình</Text>
          </View>

          <View style={styles.previewActionBoxWrapper}>
            <BlurView intensity={30} tint="dark" style={styles.previewActionBox}>
              <AnimatedButton onPress={takePicture} disabled={isUploading}>
                <View style={styles.captureButtonContainer}>
                  <View style={styles.captureButtonOuter}>
                    <View style={styles.captureButtonInner} />
                  </View>
                </View>
              </AnimatedButton>
            </BlurView>
          </View>
        </CameraView>
      </View>
    );
  }

  if (capturedImageUri) {
    if (showSuccess) {
      return (
        <SafeAreaView style={styles.successContainer}>
          <Animated.View style={styles.successCircle}>
            <CheckCircle2 color={theme.colors.success} size={72} />
          </Animated.View>
          <Text style={styles.successText}>Đã Check-in</Text>
        </SafeAreaView>
      );
    }

    return (
      <View style={styles.previewContainer}>
        <Image source={{ uri: capturedImageUri }} style={styles.previewImage} resizeMode="cover" />
        <LinearGradient colors={['rgba(0,0,0,0.6)', 'transparent']} style={styles.topGradient} />
        
        <SafeAreaView style={styles.previewHeader}>
          <AnimatedButton onPress={cancelCheckin} disabled={isUploading} style={styles.iconBtnRound}>
            <X size={24} color={theme.colors.textPrimary} />
          </AnimatedButton>
        </SafeAreaView>
        
        <View style={styles.previewActionBoxWrapper}>
          <BlurView intensity={30} tint="dark" style={styles.previewActionBox}>
            {uploadError && <Text style={styles.errorText}>{uploadError}</Text>}
            <AnimatedButton onPress={confirmAndUploadCheckin} disabled={isUploading}>
              <LinearGradient 
                colors={[theme.colors.primary, theme.colors.primaryDark]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={styles.primaryAction}
              >
                {isUploading ? (
                  <ActivityIndicator color={theme.colors.textPrimary} />
                ) : (
                  <>
                    <Text style={styles.primaryActionText}>TẢI LÊN</Text>
                    <UploadCloud color={theme.colors.textPrimary} size={20} />
                  </>
                )}
              </LinearGradient>
            </AnimatedButton>
          </BlurView>
        </View>
      </View>
    );
  }

  return (
    <>
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Premium Glassmorphism Background Elements */}
      <View style={styles.bgGlow1} />
      <View style={styles.bgGlow2} />

      <ScrollView contentContainerStyle={styles.scrollContent} bounces={false} showsVerticalScrollIndicator={false}>
        {shiftStatus === 'NO_SHIFT' || shiftStatus === 'ENDED' ? (
          <View style={styles.noShiftView}>
            <View style={styles.noShiftHeader}>
              <Text style={styles.greetingText}>Good morning,</Text>
              <Text style={styles.userNameText}>{user?.fullName?.split(' ')[0] || user?.username || 'Bạn'}!</Text>
            </View>
            <BlurView intensity={20} tint="dark" style={styles.offlineBento}>
              <PowerOff size={48} color={theme.colors.textSecondary} style={{marginBottom: 20}} />
              <Text style={styles.noShiftTitle}>Chưa bắt đầu ca</Text>
              <Text style={styles.noShiftSub}>Bấm Bắt đầu để hệ thống định vị có thể bảo vệ và ghi nhận tiến độ của bạn.</Text>
            </BlurView>
            <AnimatedButton onPress={handleStartShift} disabled={isShiftLoading} style={{width: '100%', paddingHorizontal: 24}}>
              <LinearGradient 
                colors={['#84cc16', '#4d7c0f']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={styles.giantActionBtn}
              >
                {isShiftLoading ? <ActivityIndicator color="#000" /> : <Text style={styles.giantActionText}>BẮT ĐẦU CA LÀM</Text>}
              </LinearGradient>
            </AnimatedButton>
          </View>
        ) : (
          <View style={styles.activeShiftView}>
            {/* Header: Greeting & Time */}
            <View style={styles.bentoHeaderRow}>
              <View>
                <Text style={styles.greetingText}>Good morning,</Text>
                <Text style={styles.userNameText}>{user?.fullName?.split(' ')[0] || user?.username || 'Bạn'}!</Text>
              </View>
              <View style={{alignItems: 'flex-end'}}>
                <Text style={styles.clockTime}>{new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</Text>
                <Text style={styles.dateText}>{new Date().toLocaleDateString('vi-VN', {weekday: 'short', month: 'short', day: 'numeric'})}</Text>
              </View>
            </View>

            {/* Bento Grid Top Row */}
            <View style={styles.bentoRow}>
              {/* Profile & Status Box */}
              <BlurView intensity={20} tint="dark" style={[styles.bentoBox, {flex: 1}]}>
                <View style={styles.profileRow}>
                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarText}>{user?.username?.charAt(0).toUpperCase() || 'U'}</Text>
                    <View style={styles.statusDotWrapper}>
                      <View style={[styles.statusDot, !isOnline && {backgroundColor: theme.colors.warning}]} />
                    </View>
                  </View>
                  <View style={styles.statusBadge}>
                    <View style={[styles.statusBadgeDot, !isOnline && {backgroundColor: theme.colors.warning}]} />
                    <Text style={[styles.statusBadgeText, !isOnline && {color: theme.colors.warning}]}>{isOnline ? 'ONLINE' : 'OFFLINE'}</Text>
                  </View>
                </View>
                <Text style={styles.profileName}>{user?.fullName || user?.username}</Text>
                <Text style={styles.profileRole}>Active Tracking</Text>
              </BlurView>
              
              {/* Shift Summary Box */}
              <BlurView intensity={20} tint="dark" style={[styles.bentoBox, {flex: 1}]}>
                <View style={styles.shiftIconHeader}>
                  <View style={styles.iconCircle}><RefreshCw size={14} color="#84cc16" /></View>
                  <Text style={styles.activeLabel}>ACTIVE</Text>
                </View>
                <Text style={styles.shiftLabelText}>Shift Summary</Text>
                <Text style={styles.shiftTimeValue}>{elapsedTime}</Text>
              </BlurView>
            </View>

            {/* Bento Map / Radar Box (Placeholder cho Map) */}
            <BlurView intensity={20} tint="dark" style={styles.radarBentoBox}>
              <View style={styles.radarHeader}>
                <Text style={styles.radarTitle}>Tọa độ GPS hiện tại</Text>
                <AnimatedButton onPress={handleManualSync} style={styles.syncBtn}>
                  <RefreshCw size={16} color={theme.colors.textSecondary} />
                </AnimatedButton>
              </View>
              
              <View style={styles.radarContainer}>
                <View style={styles.radarCircle1}>
                  <View style={styles.radarCircle2}>
                    <Animated.View style={[styles.radarPing, { transform: [{scale: gpsPulseAnim}], opacity: gpsPulseAnim.interpolate({ inputRange: [0.8, 1], outputRange: [0.5, 0] }) }]} />
                    <View style={styles.locationPin}>
                      <View style={styles.locationPinInner} />
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.radarFooter}>
                <View style={styles.radarStat}>
                  <Text style={styles.radarStatLabel}>Distance</Text>
                  <Text style={styles.radarStatValue}>-- km</Text>
                </View>
                <View style={styles.radarStat}>
                  <Text style={styles.radarStatLabel}>Duration</Text>
                  <Text style={styles.radarStatValue}>{elapsedTime}</Text>
                </View>
              </View>
            </BlurView>

            {/* History Section */}
            <View style={styles.historyBlock}>
              <Text style={styles.historyHeaderTitle}>Activity Log</Text>
              {todayCheckins.length === 0 ? (
                <View style={styles.emptyStateBox}>
                  <Text style={styles.emptyText}>Chưa có hoạt động nào.</Text>
                </View>
              ) : (
                <View style={styles.timeline}>
                  {todayCheckins.map((item: any, index: number) => {
                    const timeStr = new Date(item.deviceTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    return (
                      <View key={item.id} style={styles.timelineItem}>
                        <View style={styles.timelineGutter}>
                          <View style={styles.timelineDot} />
                          {index !== todayCheckins.length - 1 && <View style={styles.timelineLine} />}
                        </View>
                        <View style={styles.timelineContentBox}>
                          <View style={styles.timelineHeaderRow}>
                            <Text style={styles.timelineActivity}>CHECK-IN</Text>
                            <Text style={styles.timelineTime}>{timeStr}</Text>
                          </View>
                          <Text style={styles.timelineLocation}>{item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}</Text>
                          {item.imageUri && (
                            <Image source={{ uri: item.imageUri }} style={styles.timelineImage} />
                          )}
                          <View style={styles.timelineStatusRow}>
                            <View style={[styles.statusIndicator, item.synced === 1 ? styles.statusBgOk : (item.synced === -1 ? styles.statusBgError : styles.statusBgWait)]} />
                            <Text style={[styles.timelineStatus, item.synced === 1 ? styles.statusOk : (item.synced === -1 ? styles.statusError : styles.statusWait)]}>
                              {item.synced === 1 ? 'Đã đồng bộ lên server' : (item.synced === -1 ? 'Lỗi đồng bộ' : 'Đang chờ mạng')}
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
      {shiftStatus === 'ACTIVE' && (
        <BlurView intensity={30} tint="dark" style={styles.floatingActions}>
          <View style={{flexDirection: 'row', gap: 8, width: '100%', marginBottom: 8}}>
            <AnimatedButton onPress={() => handleCapturePhoto('REGULAR')} style={{flex: 1}}>
              <LinearGradient 
                colors={['#84cc16', '#65a30d']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={styles.actionBtnPrimary}
              >
                <CheckCircle2 color="#000" size={16} />
                <Text style={[styles.actionBtnPrimaryText, {fontSize: 14}]}>Check In</Text>
              </LinearGradient>
            </AnimatedButton>
            <AnimatedButton onPress={() => handleCapturePhoto('OVERTIME')} style={{flex: 1}}>
              <LinearGradient 
                colors={['#f59e0b', '#d97706']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={styles.actionBtnPrimary}
              >
                <CheckCircle2 color="#fff" size={16} />
                <Text style={[styles.actionBtnPrimaryText, {fontSize: 14, color: '#fff'}]}>Tăng Ca</Text>
              </LinearGradient>
            </AnimatedButton>
          </View>
          <AnimatedButton onPress={handleEndShift} disabled={isShiftLoading} style={{width: '100%'}}>
            <View style={styles.actionBtnSecondary}>
              {isShiftLoading ? <ActivityIndicator color="#38bdf8" /> : (
                <Text style={styles.actionBtnSecondaryText}>End Shift</Text>
              )}
            </View>
          </AnimatedButton>
        </BlurView>
      )}
    </SafeAreaView>
      <BatteryOptimizationGuard shiftActive={shiftStatus === 'ACTIVE'} />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090b', position: 'relative' },
  bgGlow1: { position: 'absolute', top: -50, left: -50, width: 250, height: 250, backgroundColor: '#84cc16', borderRadius: 150, opacity: 0.1 },
  bgGlow2: { position: 'absolute', bottom: 100, right: -50, width: 300, height: 300, backgroundColor: '#0ea5e9', borderRadius: 150, opacity: 0.08 },
  
  scrollContent: { flexGrow: 1, paddingBottom: 150, paddingTop: 16 },

  noShiftView: { flex: 1, padding: 24, paddingTop: 60 },
  noShiftHeader: { marginBottom: 32 },
  greetingText: { color: '#a1a1aa', fontSize: 18, fontWeight: '500' },
  userNameText: { color: '#84cc16', fontSize: 32, fontWeight: '700', marginTop: 4 },
  
  offlineBento: { padding: 32, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', alignItems: 'center', marginBottom: 40, overflow: 'hidden' },
  noShiftTitle: { color: '#fff', fontSize: 24, fontWeight: '700', marginBottom: 12 },
  noShiftSub: { color: '#a1a1aa', fontSize: 15, textAlign: 'center', lineHeight: 22 },
  
  giantActionBtn: { height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center', shadowColor: '#84cc16', shadowOffset: {width: 0, height: 8}, shadowOpacity: 0.3, shadowRadius: 16, elevation: 8 },
  giantActionText: { color: '#000', fontSize: 18, fontWeight: '700', letterSpacing: 1 },

  activeShiftView: { paddingHorizontal: 16 },
  bentoHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8, marginBottom: 24 },
  clockTime: { color: '#fff', fontSize: 16, fontWeight: '600' },
  dateText: { color: '#a1a1aa', fontSize: 13, marginTop: 2 },

  bentoRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  bentoBox: { padding: 16, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  
  profileRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  avatarPlaceholder: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#27272a', justifyContent: 'center', alignItems: 'center', position: 'relative', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  statusDotWrapper: { position: 'absolute', bottom: -2, right: -2, width: 14, height: 14, borderRadius: 7, backgroundColor: '#18181b', justifyContent: 'center', alignItems: 'center' },
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#84cc16' },
  
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.05)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusBadgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#84cc16' },
  statusBadgeText: { color: '#84cc16', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  
  profileName: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 4 },
  profileRole: { color: '#a1a1aa', fontSize: 13 },

  shiftIconHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16, backgroundColor: 'rgba(132, 204, 22, 0.1)', alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  iconCircle: { width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(132, 204, 22, 0.2)', justifyContent: 'center', alignItems: 'center' },
  activeLabel: { color: '#84cc16', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  shiftLabelText: { color: '#a1a1aa', fontSize: 13, marginBottom: 4 },
  shiftTimeValue: { color: '#fff', fontSize: 24, fontWeight: '700' },

  radarBentoBox: { padding: 0, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginBottom: 24, backgroundColor: 'rgba(24,24,27,0.3)' },
  radarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  radarTitle: { color: '#a1a1aa', fontSize: 14, fontWeight: '500' },
  syncBtn: { padding: 6, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12 },
  
  radarContainer: { height: 220, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  radarCircle1: { width: 180, height: 180, borderRadius: 90, borderWidth: 1, borderColor: 'rgba(132, 204, 22, 0.1)', justifyContent: 'center', alignItems: 'center' },
  radarCircle2: { width: 100, height: 100, borderRadius: 50, borderWidth: 1, borderColor: 'rgba(132, 204, 22, 0.2)', justifyContent: 'center', alignItems: 'center' },
  radarPing: { position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(132, 204, 22, 0.2)' },
  locationPin: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(132, 204, 22, 0.3)', justifyContent: 'center', alignItems: 'center' },
  locationPinInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#84cc16' },

  radarFooter: { flexDirection: 'row', padding: 16, backgroundColor: 'rgba(0,0,0,0.2)' },
  radarStat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  radarStatLabel: { color: '#71717a', fontSize: 12 },
  radarStatValue: { color: '#fff', fontSize: 13, fontWeight: '600' },

  historyBlock: { paddingHorizontal: 8 },
  historyHeaderTitle: { color: '#71717a', fontSize: 13, fontWeight: '600', marginBottom: 16, letterSpacing: 1 },
  emptyStateBox: { padding: 24, backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', alignItems: 'center' },
  emptyText: { color: '#a1a1aa', fontSize: 14 },
  
  timeline: { marginLeft: 8 },
  timelineItem: { flexDirection: 'row', marginBottom: 20 },
  timelineGutter: { width: 24, alignItems: 'center' },
  timelineDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#84cc16', marginTop: 6 },
  timelineLine: { width: 2, flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginTop: 4, marginBottom: -16 },
  timelineContentBox: { flex: 1, paddingLeft: 12 },
  timelineHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  timelineActivity: { color: '#fff', fontSize: 15, fontWeight: '600' },
  timelineTime: { color: '#71717a', fontSize: 12 },
  timelineLocation: { color: '#a1a1aa', fontSize: 13, marginBottom: 8 },
  timelineImage: { width: '100%', height: 160, borderRadius: 12, backgroundColor: '#18181b', marginBottom: 8 },
  timelineStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusIndicator: { width: 6, height: 6, borderRadius: 3 },
  statusBgOk: { backgroundColor: '#10b981' },
  statusBgWait: { backgroundColor: '#f59e0b' },
  statusBgError: { backgroundColor: '#ef4444' },
  timelineStatus: { fontSize: 12 },
  statusOk: { color: '#10b981' },
  statusWait: { color: '#f59e0b' },
  statusError: { color: '#ef4444' },

  floatingActions: { position: 'absolute', bottom: 100, left: 16, right: 16, flexDirection: 'row', gap: 12, padding: 12, borderRadius: 24, backgroundColor: 'rgba(24, 24, 27, 0.7)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  actionBtnPrimary: { height: 56, borderRadius: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  actionBtnPrimaryText: { color: '#000', fontSize: 16, fontWeight: '700' },
  actionBtnSecondary: { height: 56, borderRadius: 16, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(14, 165, 233, 0.3)' },
  actionBtnSecondaryText: { color: '#38bdf8', fontSize: 16, fontWeight: '600' },

  // Camera preview styles
  previewContainer: { flex: 1, backgroundColor: '#000' },
  topGradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 },
  previewImage: { ...StyleSheet.absoluteFill as any },
  previewHeader: { padding: 24, alignItems: 'flex-start', zIndex: 10 },
  iconBtnRound: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  
  previewActionBoxWrapper: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  previewActionBox: { padding: 24, paddingBottom: Platform.OS === 'ios' ? 110 : 90, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)' },
  primaryAction: { height: 64, borderRadius: 32, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, width: '100%' },
  primaryActionText: { color: '#000', fontSize: 16, fontWeight: '700' },
  errorText: { color: '#ef4444', marginBottom: 16, textAlign: 'center' },

  successContainer: { flex: 1, backgroundColor: '#09090b', justifyContent: 'center', alignItems: 'center' },
  successCircle: { marginBottom: 24 },
  successText: { color: '#84cc16', fontSize: 24, fontWeight: '700' },
  
  scannerFrameContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scannerFrame: { width: 250, height: 300, position: 'relative', overflow: 'hidden' },
  scanCorner: { position: 'absolute', width: 40, height: 40, borderColor: '#84cc16' },
  scanTopLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 16 },
  scanTopRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 16 },
  scanBottomLeft: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 16 },
  scanBottomRight: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 16 },
  scannerLine: { position: 'absolute', width: '100%', height: 2, backgroundColor: '#84cc16', top: '50%', shadowColor: '#84cc16', shadowOffset: {width: 0, height: 0}, shadowOpacity: 1, shadowRadius: 10, elevation: 5 },
  scannerHint: { color: '#fff', fontSize: 16, fontWeight: '600', marginTop: 24, textShadowColor: 'rgba(0,0,0,0.8)', textShadowOffset: {width: 0, height: 1}, textShadowRadius: 4 },
  
  captureButtonContainer: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  captureButtonOuter: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: 'rgba(255,255,255,0.3)', justifyContent: 'center', alignItems: 'center' },
  captureButtonInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#fff' }
});


