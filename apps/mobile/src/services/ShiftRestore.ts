import { Alert, Platform, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectSocket } from './SocketClient';
import { startHeartbeatService } from './HeartbeatService';
import { startSyncInterval } from './SyncService';
import { startBackgroundTracking } from './BackgroundTasks';
import { getAuthToken } from './TokenStorage';

export const NAV_BOOT_KEY = 'nav_boot_in_progress';
export const NAV_BOOT_STEP_KEY = 'nav_boot_last_step';
export const ATTENDANCE_STATUS_KEY = 'attendance_shift_status';
export const ATTENDANCE_START_TIME_KEY = 'attendance_shift_start_time';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

/**
 * Sync shift state from server. Called on app boot when local AsyncStorage
 * may be empty (e.g., after clearing app data). If the server has an open
 * shift for this user, restore ATTENDANCE_STATUS_KEY and ATTENDANCE_START_TIME_KEY
 * so restoreActiveShiftRuntime will kick in.
 * Fail-open: 5 s timeout, never throws — does not block login.
 */
export async function syncShiftFromServer(userId: string): Promise<boolean> {
  const t0 = Date.now();
  if (__DEV__) console.log(`[PERF][${t0}] syncShiftFromServer started`);
  try {
    const currentStatus = await AsyncStorage.getItem(ATTENDANCE_STATUS_KEY);
    if (currentStatus) {
      if (__DEV__) console.log(`[PERF][${Date.now()}] syncShiftFromServer skipped (local status exists) in ${Date.now() - t0}ms`);
      return false; // Already have local state, skip server sync
    }

    const token = await getAuthToken();
    if (!token) return false;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(`${API_URL}/api/v1/attendance/current`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (__DEV__) console.log(`[PERF][${Date.now()}] syncShiftFromServer network response in ${Date.now() - t0}ms`);

    if (!response.ok) return false;

    const json = await response.json();
    const shift = json?.data;
    if (shift && shift.startTime && !shift.endTime) {
      // Server has an open shift — restore local state so boot logic activates
      await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, 'ACTIVE');
      const startMs = new Date(shift.startTime).getTime();
      await AsyncStorage.setItem(ATTENDANCE_START_TIME_KEY, startMs.toString());
      console.log('[ShiftRestore] Restored shift from server, startTime:', shift.startTime);
      DeviceEventEmitter.emit('shift_restored');
      return true;
    }
    return false;
  } catch (e) {
    // Network error / AbortError / timeout — fail-open, do not block login
    console.warn('[ShiftRestore] syncShiftFromServer failed (non-blocking):', e);
    return false;
  }
}

/**
 * Restore process that must run even if TrackingScreen is not mounted yet
 * (heartbeat, sync, Expo background GPS). Native FieldPulseTracking is not used.
 */
export async function restoreActiveShiftRuntime(
  userId: string,
  onAbortShift?: () => void
): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(NAV_BOOT_KEY)) === '1') {
      const step = await AsyncStorage.getItem(NAV_BOOT_STEP_KEY);
      await AsyncStorage.removeItem(NAV_BOOT_KEY);
      Alert.alert(
        'Lỗi khôi phục ca',
        `Tiến trình văng tại bước: ${step || 'unknown'}. Chụp màn hình này và gửi logcat.`,
        [
          {
            text: 'Thoát ca',
            onPress: async () => {
              await AsyncStorage.removeItem(ATTENDANCE_STATUS_KEY);
              onAbortShift?.();
            },
          },
          {
            text: 'Thử lại',
            onPress: () => {
              restoreActiveShiftRuntime(userId, onAbortShift).catch(() => {});
            },
          },
        ]
      );
      return;
    }

    await AsyncStorage.setItem(NAV_BOOT_KEY, '1');

    await AsyncStorage.setItem(NAV_BOOT_STEP_KEY, 'socket');
    await connectSocket();

    await AsyncStorage.setItem(NAV_BOOT_STEP_KEY, 'heartbeat');
    startHeartbeatService();

    await AsyncStorage.setItem(NAV_BOOT_STEP_KEY, 'sync');
    startSyncInterval(userId);

    await AsyncStorage.setItem(NAV_BOOT_STEP_KEY, 'bgTracking');
    if (Platform.OS !== 'web') {
      await startBackgroundTracking().catch((err) =>
        console.warn('[ShiftRestore] Background tracking start failed:', err)
      );
    }
  } catch (e) {
    console.warn('[ShiftRestore] restoreActiveShiftRuntime failed:', e);
  } finally {
    await AsyncStorage.removeItem(NAV_BOOT_KEY);
  }
}
