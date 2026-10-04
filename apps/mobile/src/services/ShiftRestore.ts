import { Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectSocket } from './SocketClient';
import { startHeartbeatService } from './HeartbeatService';
import { startSyncInterval } from './SyncService';
import { startBackgroundTracking } from './BackgroundTasks';

export const NAV_BOOT_KEY = 'nav_boot_in_progress';
export const NAV_BOOT_STEP_KEY = 'nav_boot_last_step';
export const ATTENDANCE_STATUS_KEY = 'attendance_shift_status';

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
