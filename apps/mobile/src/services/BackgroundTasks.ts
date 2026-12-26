/**
 * BackgroundTasks.ts
 *
 * IMPORTANT: This file MUST be imported at the top-level entry point (index.ts or App.tsx)
 * BEFORE the app component is rendered. expo-task-manager requires task definitions to be
 * registered synchronously at module scope — not inside a component.
 *
 * Platform Notes:
 * - Android: Requires FOREGROUND_SERVICE permission. Works reliably while screen is locked.
 *   May be throttled by battery optimization (Doze mode). Users may need to whitelist the app.
 * - iOS: Background location requires "Always" permission AND background modes enabled
 *   in app.json. OS throttles delivery when in "significant change" mode. GPS may not fire
 *   at the exact interval requested.
 * - Expo Go: Background task execution is NOT guaranteed in Expo Go. A development build
 *   (expo-dev-client) is required for production-accurate background testing.
 */

import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import uuid from 'react-native-uuid';
import { getTrackingPolicy } from '../utils/trackingPolicy';
import { Platform, Alert, AppState, DeviceEventEmitter, Linking } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initDatabase, insertLocation } from './LocationQueue';
import { syncAll, syncLocationsOnly } from './SyncService';
import { ensureMigrated } from './StorageMigration';
import { appendDiagnosticLog, recordDiagnosticTaskRun } from './DiagnosticHelper';
import { keepLiveFix, liveViewerActive, LIVE_UPLOAD_GAP_MS } from './LiveViewer';
import { canCollectLocation, enforceLocalPrivacy, privacyDay, readOvertimeStart, SHIFT_HOURS, SHIFT_TIMES, trackingWindowEnd, trackingWindowOpen } from './ShiftPrivacy';

const logBgDiag = (msg: string) => {
  console.log(msg);
  appendDiagnosticLog(msg).catch(() => {});
};

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

// Google Maps-like tracking config:
// - BestForNavigation = sensor fusion (GPS + WiFi + Cell tower + IMU), same as Maps
// - 3s interval: balance between real-time feel and battery life
// - 2m threshold: avoid noise when standing still
export const LOCATION_TRACKING_TASK = 'background-location-task';
export const LOCATION_TRACKING_INTERVAL_MS = 3000;  // 3 seconds (Maps uses ~1s foreground, ~5s background)
export const LOCATION_TRACKING_DISTANCE_M = 2;      // 2 meters minimum movement
// B251 L5: the 2 m filter sends nothing while the phone is still, so the admin saw "Mất tín hiệu". A second request with no
// distance filter gets one fix every 2.5 min (expo sets the fastest interval to the interval, so never more often): a
// standing person keeps sending a real point, read as standing, not lost. Same handler, same privacy deadline.
export const GPS_STILL_TASK = 'fieldpulse-gps-still';
export const GPS_STILL_INTERVAL_MS = 150000;

let dbInitialized = false;

