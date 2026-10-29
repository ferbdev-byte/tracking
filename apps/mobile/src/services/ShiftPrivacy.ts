import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTrackingPolicy } from '../utils/trackingPolicy';
import { gpsLocallyPaused } from './DeveloperGpsPrivacyState';

export const privacyDay = (at = Date.now()) => Math.floor((at + 25200000) / 86400000) * 86400000 - 25200000;
export async function canCollectLocation(at = Date.now(), expectedUserId?: string | null): Promise<boolean> {
  try {
  if (getTrackingPolicy(at) !== 'ALLOWED' || getTrackingPolicy(Date.now()) !== 'ALLOWED') return false;
  const [status, start, user] = await Promise.all([AsyncStorage.getItem('attendance_shift_status'), AsyncStorage.getItem('attendance_shift_start_time'), AsyncStorage.getItem('user')]);
  if (!['ACTIVE', 'OVERTIME'].includes(status || '') || !start || !user) return false;
  const startTime = Number(start), userId = JSON.parse(user)?.id;
  if (userId && await gpsLocallyPaused(userId, at)) return false;
  if (expectedUserId !== undefined && expectedUserId !== userId) return false;
  if (!userId || !Number.isFinite(startTime) || startTime > at || privacyDay(startTime) !== privacyDay(at)) return false;
  const afternoon = privacyDay(at) + 46800000;
  if (at < afternoon || startTime >= afternoon) return true;
  const confirmed = Number(await AsyncStorage.getItem(`privacy_resume_${userId}_${privacyDay(at)}`));
  return confirmed >= afternoon && confirmed <= at;
  } catch { return false; }
}
export async function confirmAfternoonResume(userId: string) {
  if (getTrackingPolicy(Date.now()) === 'ALLOWED' && Date.now() >= privacyDay() + 46800000) {
    await AsyncStorage.setItem(`privacy_resume_${userId}_${privacyDay()}`, String(Date.now()));
    try {
      const notifications = await import('expo-notifications');
      for (const item of await notifications.getAllScheduledNotificationsAsync()) {
        if (item.content.data?.type === 'PRIVACY_RESUME' && item.content.data.userId === userId) await notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    } catch { /* Confirmation remains valid if notification cleanup fails. */ }
  }
}
export async function enforceLocalPrivacy(): Promise<boolean> {
  const [status, start] = await Promise.all([AsyncStorage.getItem('attendance_shift_status'), AsyncStorage.getItem('attendance_shift_start_time')]);
  if (!['ACTIVE', 'OVERTIME', 'ON_BREAK'].includes(status || '') || !start) return false;
  if (Date.now() >= privacyDay(Number(start)) + 63000000) {
    await AsyncStorage.setItem('attendance_shift_status', 'ENDED');
    return true;
  }
  const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
  if (getTrackingPolicy(Date.now()) === 'ALLOWED' && user?.id && await gpsLocallyPaused(user.id)) return false;
  if (!await canCollectLocation() && status !== 'ON_BREAK' && Date.now() >= privacyDay(Number(start)) + 41400000) {
    await AsyncStorage.setItem('attendance_shift_status', 'ON_BREAK');
    return true;
  }
  return status === 'ON_BREAK';
}
