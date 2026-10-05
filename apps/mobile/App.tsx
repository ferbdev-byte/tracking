import React, { useEffect, useRef } from 'react';
import { NavigationContainer, NavigationContainerRef } from '@react-navigation/native';
import AppNavigator from './src/navigation/AppNavigator';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { authEvents } from './src/services/SyncService';
import { initTaskQueue } from './src/services/TaskQueue';
import { prefetchUpdate } from './src/services/UpdateService';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus } from 'react-native';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

// Bypass Ngrok and Localtunnel warning pages
axios.defaults.headers.common['ngrok-skip-browser-warning'] = '69420';
axios.defaults.headers.common['Bypass-Tunnel-Reminder'] = 'true';

export default function App() {
  const navigationRef = useRef<NavigationContainerRef<any>>(null);

  useEffect(() => {
    initTaskQueue().catch(e => console.warn('Failed to init task queue:', e));

    const validateToken = async () => {
      try {
        const token = await AsyncStorage.getItem('auth_token');
        if (token && API_URL) {
          await axios.get(`${API_URL}/api/v1/auth/me`, {
            headers: { Authorization: `Bearer ${token}` }
          });
        }
      } catch (e: any) {
        if (e.response?.status === 401) {
          const { handleUnauthorized } = await import('./src/services/SyncService');
          await handleUnauthorized(e);
        }
      }
    };

    // Validate on mount
    validateToken();
    prefetchUpdate(true); // Force update check on mount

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

  return (
    <SafeAreaProvider>
      <NavigationContainer ref={navigationRef}>
        <AppNavigator />
        <StatusBar style="auto" />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