// Task definition MUST be at module scope (top-level), not inside any component.
try {
  const onLocations = async ({ data, error }: any) => {
  if (error) {
    console.error('[BACKGROUND GPS] Task error:', error.message);
    return;
  }

  if (!await canCollectLocation()) {
    const paused = await AsyncStorage.getItem('attendance_shift_status');
    const policy = getTrackingPolicy(Date.now());
    const reason = paused === 'ON_BREAK' ? 'SHIFT_ON_BREAK' : policy === 'ALLOWED' ? 'AFTERNOON_NOT_CONFIRMED' : `POLICY_${policy}`;
    const points = Array.isArray(data?.locations) ? data.locations : [];
    await recordDiagnosticTaskRun({ received: points.length, valid: 0, inserted: 0, dropped: points.map(() => ({ reason, timestamp: new Date().toISOString() })) }).catch(() => {});
    await enforceLocalPrivacy();
    await Location.stopLocationUpdatesAsync(LOCATION_TRACKING_TASK).catch(() => {});
    await Location.stopLocationUpdatesAsync(GPS_STILL_TASK).catch(() => {});
    return;
  }

  if (!data) {
    console.warn('[BACKGROUND GPS] Task fired with no data.');
    return;
  }

  const { locations } = data as { locations: Location.LocationObject[] };
  console.log(`[BACKGROUND GPS] Task fired. Received ${locations.length} location(s).`);

  try {
    await ensureMigrated();
  } catch (err: any) {
    console.error('[BACKGROUND GPS] Migration failed, aborting task execution.', err);
    try {
      const existingStr = await AsyncStorage.getItem('background_migration_error');
      const existing = existingStr ? JSON.parse(existingStr) : { count: 0 };
      await AsyncStorage.setItem('background_migration_error', JSON.stringify({ 
        count: existing.count + 1,
        time: new Date().toISOString(), 
        message: err?.message || 'Unknown migration error' 
      }));
    } catch (e) {
      console.error('Failed to save background migration error', e);
    }
    return;
  }

  if (!locations || locations.length === 0) return;

  const received = locations.length;
  const currentAppState = AppState.currentState;
  const droppedPoints: Array<{ reason: string; timestamp: string; accuracy?: number | null }> = [];

  // Đọc trạng thái ca hiện tại để áp dụng chính sách tracking
  let shiftStatus: string | null = null;
  try {
    shiftStatus = await AsyncStorage.getItem('attendance_shift_status');
  } catch {}

  // Nếu đang tạm rời ca (ON_BREAK), không ghi toạ độ vào SQLite
  if (shiftStatus === 'ON_BREAK') {
    logBgDiag(`[BG_RUN] received=${received}, appState=${currentAppState}, syncCalled=false (shift-on-break)`);
    for (const loc of locations) {
      const isoTime = new Date(loc.timestamp).toISOString();
      logBgDiag(`[BG_DROP] reason=SHIFT_ON_BREAK ts=${isoTime}`);
      droppedPoints.push({ reason: 'SHIFT_ON_BREAK', timestamp: isoTime, accuracy: loc.coords?.accuracy });
    }
    await recordDiagnosticTaskRun({ received, valid: 0, inserted: 0, dropped: droppedPoints });
    return;
  }

  // Ca đã đăng ký tăng ca: điểm 17:30–22:00 cùng ngày vẫn hợp lệ (quyết định §5.3).
  const overtimeStart = await readOvertimeStart();
  const latestLoc = locations[locations.length - 1];
  const latestPolicy = getTrackingPolicy(latestLoc.timestamp, shiftStatus || undefined);
  if (latestPolicy === 'AFTER_WORK' && !trackingWindowOpen(latestLoc.timestamp, overtimeStart)) {
    console.log('[BACKGROUND GPS] Outside working hours / past cutoff, forcibly stopping GPS tracking.');
    Location.stopLocationUpdatesAsync(LOCATION_TRACKING_TASK).catch(console.error);
    Location.stopLocationUpdatesAsync(GPS_STILL_TASK).catch(() => {});
  }

  // Check policy for each location and log dropped points
  const validLocations: Location.LocationObject[] = [];
  for (const loc of locations) {
    const policy = getTrackingPolicy(loc.timestamp, shiftStatus || undefined);
    if (policy === 'ALLOWED' || trackingWindowOpen(loc.timestamp, overtimeStart)) {
      validLocations.push(loc);
    } else {
      const reason = `POLICY_${policy}`;
      const isoTime = new Date(loc.timestamp).toISOString();
      logBgDiag(`[BG_DROP] reason=${reason} ts=${isoTime}`);
      droppedPoints.push({ reason, timestamp: isoTime, accuracy: loc.coords?.accuracy });
    }
  }

  if (validLocations.length === 0) {
    logBgDiag(`[BG_RUN] received=${received}, appState=${currentAppState}, syncCalled=false (policy-dropped)`);
    logBgDiag(`[BG_DIAG] received=${received}, valid=0, inserted=0`);
    await recordDiagnosticTaskRun({ received, valid: 0, inserted: 0, dropped: droppedPoints });
    return;
  }

  // Fetch userId securely from AsyncStorage to enforce ownership
  let userId: string | null = null;
  try {
    const userData = await AsyncStorage.getItem('user');
    if (userData) {
      const user = JSON.parse(userData);
      userId = user?.id || null;
    }
  } catch (err) {
    console.error('[BACKGROUND GPS] Failed to get user from storage:', err);
  }

  if (!userId) {
    console.warn('[BACKGROUND GPS] No userId found — skipping insert. User may not be logged in.');
    for (const loc of validLocations) {
      const isoTime = new Date(loc.timestamp).toISOString();
      logBgDiag(`[BG_DROP] reason=NO_USER_ID ts=${isoTime}`);
      droppedPoints.push({ reason: 'NO_USER_ID', timestamp: isoTime, accuracy: loc.coords?.accuracy });
    }
    logBgDiag(`[BG_RUN] received=${received}, appState=${currentAppState}, syncCalled=false (no-user)`);
    logBgDiag(`[BG_DIAG] received=${received}, valid=${validLocations.length}, inserted=0`);
    await recordDiagnosticTaskRun({ received, valid: validLocations.length, inserted: 0, dropped: droppedPoints });
    return;
  }

  // Lazy-init DB once per background session
  if (!dbInitialized) {
    try {
      await initDatabase();
      dbInitialized = true;
    } catch (dbError) {
      console.error('[BACKGROUND GPS] DB init error:', dbError);
      for (const loc of validLocations) {
        const isoTime = new Date(loc.timestamp).toISOString();
        logBgDiag(`[BG_DROP] reason=DB_ERROR ts=${isoTime}`);
        droppedPoints.push({ reason: 'DB_ERROR', timestamp: isoTime, accuracy: loc.coords?.accuracy });
      }
      logBgDiag(`[BG_DIAG] received=${received}, valid=${validLocations.length}, inserted=0`);
      await recordDiagnosticTaskRun({ received, valid: validLocations.length, inserted: 0, dropped: droppedPoints });
      return;
    }
  }

  let insertedCount = 0;
  for (const loc of validLocations) {
    try {
      const { latitude, longitude } = loc.coords;
      const accuracy = loc.coords.accuracy ?? 50;
      const isoTime = new Date(loc.timestamp).toISOString();

      // Skip readings with very poor accuracy (same logic as Google Maps)
      if (accuracy > 500) {
        logBgDiag(`[BG_DROP] reason=LOW_ACCURACY acc=${accuracy}m ts=${isoTime}`);
        console.log(`[BACKGROUND GPS] Skipping low-accuracy point: acc=${accuracy}m`);
        droppedPoints.push({ reason: 'LOW_ACCURACY', timestamp: isoTime, accuracy });
        continue;
      }

      // B239: a poor fix right after a good one, or an impossible jump, is dropped (not smoothed) so the live dot does not leap.
      if (!keepLiveFix({ latitude, longitude, accuracy, time: loc.timestamp })) {
        logBgDiag(`[BG_DROP] reason=UNSTABLE_FIX acc=${accuracy}m ts=${isoTime}`);
        droppedPoints.push({ reason: 'UNSTABLE_FIX', timestamp: isoTime, accuracy });
        continue;
      }

      // Store the fix as delivered: the old smoothing kept a moving bike ~25 s (~250 m) behind it (B228).
      const eventId = uuid.v4() as string;
      console.log(`[BACKGROUND GPS] raw=(${latitude.toFixed(6)},${longitude.toFixed(6)}) acc=${accuracy}m ts=${isoTime}`);

      const inserted = await insertLocation(
        eventId,
        userId,
        latitude,
        longitude,
        accuracy,
        loc.coords.speed ?? 0,
        loc.coords.heading ?? 0,
        isoTime
      );
      if (inserted !== false) insertedCount++;
    } catch (insertError) {
      console.error('[BACKGROUND GPS] Failed to insert location:', insertError);
      const isoTime = new Date(loc.timestamp).toISOString();
      logBgDiag(`[BG_DROP] reason=DB_ERROR ts=${isoTime}`);
      droppedPoints.push({ reason: 'DB_ERROR', timestamp: isoTime, accuracy: loc.coords?.accuracy });
    }
  }

  logBgDiag(`[BG_DIAG] received=${received}, valid=${validLocations.length}, inserted=${insertedCount}`);
  try {
    await recordDiagnosticTaskRun({
      received,
      valid: validLocations.length,
      inserted: insertedCount,
      dropped: droppedPoints,
    });
  } catch (diagErr) {
    console.warn('[BACKGROUND GPS] Failed to record diagnostic summary:', diagErr);
  }

  // Phase 8.4: Trigger lightweight background location sync
  // Uses syncLocationsOnly which directly pushes synced=0 points with 5s throttle (BG_SYNC_MIN_INTERVAL_MS) and bypasses heavy 5-phase syncAll
  if (userId) {
    try {
      console.log('[BACKGROUND GPS] Triggering syncLocationsOnly...');
      logBgDiag(`[BG_RUN] received=${received}, appState=${currentAppState}, syncCalled=true`);
      // B239: with an admin watching, upload every 2.5 s instead of waiting out the 5 s battery-saving gap.
      await syncLocationsOnly(userId, liveViewerActive() ? LIVE_UPLOAD_GAP_MS : undefined);
    } catch (syncError: any) {
      console.error('[BACKGROUND GPS] Background sync failed:', syncError);
      logBgDiag(`[BG_RUN] received=${received}, appState=${currentAppState}, syncCalled=true, error=${syncError?.message || syncError}`);
    }
  } else {
    logBgDiag(`[BG_RUN] received=${received}, appState=${currentAppState}, syncCalled=false (no userId)`);
  }
  };
  TaskManager.defineTask(LOCATION_TRACKING_TASK, onLocations);
  TaskManager.defineTask(GPS_STILL_TASK, onLocations);
} catch (defineError) {
  console.warn('[BACKGROUND GPS] Failed to define task (expected in Expo Go):', defineError);
}

