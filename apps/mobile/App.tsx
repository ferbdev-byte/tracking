import React, { useEffect, useRef } from 'react';
import { NavigationContainer, NavigationContainerRef } from '@react-navigation/native';
import AppNavigator from './src/navigation/AppNavigator';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { authEvents } from './src/services/SyncService';
import { initTaskQueue } from './src/services/TaskQueue';
import { prefetchUpdate } from './src/services/UpdateService';
import AppUpdateNotice from './src/components/AppUpdateNotice';
import ScreenErrorBoundary from './src/components/ScreenErrorBoundary';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus, View, Text, Alert, StyleSheet } from 'react-native';
import UiButton from './src/components/ui/Button';
import * as SplashScreen from 'expo-splash-screen';
import { ensureMigrated } from './src/services/StorageMigration';
import { cleanOldData } from './src/services/Database';
import { getAuthToken, removeAuthToken, launchSessionDecision } from './src/services/TokenStorage';
import { revokeCurrentServerSession } from './src/services/AccountSessions';
import { unregisterPushNotifications } from './src/services/PushNotifications';
import { stopBackgroundTracking } from './src/services/BackgroundTasks';
import { clearDiagnosticData, getGpsDatabaseFullCounts } from './src/services/DiagnosticHelper';
import { getUnsyncedLocations } from './src/services/LocationQueue';
import { getUnsyncedCheckins } from './src/services/CheckinQueue';
import { getUnsyncedAttendances } from './src/services/AttendanceQueue';
import { theme, TOI, UI_KIEU } from './src/theme';
import LaunchIntro from './src/components/brand/LaunchIntro';
import { checkDeviceSecurity } from './src/services/SecurityService';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { loadAppFonts } from './src/services/AppFonts';

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const BOOT_ME_TIMEOUT_MS = 5000;

// Bypass Ngrok and Localtunnel warning pages
axios.defaults.headers.common['ngrok-skip-browser-warning'] = '69420';
axios.defaults.headers.common['Bypass-Tunnel-Reminder'] = 'true';

/** Points, check-ins and attendance events still waiting to sync (read only; a DB error throws → session kept). */
async function countPendingSync(): Promise<number> {
  const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
  const userId = typeof user?.id === 'string' ? user.id : '';
  const [gps, locations, checkins, attendances] = await Promise.all([
    getGpsDatabaseFullCounts(), getUnsyncedLocations(userId), getUnsyncedCheckins(userId), getUnsyncedAttendances(userId),
  ]);
  return gps.pending + locations.length + checkins.length + attendances.length;
}

/** Local logout at launch (MS-061): the token is gone before the first screen; server revoke and push cleanup
 * run in the background so boot never waits on the network. SQLite queues are kept. */
async function endSessionOnLaunch() {
  const token = await getAuthToken();
  const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
  await Promise.allSettled([removeAuthToken(), stopBackgroundTracking(), AsyncStorage.removeItem('user'), AsyncStorage.removeItem('attendance_shift_status'), clearDiagnosticData()]);
  if (token) {
    void revokeCurrentServerSession(token);
    if (typeof user?.id === 'string') void unregisterPushNotifications({ token, userId: user.id }).catch(() => {});
  }
}

