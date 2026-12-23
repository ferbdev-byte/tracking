/**
 * B192d (kịch bản 11): the server refuses GPS points stamped more than 5 minutes in its future (utils/validation.ts),
 * so a phone whose clock was set forward records nothing useful and, before this, said nothing. Every answer from our
 * API carries an HTTP Date header; compare it with the phone's clock, tell the person once when the gap reaches
 * 3 minutes, keep a mark for Hôm nay, and clear it when the clock is right again. Runs in background tasks too.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLOCK_SKEW_KEY = 'clock_skew_ms';
export const CLOCK_SKEW_LIMIT_MS = 3 * 60000;

/** Phone clock minus server clock, in ms; null without a usable Date header. */
export function clockSkewMs(dateHeader: unknown, now = Date.now()): number | null {
  const server = typeof dateHeader === 'string' ? Date.parse(dateHeader) : NaN;
  return Number.isFinite(server) ? now - server : null;
}

export function clockSkewMessage(skewMs: number): string {
  const minutes = Math.floor(Math.abs(skewMs) / 60000), hours = Math.floor(minutes / 60), rest = minutes % 60;
  const gap = [hours ? `${hours} giờ` : '', rest || !hours ? `${rest} phút` : ''].filter(Boolean).join(' ');
  return `Giờ trên máy đang ${skewMs > 0 ? 'nhanh' : 'chậm'} ${gap}. Vào Cài đặt, bật Đặt giờ tự động để GPS được ghi.`;
}

/** Never throws: a failed check must not break the request it rides on. */
export async function noteServerDate(dateHeader: unknown, now = Date.now()): Promise<void> {
  try {
    const skew = clockSkewMs(dateHeader, now);
    if (skew === null) return;
    const marked = await AsyncStorage.getItem(CLOCK_SKEW_KEY);
    if (Math.abs(skew) < CLOCK_SKEW_LIMIT_MS) {
      if (marked !== null) await AsyncStorage.removeItem(CLOCK_SKEW_KEY);
      return;
    }
    await AsyncStorage.setItem(CLOCK_SKEW_KEY, String(skew));
    if (marked !== null) return; // already told; background sync runs every few seconds
    const message = clockSkewMessage(skew);
    // Loaded lazily: this module also runs in background tasks, where no dialog can be shown.
    const { Alert, AppState } = await import('react-native');
    if (AppState.currentState === 'active') { Alert.alert('Giờ trên máy bị sai', message); return; }
    const Notifications = await import('expo-notifications');
    await Notifications.scheduleNotificationAsync({ content: { title: 'Giờ trên máy bị sai', body: message, data: { type: 'CLOCK_SKEW' }, sound: 'default' }, trigger: null });
  } catch { /* the mark (if saved) still shows on Hôm nay */ }
}