let bgMutex = Promise.resolve();

/**
 * Start background location updates.
 * Call this when the user starts their shift.
 */
export const startBackgroundTracking = async (): Promise<boolean> => {


  let release: () => void;
  const lock = new Promise<void>(res => { release = res; });
  const previousMutex = bgMutex;
  bgMutex = previousMutex.then(() => lock);

  await previousMutex;

  try {
    if (isExpoGo) {
      console.log('[BackgroundTask] Skipping start in Expo Go (not supported).');
      return true;
    }

    const shiftStatus = await AsyncStorage.getItem('attendance_shift_status');
    if (shiftStatus === 'ON_BREAK' || !await canCollectLocation()) return false;
    const policy = getTrackingPolicy(Date.now(), shiftStatus || undefined);
    const overtimeStart = await readOvertimeStart();

    if ((policy === 'BEFORE_WORK' || policy === 'AFTER_WORK') && !trackingWindowOpen(Date.now(), overtimeStart)) {
      console.log(`[BackgroundTask] Outside working hours (${policy}), forcibly blocking GPS tracking.`);
      Alert.alert('Khung giờ làm việc', `Chỉ có thể chấm công và bật định vị trong khung giờ ${SHIFT_HOURS.gps}; ca đã đăng ký tăng ca được ghi tới ${SHIFT_HOURS.overtimeEnd}.`);
      return false;
    }

    const isAlreadyRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TRACKING_TASK)
      .catch(() => false);

    if (isAlreadyRunning && AppState.currentState !== 'active') {
      return true;
    }

    // Android requires the app to be visible when (re)starting its foreground service.
    if (Platform.OS === 'android' && AppState.currentState !== 'active') return false;

    await Location.startLocationUpdatesAsync(LOCATION_TRACKING_TASK, {
      // BestForNavigation = sensor fusion: GPS + WiFi + Cell tower (same as Google Maps)
      // Android uses FusedLocationProviderClient under the hood
      accuracy: Location.Accuracy.High,
      timeInterval: LOCATION_TRACKING_INTERVAL_MS,
      distanceInterval: LOCATION_TRACKING_DISTANCE_M,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'FieldPulse — Đang theo dõi vị trí',
        notificationBody: 'GPS đang hoạt động trong ca làm việc của bạn.',
        notificationColor: '#fa5d19',
      },
      pausesUpdatesAutomatically: false,
      // Android (plugins/withGpsPrivacyDeadline): hạn chót native = lúc khung ghi của ca được gán đóng (B251: ca không
      // nghỉ trưa chạy qua 11:30–13:00); bản native cũ chỉ đọc hạn tăng ca, kéo tới 22:00 cho ca đã đăng ký tăng ca.
      fieldPulseShiftDeadline: trackingWindowEnd(Date.now(), overtimeStart),
      ...(overtimeStart != null ? { fieldPulseOvertimeDeadline: privacyDay(overtimeStart) + SHIFT_TIMES.overtimeEnd } : {}),
    } as Location.LocationTaskOptions);
    // B251 L5: one fix every 2.5 min while still (see GPS_STILL_TASK); no notification of its own, the one above covers the app.
    await Location.startLocationUpdatesAsync(GPS_STILL_TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: GPS_STILL_INTERVAL_MS,
      distanceInterval: 0,
      pausesUpdatesAutomatically: false,
      fieldPulseShiftDeadline: trackingWindowEnd(Date.now(), overtimeStart),
      ...(overtimeStart != null ? { fieldPulseOvertimeDeadline: privacyDay(overtimeStart) + SHIFT_TIMES.overtimeEnd } : {}),
    } as Location.LocationTaskOptions).catch(err => console.warn('[BackgroundTask] Still-phone GPS not started:', err?.message || err));

    console.log('[BackgroundTask] Background tracking started.');
    return true;
  } catch (err) {
    console.error('[BackgroundTask] Failed to start background tracking:', err);
    return false;
  } finally {
    release!();
  }
};

