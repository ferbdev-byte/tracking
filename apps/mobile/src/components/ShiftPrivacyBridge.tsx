import { useEffect } from 'react';
import { AppState, DeviceEventEmitter, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { canCollectLocation, enforceLocalPrivacy, privacyDay, SHIFT_TIMES } from '../services/ShiftPrivacy';
import { developerGpsPause } from '../services/DeveloperGpsPrivacy';
import { getDeveloperAccess } from '../services/DeveloperAccessState';
import * as Location from 'expo-location';
import { ensureShiftGps, isBackgroundTrackingRunning, startBackgroundTracking, stopBackgroundTracking } from '../services/BackgroundTasks';
import { startSyncInterval } from '../services/SyncService';

export default function ShiftPrivacyBridge() {
  useEffect(() => {
    let active = true, running = false, scheduled = '', lastDevRefresh = 0;
    const tick = async (refresh = false) => {
      if (!active || running) return;
      running = true;
      try {
        if (getDeveloperAccess() && Date.now() - lastDevRefresh >= 30000) {
          lastDevRefresh = Date.now();
          try { await developerGpsPause(); } catch { /* Pending local pause stays closed until server confirms. */ }
        }
        const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
        const start = Number(await AsyncStorage.getItem('attendance_shift_start_time'));
        const status = await AsyncStorage.getItem('attendance_shift_status');
        if (Platform.OS !== 'web' && user?.id && user.allowTrackingWithoutShift === true && !['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(status || '')) {
          // Theo dõi không cần ca (§5.4): bật trong 07:30–11:30 / 13:00–17:30, tắt ngoài khung. Không heartbeat (máy chủ cần ca).
          const allowed = await canCollectLocation(Date.now(), user.id), running = await isBackgroundTrackingRunning();
          if (allowed) {
            if (!running && AppState.currentState === 'active' && (await Location.getBackgroundPermissionsAsync()).status === 'granted') await startBackgroundTracking();
            startSyncInterval(user.id); // idempotent; keeps the queue draining while shiftless points are recorded
          } else if (running) await stopBackgroundTracking();
          return;
        }
        if (!user?.id || !start || !['ACTIVE', 'ON_BREAK', 'OVERTIME'].includes(status || '')) return;
        if (await enforceLocalPrivacy()) {
          await stopBackgroundTracking();
          if (active && await AsyncStorage.getItem('attendance_shift_status') !== status) DeviceEventEmitter.emit('shift_restored');
        }
        // B251 L1: every open or return to the app (refresh) and every tick while it is open, GPS comes back if the shift needs it.
        if (Platform.OS !== 'web' && AppState.currentState === 'active') await ensureShiftGps(refresh);
        const key = `${user.id}:${privacyDay(start)}`;
        // enforceLocalPrivacy above loaded the shift's hours; a shift with no break has no afternoon confirmation.
        const afternoon = SHIFT_TIMES.afternoon;
        if (SHIFT_TIMES.lunch < afternoon && scheduled !== key && Platform.OS !== 'web' && !(Date.now() >= privacyDay(start) + afternoon && await canCollectLocation())) {
          scheduled = key;
          const old = await Notifications.getAllScheduledNotificationsAsync();
          for (const item of old) if (item.content.data?.type === 'PRIVACY_RESUME') await Notifications.cancelScheduledNotificationAsync(item.identifier);
          const permission = await Notifications.getPermissionsAsync();
          if (!permission.granted || !active) return;
          for (const minutes of [0, 5, 10]) {
            const at = privacyDay(start) + afternoon + minutes * 60000;
            if (at <= Date.now()) continue;
            await Notifications.scheduleNotificationAsync({ content: { title: 'Tiếp tục làm việc chiều', body: 'Mở mục Ca làm và bấm Tiếp tục làm việc để bật lại GPS. Chưa xác nhận sẽ không được theo dõi.', data: { type: 'PRIVACY_RESUME', userId: user.id }, sound: 'default' }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: 'default' } });
          }
        }
      } catch { /* Privacy checks never start location services. */ }
      finally { running = false; }
    };
    void tick(true);
    const timer = setInterval(() => { void tick(); }, 10000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void tick(true); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, []);
  return null;
}
