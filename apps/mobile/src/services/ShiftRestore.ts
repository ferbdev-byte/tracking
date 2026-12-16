import { Alert, Platform, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { connectSocket } from './SocketClient';
import { startHeartbeatService } from './HeartbeatService';
import { startSyncInterval } from './SyncService';
import { startBackgroundTracking } from './BackgroundTasks';
import { getAuthToken } from './TokenStorage';
import { privacyDay, saveShiftPlan, loadShiftPlan, SHIFT_TIMES } from './ShiftPrivacy';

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
    await loadShiftPlan(); // B116: the saved shift applies even before (or without) the network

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
    const currentUser = JSON.parse(await AsyncStorage.getItem('user') || 'null');
    if (await getAuthToken() !== token || currentUser?.id !== userId) return false;
    const shift = json?.data;
    if (shift && shift.startTime && !shift.endTime) {
      // Server has an open shift — restore local state with server truth (ACTIVE / ON_BREAK / OVERTIME)
      const serverStatus = shift.status || 'ACTIVE';
      await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, serverStatus);
      const startMs = new Date(shift.startTime).getTime();
      await AsyncStorage.setItem(ATTENDANCE_START_TIME_KEY, startMs.toString());
      // B116: the open shift follows the copy the server kept at start; none = the fixed day.
      await saveShiftPlan(shift.shiftPlan ?? null);
      if (shift.breaks) {
        await AsyncStorage.setItem('attendance_shift_breaks', JSON.stringify(shift.breaks));
        const afternoon = privacyDay(startMs) + SHIFT_TIMES.afternoon;
        const resumed = shift.breaks.find((b: { endTime?: string }) => b.endTime && Date.parse(b.endTime) >= afternoon);
        if (resumed) {
          const confirmedAt = resumed.reason?.startsWith('PRIVACY_LUNCH|') ? Date.parse(resumed.reason.slice('PRIVACY_LUNCH|'.length)) : Date.parse(resumed.endTime);
          await AsyncStorage.setItem(`privacy_resume_${userId}_${privacyDay(startMs)}`, String(confirmedAt));
        }
      }
      if (shift.overtimeStart) {
        await AsyncStorage.setItem('attendance_shift_overtime_start', shift.overtimeStart);
      }
      console.log('[ShiftRestore] Restored shift from server, status:', serverStatus, 'startTime:', shift.startTime);
      DeviceEventEmitter.emit('shift_restored');
      return true;
    }
    if (!shift) await refreshMyShiftPlan(token);
    if (currentStatus && currentStatus !== 'NO_SHIFT' && currentStatus !== 'ENDED') {
      // Server has closed the shift (auto-cutoff at 17:30 or 22:00) — sync local to ENDED
      console.log('[ShiftRestore] Server has no open shift, syncing local state to ENDED');
      await AsyncStorage.setItem(ATTENDANCE_STATUS_KEY, 'ENDED');
      await AsyncStorage.removeItem(ATTENDANCE_START_TIME_KEY);
      await AsyncStorage.removeItem('attendance_shift_breaks');
      await AsyncStorage.removeItem('attendance_shift_overtime_start');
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
 * B116: no open shift, so the next Vào ca follows the person's assigned shift (or the fixed day when none).
 * Older servers without this route answer 404: keep what is saved. Never throws.
 */
async function refreshMyShiftPlan(token: string) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(`${API_URL}/api/v1/attendance/my-shift-plan`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) return;
    const json = await response.json();
    if (await getAuthToken() !== token) return;
    await saveShiftPlan(json?.data ?? null);
  } catch { /* keep the saved plan */ }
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