/**
 * Stop background location updates.
 * Call this when the user ends their shift.
 */
export const stopBackgroundTracking = async (): Promise<void> => {
  let release: () => void;
  const lock = new Promise<void>(res => { release = res; });
  const previousMutex = bgMutex;
  bgMutex = previousMutex.then(() => lock);

  await previousMutex;

  try {
    if (isExpoGo) {
      console.log('[BackgroundTask] Skipping stop in Expo Go (not supported).');
      return;
    }

    // B251 L5: the still-phone request never stays on alone.
    if (await Location.hasStartedLocationUpdatesAsync(GPS_STILL_TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(GPS_STILL_TASK).catch(() => {});
    const isRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TRACKING_TASK)
      .catch(() => false);

    if (!isRunning) return;

    await Location.stopLocationUpdatesAsync(LOCATION_TRACKING_TASK);
    console.log('[BackgroundTask] Background tracking stopped.');
  } catch (err: any) {
    // If the task was already stopped by the OS or another process, ignore the error
    if (err && err.message && (err.message.includes('not registered') || err.message.includes('not found'))) {
      console.log('[BackgroundTask] Background tracking was already stopped.');
    } else {
      console.log('[BackgroundTask] Stop tracking note:', err?.message || err);
    }
  } finally {
    release!();
  }
};

/**
 * Check if background tracking is currently running.
 */
export const isBackgroundTrackingRunning = async (): Promise<boolean> => {
  try {
    if (isExpoGo) return false;
    return await Location.hasStartedLocationUpdatesAsync(LOCATION_TRACKING_TASK);
  } catch {
    return false;
  }
};

/** What keeps background GPS off during an open shift: no permission, location off on the phone, or it would not start. */
export type ShiftGpsProblem = 'permission' | 'services' | 'stopped' | null;
let shiftGpsProblem: ShiftGpsProblem = null;
export const getShiftGpsProblem = () => shiftGpsProblem;
const reportShiftGps = (problem: ShiftGpsProblem) => {
  if (problem !== shiftGpsProblem) { shiftGpsProblem = problem; DeviceEventEmitter.emit('shift_gps_problem', problem); }
  return problem;
};

/**
 * B251 L1: while the shift's GPS window is open, bring background GPS back. `refresh` (the app was opened or came back)
 * registers again even when the task looks registered: after a swipe-away the registration stays but the service is gone.
 * Break, outside the shift's hours, a paused developer, or no shift: nothing to start and nothing to report.
 */
export const ensureShiftGps = async (refresh: boolean): Promise<ShiftGpsProblem> => {
  try {
    if (isExpoGo || !await canCollectLocation()) return reportShiftGps(null);
    if (!refresh && await isBackgroundTrackingRunning()) return reportShiftGps(null);
    const [foreground, background] = await Promise.all([Location.getForegroundPermissionsAsync(), Location.getBackgroundPermissionsAsync()]);
    if (foreground.status !== 'granted' || background.status !== 'granted') return reportShiftGps('permission');
    if (!await Location.hasServicesEnabledAsync().catch(() => true)) return reportShiftGps('services');
    return reportShiftGps(await startBackgroundTracking() && await isBackgroundTrackingRunning() ? null : 'stopped');
  } catch {
    return reportShiftGps('stopped');
  }
};

/** The one button on the Hôm nay card: settings for a missing permission or location, else start GPS again. */
export const fixShiftGps = async (): Promise<ShiftGpsProblem> => {
  if (shiftGpsProblem === 'permission') { await Linking.openSettings().catch(() => {}); return shiftGpsProblem; }
  if (shiftGpsProblem === 'services') {
    await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => Linking.openSettings().catch(() => {}));
    return shiftGpsProblem;
  }
  return ensureShiftGps(true);
};