// Keep the splash screen visible while we run migrations and token validation
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const navigationRef = useRef<NavigationContainerRef<any>>(null);
  const [bootStatus, setBootStatus] = React.useState<'loading' | 'error' | 'ready'>('loading');
  const [bootError, setBootError] = React.useState<Error | null>(null);
  const [initialRoute, setInitialRoute] = React.useState<'Main' | 'Login'>('Main');
  // The launch picture (the moving mark) stays until boot is ready and its last move has played.
  const [introDone, setIntroDone] = React.useState(false);
  const hideSystemSplash = React.useCallback(() => { SplashScreen.hideAsync().catch(() => {}); }, []);

  const initializeApp = async () => {
    // App v2 font, loaded beside the migration; boot waits for it at most 3 s (services/AppFonts).
    const fonts = loadAppFonts();
    try {
      setBootStatus('loading');
      setBootError(null);
      await ensureMigrated(); 
      cleanOldData().catch(e => console.error('[App] Cleanup failed:', e));
    } catch (e: any) {
      console.error('[App Boot] Fatal migration error:', e);
      setBootError(e);
      setBootStatus('error');
      SplashScreen.hideAsync().catch(() => {});
      return; // Stop execution
    }

    try {
      const bgError = await AsyncStorage.getItem('background_migration_error');
      if (bgError) {
        try {
          const { count } = JSON.parse(bgError);
          Alert.alert('Lưu ý hệ thống', `Một số điểm vị trí trong lúc chạy nền (${count} lần) có thể đã bị bỏ lỡ do quá trình cập nhật cơ sở dữ liệu. Ứng dụng đã hoạt động bình thường trở lại.`);
        } catch(e) {}
        await AsyncStorage.removeItem('background_migration_error');
      }

      // MS-061: "Duy trì đăng nhập" off → reopening the app ends the session, but never during an open shift or
      // while points/check-ins wait to sync (then it is deferred to the first launch after that).
      if (await launchSessionDecision(countPendingSync) === 'logout') await endSessionOnLaunch();

      const token = await getAuthToken();
      if (token && API_URL) {
        // B275: the splash waited as long as the server took (Render cold start: tens of seconds). After BOOT_ME_TIMEOUT_MS the app
        // opens as it does offline, and the same check goes on in the background (a 401 still ends the session: validateToken).
        await axios.get(`${API_URL}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: BOOT_ME_TIMEOUT_MS
        });
      } else if (!token) {
        setInitialRoute('Login');
      }
    } catch (e: any) {
      if (e.response?.status === 401) {
        // Clear token directly here so it won't be used on next boot if we are offline
        await removeAuthToken();
        setInitialRoute('Login');
      } else if (e.code === 'ECONNABORTED') {
        void validateToken();
      }
    } finally {
      // Since we returned early on migration error, reaching this finally block 
      // guarantees we successfully passed the migration gate.
      await fonts;
      setBootStatus('ready');
      SplashScreen.hideAsync().catch(() => {});

      // Non-blocking device integrity advisory check after render (async, no await)
      setTimeout(() => {
        checkDeviceSecurity().then(result => {
          if (result.isRootedOrJailbroken) {
            Alert.alert(
              'Cảnh báo bảo mật',
              'Thiết bị của bạn có dấu hiệu đã bị can thiệp hệ thống (Root / Jailbreak). Để bảo vệ tài khoản và tính toàn vẹn của dữ liệu chấm công, vui lòng sử dụng thiết bị bảo mật nguyên bản.'
            );
          }
        }).catch(err => console.warn('[App] Security check error:', err));
      }, 500);
    }
  };

  const validateToken = async () => {
    try {
      const token = await getAuthToken();
      if (token && API_URL) {
        await axios.get(`${API_URL}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
    } catch (e: any) {
      if (e.response?.status === 401) {
        await removeAuthToken();
        if (navigationRef.current) {
          navigationRef.current.reset({
            index: 0,
            routes: [{ name: 'Login' }],
          });
        }
      }
    }
  };

  useEffect(() => {
    initTaskQueue().catch(e => console.warn('Failed to init task queue:', e));
    initializeApp();
    prefetchUpdate(true); // Force update check on mount

    // Fire-and-forget ping to wake up Render cold-start server (no await, silent on error)
    if (API_URL) {
      axios.get(API_URL, { timeout: 60000 }).catch(() => {});
    }

    // Validate and check update every time app comes to foreground
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'active') {
        validateToken();
        prefetchUpdate(false); // Throttle to 1 per hour
      }
    });

    const handleUnauthorized = () => {
      // Navigate to Login without clearing any SQLite queues
      if (navigationRef.current) {
        navigationRef.current.reset({
          index: 0,
          routes: [{ name: 'Login' }],
        });
      }
    };

    authEvents.on('unauthorized', handleUnauthorized);
    return () => {
      sub.remove();
      authEvents.off('unauthorized', handleUnauthorized);
    };
  }, []);

  if (bootStatus === 'error') {
    return (
      <SafeAreaProvider>
        <View style={[boot.screen, { padding: theme.spacing.md, gap: theme.spacing.s3 }]}>
          <Text accessibilityRole="header" style={boot.title}>Khởi tạo ứng dụng thất bại</Text>
          <Text selectable style={boot.detail}>Lỗi: {bootError?.message}</Text>
          <UiButton title="Thử lại" onPress={initializeApp} style={{ alignSelf: 'stretch' }} pearl={UI_KIEU === 'd'} />
          <Bar />
        </View>
      </SafeAreaProvider>
    );
  }

  // While boot runs, the launch picture (LaunchIntro: the moving mark, which is also the loader) is the whole screen;
  // it hides the system splash as soon as it is laid out, so the mark is seen moving and not a still picture.
  // When boot is ready the first screen mounts under it and the picture fades away. It is the second child in both
  // cases, so React keeps the same instance across the switch and the animation does not restart.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {bootStatus === 'ready' ? (
        <SafeAreaProvider>
          {/* B244b: a render error anywhere below shows the error card, not a blank app. */}
          <ScreenErrorBoundary name="Ứng dụng">
            <NavigationContainer ref={navigationRef}>
              {/* Calm (owner 06/11/2026, taste-skill redesign): every signed-in screen opens on a white header like the web,
                  so status-bar content is dark. Login and the terms gate push the same style on top. */}
              <Bar />
              <AppNavigator initialRouteName={initialRoute === 'Login' ? 'Login' : 'MainTabs'} />
              <AppUpdateNotice />
            </NavigationContainer>
          </ScreenErrorBoundary>
        </SafeAreaProvider>
      ) : (
        <View style={boot.screen}><Bar /></View>
      )}
      {!introDone && <LaunchIntro ready={bootStatus === 'ready'} onShown={hideSystemSplash} onDone={() => setIntroDone(true)} />}
    </GestureHandlerRootView>
  );
}

// D in the dark (theme/uiSac): the night ground needs light status-bar content. Every other look is light and keeps dark content.
const Bar = () => (TOI ? <StatusBar style="light" /> : <StatusBar style="dark" />);

const boot = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.canvas },
  title: { ...theme.typography.routeTitle, color: theme.colors.dangerText, textAlign: 'center' },
  detail: { ...theme.typography.mono, color: theme.colors.inkMuted, backgroundColor: theme.colors.surfaceSunken, padding: theme.spacing.sm, borderRadius: theme.radius.control, alignSelf: 'stretch' },
});
