import React, { useEffect, useRef } from 'react';
import { NavigationContainer, NavigationContainerRef } from '@react-navigation/native';
import AppNavigator from './src/navigation/AppNavigator';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { authEvents } from './src/services/SyncService';
import { initTaskQueue } from './src/services/TaskQueue';
import { prefetchUpdate } from './src/services/UpdateService';
import AppUpdateNotice from './src/components/AppUpdateNotice';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus, View, Text, Button, ActivityIndicator, Alert } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { ensureMigrated } from './src/services/StorageMigration';
import { cleanOldData } from './src/services/Database';
import { getAuthToken, removeAuthToken } from './src/services/TokenStorage';
import { checkDeviceSecurity } from './src/services/SecurityService';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

// Bypass Ngrok and Localtunnel warning pages
axios.defaults.headers.common['ngrok-skip-browser-warning'] = '69420';
axios.defaults.headers.common['Bypass-Tunnel-Reminder'] = 'true';

// Keep the splash screen visible while we run migrations and token validation
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const navigationRef = useRef<NavigationContainerRef<any>>(null);
  const [bootStatus, setBootStatus] = React.useState<'loading' | 'error' | 'ready'>('loading');
  const [bootError, setBootError] = React.useState<Error | null>(null);
  const [initialRoute, setInitialRoute] = React.useState<'Main' | 'Login'>('Main');

  const initializeApp = async () => {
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

      const token = await getAuthToken();
      if (token && API_URL) {
        await axios.get(`${API_URL}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else if (!token) {
        setInitialRoute('Login');
      }
    } catch (e: any) {
      if (e.response?.status === 401) {
        // Clear token directly here so it won't be used on next boot if we are offline
        await removeAuthToken();
        setInitialRoute('Login');
      }
    } finally {
      // Since we returned early on migration error, reaching this finally block 
      // guarantees we successfully passed the migration gate.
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

  // If bootStatus is 'loading', show a basic loader behind the splash screen.
  // We use ActivityIndicator so if the splash screen fails to hide, there's a fallback indicator.
  if (bootStatus === 'loading') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#fa5d19" />
      </View>
    );
  }

  if (bootStatus === 'error') {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <Text style={{ fontSize: 18, fontWeight: 'bold', color: 'red', marginBottom: 10 }}>Khởi tạo ứng dụng thất bại</Text>
          <Text style={{ textAlign: 'center', marginBottom: 20 }}>Lỗi: {bootError?.message}</Text>
          <Button title="Thử lại" onPress={initializeApp} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <NavigationContainer ref={navigationRef}>
          <AppNavigator initialRouteName={initialRoute === 'Login' ? 'Login' : 'MainTabs'} />
          <AppUpdateNotice />
          <StatusBar style="auto" />
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
