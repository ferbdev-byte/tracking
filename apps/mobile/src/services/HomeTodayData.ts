/** Read-only loaders for Hôm nay's timeline, mini route and week strip: local SQLite + AsyncStorage, no network. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initDatabase } from './Database';
import { privacyDay } from './ShiftPrivacy';
import type { RoutePoint, TimelineInput } from '../utils/homeToday';

export interface HomeTodayData extends TimelineInput { points: RoutePoint[]; weekStarts: number[] }

export async function loadHomeToday(userId: string, now = Date.now()): Promise<HomeTodayData> {
  const db = await initDatabase();
  const day = privacyDay(now), dayIso = new Date(day).toISOString(), weekIso = new Date(day - 7 * 86400000).toISOString();
  const [attendances, checkins, points, breaksRaw, overtimeRaw] = await Promise.all([
    db.getAllAsync<{ type: string; deviceTime: string }>(`SELECT type, deviceTime FROM attendances WHERE userId = ? AND type IN ('START', 'END') AND deviceTime >= ? ORDER BY deviceTime ASC`, userId, weekIso),
    db.getAllAsync<any>('SELECT deviceTime, synced, type, locationUnavailable, latitude, longitude FROM checkins WHERE userId = ? AND deviceTime >= ? ORDER BY deviceTime ASC', userId, dayIso),
    db.getAllAsync<RoutePoint>('SELECT latitude, longitude, accuracy, deviceTime FROM locations WHERE userId = ? AND deviceTime >= ? ORDER BY deviceTime ASC LIMIT 6000', userId, dayIso),
    AsyncStorage.getItem('attendance_shift_breaks').catch(() => null),
    AsyncStorage.getItem('attendance_shift_overtime_start').catch(() => null),
  ]);
  let breaks: TimelineInput['breaks'] = [];
  try { const parsed = breaksRaw ? JSON.parse(breaksRaw) : []; breaks = Array.isArray(parsed) ? parsed : []; } catch {}
  const overtime = overtimeRaw ? Number(overtimeRaw) || Date.parse(overtimeRaw) : NaN;
  const times = (type: string) => attendances.filter(a => a.type === type).map(a => Date.parse(a.deviceTime)).filter(Number.isFinite);
  const starts = times('START');
  return { starts, ends: times('END'), breaks, checkins, overtimeStart: Number.isFinite(overtime) ? overtime : null, points, weekStarts: starts };
}
