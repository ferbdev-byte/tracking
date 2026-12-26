import { resetDeveloperAccess } from './DeveloperAccessState';
import { revokeCurrentServerSession } from './AccountSessions';
import { getUnsyncedLocations, markAsSynced, markAsFailed, applyLocationRetryableBackoff } from './LocationQueue';
import { getUnsyncedCheckins, markCheckinsAsSynced, markCheckinsAsFailed, incrementCheckinRetries } from './CheckinQueue';
import {
  getUnsyncedAttendances,
  markAttendancesAsSynced,
  markAttendancesAsFailed,
  incrementAttendanceRetries,
  hasPendingStartAttendance,
} from './AttendanceQueue';
import { syncTaskUpdates } from './TaskQueue';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EventEmitter } from 'eventemitter3';
import { cleanOldData, resetQuarantinedRecords } from './Database';
import { clearDiagnosticData, appendDiagnosticLog, recordDiagnosticSync } from './DiagnosticHelper';
import { offlineOutsideSiteMessage } from '../utils/siteMessage';
import { noteServerDate } from './ClockSkew';

const logSyncDiag = (msg: string, isError = false) => {
  if (isError) {
    console.error(msg);
  } else {
    console.log(msg);
  }
  appendDiagnosticLog(msg).catch(() => {});
};

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
if (!API_URL) {
  console.warn('CRITICAL ERROR: EXPO_PUBLIC_API_URL is missing!');
}

// Event emitter to notify the app when authentication expires
// Usage: authEvents.on('unauthorized', () => { navigate to Login })
export const authEvents = new EventEmitter();

let loggingOut = false;

// B192d: compare the phone's clock with our API's Date header (ClockSkew.ts); other hosts may answer from a cache.
const noteApiDate = (answer: any) => { if (String(answer?.config?.url ?? '').startsWith(API_URL + '/')) void noteServerDate(answer?.headers?.date); };

// Global interceptor for background tasks and foreground
axios.interceptors.response.use(
  (response) => { noteApiDate(response); return response; },
  async (error) => {
    noteApiDate(error.response);
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const url: string = error.config?.url ?? '';
    const authFailure = status === 401 || (status === 403 && code === 'ACCOUNT_DISABLED');

    if (authFailure && !url.includes('/auth/login') && !loggingOut) {
      loggingOut = true;
      try {
        await handleUnauthorized(error);
      } finally {
        loggingOut = false;
      }
    }
    return Promise.reject(error);
  }
);

const BASE_SYNC_INTERVAL_MS = 5000; // 5s: optimal balance for near real-time checkin without network strain
let currentBackoffMs = BASE_SYNC_INTERVAL_MS;
let nextAllowedSyncTime = 0;
export const getNextAllowedSyncTime = () => nextAllowedSyncTime;
export const __setNextAllowedSyncTimeForTest = (val: number) => {
  nextAllowedSyncTime = val;
};
let syncTimerRef: ReturnType<typeof setTimeout> | null = null;
let isSyncLoopRunning = false;

let locationRetryCooldownUntil = 0;
export const LOCATION_RETRYABLE_COOLDOWN_MS = 30000; // 30s cooldown strictly for location sending on 409
/**
 * B239: /location/batch has its own budget on the server, so its 429 pauses only location sending (Retry-After, at most
 * 60 s, else 15 s). The points stay queued; attendance and check-ins keep syncing.
 */
const applyLocationRateLimit = (error: any) => {
  const seconds = parseInt(error?.response?.headers?.['retry-after'], 10);
  locationRetryCooldownUntil = Date.now() + (seconds > 0 ? Math.min(seconds * 1000, 60000) : 15000);
};
/**
 * B250: GPS uploads have their own lock. They used to share `isSyncing` with syncAll, so while syncAll worked through
 * attendance, check-in photos and tasks (tens of seconds on a weak network) every background upload was dropped, and a
 * dropped point waited for the next fix, which never comes while the phone stands still. Now one location upload at a time
 * (syncLocations and syncLocationsOnly share this flag, so a point is never sent twice at once), and a skipped upload
 * sets a one-shot timer instead of waiting for the next fix.
 */
let locationSending = false;
let locationFlushTimer: ReturnType<typeof setTimeout> | null = null;
let locationFlushDueAt = 0;
let locationFlushEnabled = true;
const armLocationFlush = (userId: string, delayMs: number) => {
  if (!locationFlushEnabled || locationFlushTimer) return;
  const wait = Math.max(50, delayMs);
  locationFlushDueAt = Date.now() + wait;
  locationFlushTimer = setTimeout(() => {
    locationFlushTimer = null;
    locationFlushDueAt = 0;
    void syncLocationsOnly(userId).catch(() => {});
  }, wait);
  (locationFlushTimer as any)?.unref?.();
};
export const getLocationFlushDueAt = () => locationFlushDueAt;
export const __setLocationFlushEnabledForTest = (enabled: boolean) => {
  locationFlushEnabled = enabled;
  if (!enabled && locationFlushTimer) { clearTimeout(locationFlushTimer); locationFlushTimer = null; locationFlushDueAt = 0; }
};
/** Runs the armed flush now (tests drive their own clock). */
export const __fireLocationFlushForTest = async (userId: string) => {
  if (locationFlushTimer) { clearTimeout(locationFlushTimer); locationFlushTimer = null; locationFlushDueAt = 0; }
  await syncLocationsOnly(userId);
};
export const getLocationRetryCooldownUntil = () => locationRetryCooldownUntil;
export const __setLocationRetryCooldownUntilForTest = (time: number) => {
  locationRetryCooldownUntil = time;
};

let currentSyncRunId = 0;
export const getCurrentSyncRunId = () => currentSyncRunId;
export const __setCurrentSyncRunIdForTest = (val: number) => {
  currentSyncRunId = val;
};

/**
 * Handle HTTP 429 Rate Limiting or network failure with exponential backoff:
 * 5s -> 15s -> 60s (capped at 60s).
 * If 429 response contains Retry-After header, prioritizes it (capped at 60s).
 */
export const applySyncBackoff = (error?: any) => {
  const status = error?.response?.status;
  const retryAfterHeader = error?.response?.headers?.['retry-after'];

  if (status === 429 && retryAfterHeader) {
    const seconds = parseInt(retryAfterHeader, 10);
    if (!isNaN(seconds) && seconds > 0) {
      currentBackoffMs = Math.min(seconds * 1000, 60000);
      nextAllowedSyncTime = Date.now() + currentBackoffMs;
      console.warn(`[SyncService] HTTP 429 with Retry-After header: backing off for ${currentBackoffMs}ms`);
      return;
    }
  }

  // Step up: 5s -> 15s -> 60s (max 60s)
  if (currentBackoffMs < 15000) {
    currentBackoffMs = 15000;
  } else {
    currentBackoffMs = 60000;
  }
  nextAllowedSyncTime = Date.now() + currentBackoffMs;
  console.warn(`[SyncService] Backoff increased to ${currentBackoffMs}ms due to: ${status ? `HTTP ${status}` : error?.message || 'Network/Server Error'}`);
};

/**
 * Resets backoff delay immediately to base interval (5s) upon any successful sync.
 */
export const resetSyncBackoff = () => {
  if (currentBackoffMs !== BASE_SYNC_INTERVAL_MS || nextAllowedSyncTime !== 0) {
    console.log(`[SyncService] Sync successful, resetting backoff to ${BASE_SYNC_INTERVAL_MS}ms`);
    currentBackoffMs = BASE_SYNC_INTERVAL_MS;
    nextAllowedSyncTime = 0;
  }
};

export const startSyncInterval = (userId: string) => {
  if (isSyncLoopRunning) return;
  isSyncLoopRunning = true;
  console.log(`[SyncService] Starting dynamic sync interval (base: ${BASE_SYNC_INTERVAL_MS}ms)`);

  const runLoop = async () => {
    if (!isSyncLoopRunning) return;
    try {
      await syncAll(userId);
    } catch (e) { }
    finally {
      if (isSyncLoopRunning) {
        syncTimerRef = setTimeout(runLoop, currentBackoffMs);
      }
    }
  };

  syncTimerRef = setTimeout(runLoop, currentBackoffMs);
};

export const stopSyncInterval = () => {
  isSyncLoopRunning = false;
  if (syncTimerRef) {
    console.log('[SyncService] Stopping dynamic sync interval');
    clearTimeout(syncTimerRef);
    syncTimerRef = null;
  }
};

import { getAuthToken, removeAuthToken, blockAuthSession } from './TokenStorage';
import { unregisterPushNotifications } from './PushNotifications';

/**
 * Build axios config with Authorization header.
 * Returns null if no token is found (not logged in yet).
 */
const getAuthHeaders = async (timeoutMs: number = 10000): Promise<{ headers: Record<string, string>, timeout: number } | null> => {
  const token = await getAuthToken();
  if (!token) return null;
  return { headers: { Authorization: `Bearer ${token}`, 'ngrok-skip-browser-warning': 'true' }, timeout: timeoutMs };
};

import { stopBackgroundTracking } from './BackgroundTasks';
import { stopHeartbeatService } from './HeartbeatService';
import { disconnectSocket } from './SocketClient';
import { noteLiveViewer, LIVE_SYNC_MIN_INTERVAL_MS } from './LiveViewer';
import { readUploadNetwork } from './UploadNetwork';

/**
 * Perform a complete logout, clearing local auth state.
 * Preserves SQLite queues to avoid data loss.
 */
export const logout = async () => {
  const previousToken = blockAuthSession();
  stopHeartbeatService();
  stopSyncInterval();
  disconnectSocket();
  const tokenRemoval = removeAuthToken();
  const remoteRemoval = previousToken ? revokeCurrentServerSession(previousToken) : Promise.resolve(true);
  const pushCleanup = (async () => {
    const previousUser = JSON.parse(await AsyncStorage.getItem('user') || 'null');
    await unregisterPushNotifications(previousToken && previousUser?.id ? { token: previousToken, userId: previousUser.id } : undefined);
  })();
  const localCleanup = Promise.allSettled([
    AsyncStorage.removeItem('user'),
    AsyncStorage.removeItem('attendance_shift_status'),
    clearDiagnosticData(),
  ]);
  await Promise.allSettled([stopBackgroundTracking(), pushCleanup]);
  const removed = await tokenRemoval;
  const serverRevoked = await remoteRemoval;
  await localCleanup;
  authEvents.emit('unauthorized');
  if (removed !== true) {
    const { Alert } = await import('react-native');
    Alert.alert('Phiên hiện tại đã bị khóa', 'Chưa xác nhận xóa hết thông tin đăng nhập trên máy. Vui lòng thử đăng xuất lại khi bộ nhớ hoạt động bình thường trước khi giao máy cho người khác.');
  } else if (!serverRevoked) {
    const { Alert } = await import('react-native');
    Alert.alert('Đã đăng xuất trên máy', 'Chưa xác nhận thu hồi phiên trên máy chủ do mất mạng hoặc máy chủ chưa hỗ trợ. Khi có mạng, đăng nhập lại và kiểm tra Thiết bị & phiên đăng nhập để thu hồi phiên cũ.');
  }
};

/**
 * Handle a 401 response: clear session but PRESERVE all SQLite queues.
 * Queue data will be re-synced after user logs in again.
 * Prevents false logouts from Wi-Fi captive portals by verifying Content-Type.
 */
export const handleUnauthorized = async (error?: any) => {
  if (error?.response) {
    const contentType = error.response.headers?.['content-type'] || '';
    if (typeof contentType === 'string' && !contentType.includes('application/json')) {
      console.warn('[SyncService] Ignored 401 response: Likely intercepted by Wi-Fi Captive Portal.', contentType);
      return;
    }
  }
  await logout();
};

/** Tells the person their offline start landed outside the work site: a dialog when the app is open, else a notification. Never throws. */
export const tellOutsideSite = async (site: { name?: string | null; distanceMeters?: number | null }) => {
  try {
    const message = offlineOutsideSiteMessage(site);
    // Loaded lazily: this module also runs in background tasks, where no dialog can be shown.
    const { Alert, AppState } = await import('react-native');
    if (AppState.currentState === 'active') { Alert.alert('Ngoài công trình', message); return; }
    const Notifications = await import('expo-notifications');
    await Notifications.scheduleNotificationAsync({ content: { title: 'Ngoài công trình', body: message, data: { type: 'START_OUTSIDE_SITE' }, sound: 'default' }, trigger: null });
  } catch { /* the flag is already on the server; the manager still sees it */ }
};

/** B192c: the server refused an offline start that reached it outside the start window. Tell the person now (dialog if the app is open, else a notification); the saved GPS points stay on the phone. Never throws. */
export const tellStartRefused = async (serverMessage?: string | null) => {
  const message = `Lượt Vào ca lúc mất mạng chưa được máy chủ nhận. ${serverMessage || 'Cần quản lý kiểm tra yêu cầu vào ca.'} Điểm GPS đã ghi vẫn giữ trong máy.`;
  try {
    const { Alert, AppState } = await import('react-native');
    if (AppState.currentState === 'active') { Alert.alert('Chưa được vào ca', message); return; }
    const Notifications = await import('expo-notifications');
    await Notifications.scheduleNotificationAsync({ content: { title: 'Chưa được vào ca', body: message, data: { type: 'START_REFUSED' }, sound: 'default' }, trigger: null });
  } catch { /* the event is already quarantined; the person sees "chưa vào ca" on the next open */ }
};

export const syncAttendances = async (userId: string, timeoutMs = 10000) => {
  try {
    const events: any[] = await getUnsyncedAttendances(userId);
    if (events.length === 0) return;

    const authConfig = await getAuthHeaders(timeoutMs);
    if (!authConfig) return; // Not logged in, skip silently

    // Process in chronological order (already ordered by deviceTime ASC)
    const synced: string[] = [];
    for (const evt of events) {
      try {
        const endpoint =
          evt.type === 'START'
            ? `${API_URL}/api/v1/attendance/start`
            : evt.type === 'RESUME' ? `${API_URL}/api/v1/attendance/break/end`
            : `${API_URL}/api/v1/attendance/end`;

        const response = await axios.post(
          endpoint,
          {
            eventId: evt.eventId,
            userId: evt.userId,
            latitude: evt.latitude,
            longitude: evt.longitude,
            accuracy: evt.accuracy,
            deviceTime: evt.deviceTime,
          },
          {
            ...authConfig,
            timeout: timeoutMs,
          }
        );

        // 200 = already processed (dedup), 201 = newly created
        if (response.status === 200 || response.status === 201) {
          synced.push(evt.eventId);
          resetSyncBackoff();
          if (evt.type === 'START') {
            await resetQuarantinedRecords();
            // B116 GĐ2: a start queued offline gets its site check only now; only a 201 carries it.
            const site = response.data?.data?.site;
            if (site?.status === 'OUTSIDE') await tellOutsideSite(site);
          }
        }
      } catch (innerError: any) {
        const status = innerError?.response?.status;
        if (status === 401) {
          await handleUnauthorized(innerError);
          return; // Stop syncing, user must re-login
        }
        if (status === 429) {
          applySyncBackoff(innerError);
          await incrementAttendanceRetries([evt.eventId]);
          return; // Stop current batch to respect rate-limit
        }
        if (status && [400, 403, 404, 409, 422].includes(status)) {
          if (evt.type === 'START' && innerError.response?.data?.code === 'ATTENDANCE_START_WINDOW') {
            await AsyncStorage.setItem('attendance_shift_status', 'NO_SHIFT');
            await stopBackgroundTracking();
            await tellStartRefused(innerError.response.data?.error);
          }
          console.error(`[ATTENDANCE SYNC ${status}] Quarantining event ${evt.eventId}`);
          await markAttendancesAsFailed([evt.eventId], 'HTTP_' + status);
          continue;
        }
        // Transient/Network failure: backoff & stop to preserve START-before-GPS ordering
        applySyncBackoff(innerError);
        console.error(`Failed to sync attendance event ${evt.eventId}:`, innerError?.message);
        await incrementAttendanceRetries([evt.eventId]);
        break;
      }
    }

    if (synced.length > 0) {
      await markAttendancesAsSynced(synced);
    }
  } catch (error) {
    console.error('Failed to sync attendances:', { status: axios.isAxiosError(error) ? error.response?.status ?? null : null });
  }
};

const hasPendingTrackingAdmission = async (userId: string) =>
  await hasPendingStartAttendance(userId) || (await getUnsyncedAttendances(userId)).some((event: any) => event.type === 'RESUME');

export const syncLocations = async (userId: string) => {
  if (locationSending) { logSyncDiag('[SYNC_SKIP] a location upload is already running'); return; }
  locationSending = true;
  let locations: any[] = [];
  try {
    locations = await getUnsyncedLocations(userId);
    const backoffRemainingMs = Math.max(0, nextAllowedSyncTime - Date.now());
    logSyncDiag(`[SYNC_DIAG] isSyncing=${isSyncing}, unsynced=${locations.length}, backoffRemaining=${backoffRemainingMs}ms`);

    if (locations.length === 0) {
      console.log('[LOCATION SYNC] Queue empty, nothing to send.');
      try {
        await recordDiagnosticSync({
          isSyncing,
          unsyncedCount: 0,
          backoffRemainingMs,
          result: 'SUCCESS',
          error: null,
        });
      } catch {}
      return;
    }

    // Do not send locations if attendance START is still pending sync
    if (await hasPendingTrackingAdmission(userId)) {
      logSyncDiag('[SYNC_SKIP] Skip location sync: pending attendance START not synced yet');
      return;
    }

    if (Date.now() < locationRetryCooldownUntil) {
      const remainingMs = locationRetryCooldownUntil - Date.now();
      logSyncDiag(`[SYNC_SKIP] Location sending in 409 cooldown (${remainingMs}ms remaining)`);
      return;
    }

    const authConfig = await getAuthHeaders();
    if (!authConfig) {
      console.warn('[LOCATION SYNC] No auth headers, skipping sync.');
      return;
    }

    const BATCH_LIMIT = 100;
    for (let offset = 0; offset < locations.length; offset += BATCH_LIMIT) {
      const chunk = locations.slice(offset, offset + BATCH_LIMIT);
      const payload = chunk.map((loc: any) => ({
        eventId: loc.eventId,
        userId,
        latitude: loc.latitude,
        longitude: loc.longitude,
        accuracy: loc.accuracy,
        speed: loc.speed,
        heading: loc.heading,
        deviceTime: loc.deviceTime,
      }));

      console.log(`[LOCATION SYNC] count=${payload.length}, endpoint=/api/v1/location/batch`);

      try {
        const network = await readUploadNetwork();
        const response = await axios.post(
          `${API_URL}/api/v1/location/batch`,
          { locations: payload, network },
          authConfig
        );
        console.log(`[API] POST /api/v1/location/batch | status=${response.status} accepted=${response.data?.accepted ?? '?'}`);

        if (response.status === 200 || response.status === 201) {
          resetSyncBackoff();
          locationRetryCooldownUntil = 0;
          const accepted = Array.isArray(response.data?.acceptedEventIds)
            ? response.data.acceptedEventIds.filter(Boolean)
            : chunk.map((loc: any) => loc.eventId);
          if (accepted.length > 0) {
            await markAsSynced(accepted);
          }
          logSyncDiag(`[SYNC_DIAG] POST batch 200 accepted=${accepted.length}/${chunk.length}`);
          try {
            await recordDiagnosticSync({
              isSyncing,
              unsyncedCount: Math.max(0, locations.length - accepted.length),
              backoffRemainingMs: 0,
              result: 'SUCCESS',
              error: null,
            });
          } catch {}
        }
      } catch (error: any) {
        if (error?.response?.status === 401) {
          logSyncDiag(`[SYNC_ERROR] status=401 message="Unauthorized"`, true);
          try {
            await recordDiagnosticSync({
              isSyncing,
              unsyncedCount: locations.length,
              backoffRemainingMs: Math.max(0, nextAllowedSyncTime - Date.now()),
              result: 'FAILED',
              error: { status: 401, message: 'Unauthorized' },
            });
          } catch {}
          await handleUnauthorized(error);
          return;
        }

        if (error?.response?.status === 429) {
          applyLocationRateLimit(error);
          logSyncDiag(`[SYNC_ERROR] status=429 message="Rate limited" location cooldown=${locationRetryCooldownUntil - Date.now()}ms`, true);
          try {
            await recordDiagnosticSync({
              isSyncing,
              unsyncedCount: locations.length,
              backoffRemainingMs: Math.max(0, locationRetryCooldownUntil - Date.now()),
              result: 'FAILED',
              error: { status: 429, message: 'Rate limited' },
            });
          } catch {}
          return; // Stop immediately to respect rate limit
        }

        if (error?.response?.status === 409 && error.response.data?.retryable) {
          // B3: 409 retryable does NOT trigger global applySyncBackoff, isolating it from syncAll/START
          locationRetryCooldownUntil = Date.now() + LOCATION_RETRYABLE_COOLDOWN_MS;
          logSyncDiag(`[SYNC_RETRYABLE] status=409 message="${error.response.data?.message || 'No active shift'}" -> retain in queue with 30s location cooldown`, false);
          console.warn(`[LOCATION SYNC 409] Backend reported shift not active yet. Retaining ${chunk.length} locations in queue.`);
          const accepted = Array.isArray(error.response.data?.acceptedEventIds)
            ? error.response.data.acceptedEventIds.filter(Boolean)
            : [];
          if (accepted.length > 0) {
            await markAsSynced(accepted);
          }
          const retryableEventIds = chunk
            .map((loc: any) => loc.eventId)
            .filter((id: string) => !accepted.includes(id));
          if (retryableEventIds.length > 0) {
            await applyLocationRetryableBackoff(retryableEventIds);
          }
          try {
            await recordDiagnosticSync({
              isSyncing,
              unsyncedCount: locations.length - accepted.length,
              backoffRemainingMs: Math.max(0, locationRetryCooldownUntil - Date.now()),
              result: 'FAILED',
              error: { status: 409, message: 'Retryable: shift not active yet' },
            });
          } catch {}
          return;
        }

        if (error?.response && [400, 403, 422].includes(error.response.status)) {
          const msg = error.response.data?.error || error.response.data?.message || 'unknown';
          if (error.response.status === 403 && String(msg).includes('attendance')) {
            logSyncDiag(`[SYNC_ERROR] status=403 message="${msg}" → QUARANTINE OUT_OF_SHIFT count=${chunk.length}`, true);
            console.error(`[LOCATION SYNC 403] Backend rejected ${chunk.length} points: "${msg}". Quarantine with OUT_OF_SHIFT.`);
            await markAsFailed(chunk.map((loc: any) => loc.eventId), 'OUT_OF_SHIFT');
            try {
              await recordDiagnosticSync({
                isSyncing,
                unsyncedCount: Math.max(0, locations.length - chunk.length),
                backoffRemainingMs: Math.max(0, nextAllowedSyncTime - Date.now()),
                result: 'FAILED',
                error: { status: 403, message: msg, quarantinedCount: chunk.length, reason: 'OUT_OF_SHIFT' },
              });
            } catch {}
          } else {
            logSyncDiag(`[SYNC_ERROR] status=${error.response.status} message="${msg}" → quarantine ${chunk.length} locations`, true);
            console.error(`[API] POST /api/v1/location/batch | status=${error.response.status} message="${msg}" → quarantine ${chunk.length} locations.`);
            await markAsFailed(chunk.map((loc: any) => loc.eventId), 'HTTP_' + error.response.status);
            try {
              await recordDiagnosticSync({
                isSyncing,
                unsyncedCount: Math.max(0, locations.length - chunk.length),
                backoffRemainingMs: Math.max(0, nextAllowedSyncTime - Date.now()),
                result: 'FAILED',
                error: { status: error.response.status, message: msg, quarantinedCount: chunk.length, reason: 'HTTP_' + error.response.status },
              });
            } catch {}
          }
          continue;
        }

        applySyncBackoff(error);
        logSyncDiag(`[SYNC_ERROR] status=NETWORK_ERROR message="${error.message}"`, true);
        console.error(`[API] POST /api/v1/location/batch | NETWORK_ERROR: ${error.message}`);
        try {
          await recordDiagnosticSync({
            isSyncing,
            unsyncedCount: locations.length,
            backoffRemainingMs: Math.max(0, nextAllowedSyncTime - Date.now()),
            result: 'FAILED',
            error: { status: error.response?.status || 0, message: error.message },
          });
        } catch {}
        return;
      }
    }
  } catch (error: any) {
    console.error('Failed to sync locations:', { status: axios.isAxiosError(error) ? error.response?.status ?? null : null });
  } finally {
    locationSending = false;
  }
};

let lastBackgroundSyncTime = 0;
export const BG_SYNC_MIN_INTERVAL_MS = 5000; // minimum 5s between background uploads: dashboard stays near real time (a 4-point batch is ~1 KB)

/** For testing purposes to simulate background sync throttle */
export const __setLastBackgroundSyncTimeForTest = (t: number) => {
  lastBackgroundSyncTime = t;
};

/**
 * Lightweight, direct background sync:
 * - Only reads unsynced locations (synced = 0)
 * - Sends exactly one POST /location/batch request
 * - Bypasses global backoff, but enforces a 10s minimum interval between background syncs
 * - Only sends if there are pending synced = 0 locations
 * - Logs all branches to diagnostic buffer ([SYNC_DIAG], [SYNC_SKIP], [SYNC_ERROR])
 */
export const syncLocationsOnly = async (userId: string, minIntervalMs = BG_SYNC_MIN_INTERVAL_MS): Promise<void> => {
  const now = Date.now();
  const elapsedSinceLast = now - lastBackgroundSyncTime;
  if (elapsedSinceLast < minIntervalMs) {
    logSyncDiag(`[SYNC_SKIP] background sync throttled (${minIntervalMs - elapsedSinceLast}ms remaining)`);
    armLocationFlush(userId, minIntervalMs - elapsedSinceLast + 50); // B250: do not wait for the next fix
    return;
  }

  checkAndResetSyncWatchdog();

  if (locationSending) {
    logSyncDiag('[SYNC_SKIP] another location upload is running (retry in 1s)');
    armLocationFlush(userId, 1000);
    return;
  }

  locationSending = true; // taken before the first await, so two callers cannot both pass the check
  try { await uploadPendingLocations(userId); } finally { locationSending = false; }
};

const uploadPendingLocations = async (userId: string): Promise<void> => {
  let locations: any[] = [];
  try {
    locations = await getUnsyncedLocations(userId);
  } catch (dbErr: any) {
    logSyncDiag(`[SYNC_ERROR] BG sync db read failed: ${dbErr?.message || dbErr}`, true);
    return;
  }

  if (!locations || locations.length === 0) {
    logSyncDiag('[SYNC_SKIP] no pending locations (synced=0 is empty)');
    return;
  }

  const authConfig = await getAuthHeaders(10000);
  if (!authConfig) {
    logSyncDiag('[SYNC_SKIP] no auth headers (user not logged in)', true);
    return;
  }

  lastBackgroundSyncTime = Date.now();

  try {
    // Try to flush pending START attendance first before sending background locations
    if (await hasPendingTrackingAdmission(userId)) {
      checkAndResetSyncWatchdog();
      if (isSyncing) {
        // syncAll is already sending the START: wait for it (it holds isSyncing), then upload the points.
        logSyncDiag('[SYNC_SKIP] BG sync: syncAll is sending the START attendance (retry in 2s)');
        armLocationFlush(userId, 2000);
        return;
      }
      logSyncDiag('[SYNC_DIAG] BG sync: pending START attendance detected, attempting push before sending locations...');
      // Hold isSyncing only for the START push, so syncAll cannot send the same START at the same time.
      isSyncing = true;
      currentSyncRunId++;
      const startRunId = currentSyncRunId;
      syncStartedAt = Date.now();
      lastSyncHeartbeatAt = Date.now();
      try {
        await syncAttendances(userId, 10000);
      } catch {} finally {
        if (currentSyncRunId === startRunId) {
          isSyncing = false;
          syncStartedAt = 0;
          lastSyncHeartbeatAt = 0;
        }
      }
      if (await hasPendingTrackingAdmission(userId)) {
        logSyncDiag('[SYNC_SKIP] BG sync skipped: pending attendance START still not synced');
        return;
      }
    }

    if (Date.now() < locationRetryCooldownUntil) {
      const remainingMs = locationRetryCooldownUntil - Date.now();
      logSyncDiag(`[SYNC_SKIP] BG sync: location sending in 409 cooldown (${remainingMs}ms remaining)`);
      return;
    }

    const BATCH_LIMIT = 100;
    const chunk = locations.slice(0, BATCH_LIMIT);
    const payload = chunk.map((loc: any) => ({
      eventId: loc.eventId,
      userId,
      latitude: loc.latitude,
      longitude: loc.longitude,
      accuracy: loc.accuracy,
      speed: loc.speed,
      heading: loc.heading,
      deviceTime: loc.deviceTime,
    }));

    logSyncDiag(`[SYNC_DIAG] BG sync sending ${payload.length} location(s) to /location/batch`);

    try {
      const network = await readUploadNetwork();
      const response = await axios.post(
        `${API_URL}/api/v1/location/batch`,
        { locations: payload, network },
        authConfig
      );

      if (response.status === 200 || response.status === 201) {
        resetSyncBackoff();
        locationRetryCooldownUntil = 0;
        noteLiveViewer(response.data?.liveViewerMs, LIVE_SYNC_MIN_INTERVAL_MS); // B239: an admin has this employee's page open -> next fixes go out at once
        const accepted = Array.isArray(response.data?.acceptedEventIds)
          ? response.data.acceptedEventIds.filter(Boolean)
          : chunk.map((loc: any) => loc.eventId);
        if (accepted.length > 0) {
          await markAsSynced(accepted);
        }
        if (locations.length > chunk.length) armLocationFlush(userId, 1000); // a backlog (after a dead zone) drains without waiting for a fix
        logSyncDiag(`[SYNC_DIAG] BG sync 200 accepted=${accepted.length}/${chunk.length}`);
        try {
          await recordDiagnosticSync({
            isSyncing: false,
            unsyncedCount: Math.max(0, locations.length - accepted.length),
            backoffRemainingMs: 0,
            result: 'SUCCESS',
            error: null,
          });
        } catch {}
      }
    } catch (error: any) {
      if (error?.response?.status === 401) {
        logSyncDiag('[SYNC_ERROR] BG sync status=401 message="Unauthorized"', true);
        try {
          await recordDiagnosticSync({
            isSyncing: false,
            unsyncedCount: locations.length,
            backoffRemainingMs: Math.max(0, nextAllowedSyncTime - Date.now()),
            result: 'FAILED',
            error: { status: 401, message: 'Unauthorized' },
          });
        } catch {}
        await handleUnauthorized(error);
        return;
      }

      if (error?.response?.status === 429) {
        applyLocationRateLimit(error);
        logSyncDiag(`[SYNC_ERROR] BG sync status=429 message="Rate limited" location cooldown=${locationRetryCooldownUntil - Date.now()}ms`, true);
        try {
          await recordDiagnosticSync({
            isSyncing: false,
            unsyncedCount: locations.length,
            backoffRemainingMs: Math.max(0, locationRetryCooldownUntil - Date.now()),
            result: 'FAILED',
            error: { status: 429, message: 'Rate limited' },
          });
        } catch {}
        return; // Stop immediately to respect rate limit
      }

      if (error?.response?.status === 409 && error.response.data?.retryable) {
        locationRetryCooldownUntil = Date.now() + LOCATION_RETRYABLE_COOLDOWN_MS;
        logSyncDiag(`[SYNC_RETRYABLE] BG sync status=409 message="${error.response.data?.message || 'No active shift'}" -> retain in queue with 30s location cooldown`, false);
        const accepted = Array.isArray(error.response.data?.acceptedEventIds)
          ? error.response.data.acceptedEventIds.filter(Boolean)
          : [];
        if (accepted.length > 0) {
          await markAsSynced(accepted);
        }
        const retryableEventIds = chunk
          .map((loc: any) => loc.eventId)
          .filter((id: string) => !accepted.includes(id));
        if (retryableEventIds.length > 0) {
          await applyLocationRetryableBackoff(retryableEventIds);
        }
        try {
          await recordDiagnosticSync({
            isSyncing: false,
            unsyncedCount: locations.length - accepted.length,
            backoffRemainingMs: Math.max(0, locationRetryCooldownUntil - Date.now()),
            result: 'FAILED',
            error: { status: 409, message: 'Retryable: shift not active yet' },
          });
        } catch {}
        return;
      }

      if (error?.response && [400, 403, 422].includes(error.response.status)) {
        const msg = error.response.data?.error || error.response.data?.message || 'unknown';
        if (error.response.status === 403 && String(msg).includes('attendance')) {
          logSyncDiag(`[SYNC_ERROR] BG sync status=403 message="${msg}" → QUARANTINE OUT_OF_SHIFT count=${chunk.length}`, true);
          await markAsFailed(chunk.map((loc: any) => loc.eventId), 'OUT_OF_SHIFT');
          try {
            await recordDiagnosticSync({
              isSyncing: false,
              unsyncedCount: Math.max(0, locations.length - chunk.length),
              backoffRemainingMs: Math.max(0, nextAllowedSyncTime - Date.now()),
              result: 'FAILED',
              error: { status: 403, message: msg, quarantinedCount: chunk.length, reason: 'OUT_OF_SHIFT' },
            });
          } catch {}
        } else {
          logSyncDiag(`[SYNC_ERROR] BG sync status=${error.response.status} message="${msg}" → quarantine ${chunk.length} locations`, true);
          await markAsFailed(chunk.map((loc: any) => loc.eventId), 'HTTP_' + error.response.status);
          try {
            await recordDiagnosticSync({
              isSyncing: false,
              unsyncedCount: Math.max(0, locations.length - chunk.length),
              backoffRemainingMs: Math.max(0, nextAllowedSyncTime - Date.now()),
              result: 'FAILED',
              error: { status: error.response.status, message: msg, quarantinedCount: chunk.length, reason: 'HTTP_' + error.response.status },
            });
          } catch {}
        }
        return;
      }

      applySyncBackoff(error);
      logSyncDiag(`[SYNC_ERROR] BG sync status=NETWORK_ERROR message="${error.message}"`, true);
      try {
        await recordDiagnosticSync({
          isSyncing: false,
          unsyncedCount: locations.length,
          backoffRemainingMs: Math.max(0, nextAllowedSyncTime - Date.now()),
          result: 'FAILED',
          error: { status: error.response?.status || 0, message: error.message },
        });
      } catch {}
    }
  } catch (error: any) {
    logSyncDiag(`[SYNC_ERROR] BG sync unexpected error: ${error?.message || error}`, true);
  }
};

export const syncCheckins = async (userId: string) => {
  try {
    const checkins: any[] = await getUnsyncedCheckins(userId);
    if (checkins.length === 0) return;

    const authConfig = await getAuthHeaders(10000);
    if (!authConfig) return;

    // B244c: filtered after the awaits above, so a check-in the screen has just queued and started sending is skipped.
    const pending = checkins.filter(c => !checkinsSending.has(c.eventId));
    const checkinsWithPhoto = pending.filter(c => c.imageUri);
    const checkinsWithoutPhoto = pending.filter(c => !c.imageUri);

    // 1. Process batch without photo
    if (checkinsWithoutPhoto.length > 0) {
      try {
        const payload = checkinsWithoutPhoto.map(chk => {
          const isLocUnavailable = chk.locationUnavailable === 1 || chk.latitude == null || (chk.latitude === 0 && chk.longitude === 0);
          return {
            eventId: chk.eventId,
            userId,
            latitude: isLocUnavailable ? null : chk.latitude,
            longitude: isLocUnavailable ? null : chk.longitude,
            accuracy: isLocUnavailable ? null : chk.accuracy,
            deviceTime: chk.deviceTime,
            type: chk.type || 'REGULAR',
          };
        });

        const response = await axios.post(
          `${API_URL}/api/v1/checkins/batch`,
          { checkins: payload },
          authConfig
        );

        if (response.status === 200 || response.status === 201) {
          resetSyncBackoff();
          await markCheckinsAsSynced(checkinsWithoutPhoto.map(chk => chk.eventId));
        }
      } catch (error: any) {
        if (error?.response?.status === 401) {
          await handleUnauthorized(error);
          return;
        }
        const status = error?.response?.status;
        if (status === 429) {
          applySyncBackoff(error);
          await incrementCheckinRetries(checkinsWithoutPhoto.map(chk => chk.eventId));
          return;
        }
        if (status && [400, 403, 422].includes(status)) {
          const msg = error.response?.data?.error || error.response?.data?.message || 'unknown';
          if (status === 403 && String(msg).includes('shift')) {
            await markCheckinsAsFailed(checkinsWithoutPhoto.map(chk => chk.eventId), 'OUT_OF_SHIFT');
          } else {
            await markCheckinsAsFailed(checkinsWithoutPhoto.map(chk => chk.eventId), 'HTTP_' + status);
          }
          return;
        }
        applySyncBackoff(error);
        console.error('Failed to sync checkins batch:', { status: axios.isAxiosError(error) ? error.response?.status ?? null : null });
        await incrementCheckinRetries(checkinsWithoutPhoto.map(chk => chk.eventId));
      }
    }

    // 2. Process checkins with photo individually
    for (const chk of checkinsWithPhoto) {
      if ((await postCheckin(userId, chk, authConfig.headers, 10000)).stop) return;
    }
  } catch (error: any) {
    console.error('Failed to sync checkins:', { status: axios.isAxiosError(error) ? error.response?.status ?? null : null });
  }
};

/**
 * POST one queued check-in (with its photo, if any) to /checkins, then mark it synced, refused for good or due for a
 * retry. `stop` (401, 429) ends the sync pass; `refused` is the server's message for a permanent refusal.
 */
const postCheckin = async (
  userId: string,
  chk: any,
  headers: Record<string, string>,
  timeout: number,
  onUploadProgress?: (event: any) => void,
): Promise<{ status: number | string; stop?: boolean; refused?: string }> => {
  try {
    const formData = new FormData();
    formData.append('eventId', chk.eventId);
    formData.append('userId', userId);
    const isLocUnavailable = chk.locationUnavailable === 1 || chk.latitude == null || (chk.latitude === 0 && chk.longitude === 0);
    if (!isLocUnavailable) {
      formData.append('latitude', String(chk.latitude));
      formData.append('longitude', String(chk.longitude));
      if (chk.accuracy) formData.append('accuracy', String(chk.accuracy));
    }
    formData.append('deviceTime', chk.deviceTime);
    formData.append('type', chk.type || 'REGULAR');

    // Append photo
    if (chk.imageUri) {
      formData.append('photo', {
        uri: chk.imageUri,
        name: chk.imageUri.split('/').pop() || 'photo.jpg',
        type: 'image/jpeg'
      } as any);
    }

    const response = await axios.post(
      `${API_URL}/api/v1/checkins`,
      formData,
      {
        headers: {
          ...headers,
          'Content-Type': 'multipart/form-data',
        },
        timeout,
        onUploadProgress,
      }
    );

    if (response.status === 200 || response.status === 201) {
      resetSyncBackoff();
      await markCheckinsAsSynced([chk.eventId]);
    }
    return { status: response.status };
  } catch (error: any) {
    const status = error?.response?.status;
    if (status === 401) {
      await handleUnauthorized(error);
      return { status, stop: true };
    }

    if (status === 429) {
      applySyncBackoff(error);
      await incrementCheckinRetries([chk.eventId]);
      return { status, stop: true };
    }

    // 400, 413, or 403: Permanent failure due to invalid payload, size, or forbidden (e.g. outside shift).
    // Quarantine (synced = -1) without deleting image to prevent infinite loop
    if (status === 400 || status === 413 || status === 403 || status === 422) {
      const msg = error.response?.data?.error || error.response?.data?.message || 'unknown';
      if (status === 403 && String(msg).includes('shift')) {
        console.error(`Failed to sync checkin ${chk.eventId} permanently: OUT_OF_SHIFT`);
        await markCheckinsAsFailed([chk.eventId], 'OUT_OF_SHIFT');
      } else {
        console.error(`Failed to sync checkin ${chk.eventId} permanently: ${status}`);
        await markCheckinsAsFailed([chk.eventId], 'HTTP_' + status);
      }
      return { status, refused: String(msg) };
    }

    // 5xx or Network Error -> keep synced = 0, increment retries
    applySyncBackoff(error);
    console.error(`Failed to sync checkin ${chk.eventId}, will retry:`, error?.message);
    await incrementCheckinRetries([chk.eventId]);
    return { status: status ?? 'network' };
  }
};

// B244c: check-ins the Ca làm screen is sending right now; the sync pass skips them so one photo is not uploaded twice.
const checkinsSending = new Set<string>();
export const isCheckinSending = (eventId: string) => checkinsSending.has(eventId);

/**
 * B244c: the Ca làm screen queues a check-in, shows "Đã check-in" at once, then sends it here with the 60 s it used to
 * wait in front of the user. Returns the server's message if it refuses the check-in for good; any other failure leaves
 * it queued for the sync pass. Logs how long the upload and the server's answer took.
 */
export const sendCheckinNow = async (userId: string, chk: any): Promise<string | null> => {
  checkinsSending.add(chk.eventId);
  const startedAt = Date.now();
  let uploadedAt = 0, kb = 0;
  try {
    const auth = await getAuthHeaders();
    if (!auth) return null;
    // axios reports upload progress about 3 times a second, so the upload end can be read up to ~0.3 s late.
    const done = await postCheckin(userId, chk, auth.headers, 60000, event => {
      if (!uploadedAt && event?.total && event.loaded >= event.total) { uploadedAt = Date.now(); kb = Math.round(event.total / 1024); }
    });
    const answeredAt = Date.now();
    logSyncDiag(`[CHECKIN_SEND] ${uploadedAt ? `upload=${uploadedAt - startedAt}ms server=${answeredAt - uploadedAt}ms kb=${kb}` : `total=${answeredAt - startedAt}ms`} status=${done.status}`);
    return done.refused ?? null;
  } finally {
    checkinsSending.delete(chk.eventId);
  }
};

let isSyncing = false;
let syncStartedAt = 0;
let lastSyncHeartbeatAt = 0;

export const SYNC_WATCHDOG_IDLE_TIMEOUT_MS = 45000; // 45 seconds without heartbeat (idle stuck)
export const SYNC_WATCHDOG_MAX_TIMEOUT_MS = 120000;  // 120 seconds hard ceiling for an active sync run

/**
 * Update the heartbeat timestamp for an ongoing sync operation.
 * Must be called after each major phase or network request finishes.
 * Only touches heartbeat if runId matches currentSyncRunId, preventing stale calls from delaying watchdog.
 */
export const touchSyncHeartbeat = (runId?: number) => {
  if (isSyncing) {
    if (typeof runId === 'number' && runId !== currentSyncRunId) {
      logSyncDiag(`[SYNC_HEARTBEAT] Stale heartbeat from runId=${runId} ignored (current=${currentSyncRunId})`);
      return;
    }
    lastSyncHeartbeatAt = Date.now();
  }
};

/** 
 * Check and forcibly reset isSyncing if:
 * 1. No heartbeat has been touched for > 45 seconds (idle stuck).
 * 2. Total active duration exceeds 120 seconds (hard ceiling).
 */
export const checkAndResetSyncWatchdog = (): boolean => {
  if (isSyncing && syncStartedAt > 0) {
    const now = Date.now();
    const idleElapsed = now - (lastSyncHeartbeatAt || syncStartedAt);
    const totalElapsed = now - syncStartedAt;

    const isIdleStuck = idleElapsed > SYNC_WATCHDOG_IDLE_TIMEOUT_MS;
    const isHardLimitExceeded = totalElapsed > SYNC_WATCHDOG_MAX_TIMEOUT_MS;

    if (isIdleStuck || isHardLimitExceeded) {
      const reason = isHardLimitExceeded
        ? `hard ceiling reached (${totalElapsed}ms > 120s)`
        : `idle without heartbeat (${idleElapsed}ms > 45s)`;
      logSyncDiag(`[SYNC_WATCHDOG] isSyncing was stuck: ${reason}, forcibly resetting`, true);
      isSyncing = false;
      currentSyncRunId++; // invalidate previous run ownership
      syncStartedAt = 0;
      lastSyncHeartbeatAt = 0;
      return true;
    }
  }
  return false;
};

/** Returns true while a syncAll is in progress. Used by End Shift to wait for in-flight sync. */
export const getIsSyncing = () => {
  checkAndResetSyncWatchdog();
  return isSyncing;
};

export const getSyncStartedAt = () => syncStartedAt;
export const getLastSyncHeartbeatAt = () => lastSyncHeartbeatAt;

/** For testing purposes to simulate a hung sync or test heartbeat transitions */
export const __setSyncingForTest = (
  val: boolean, 
  startedAt: number = Date.now(),
  heartbeatAt: number = Date.now(),
  runId?: number
) => {
  isSyncing = val;
  syncStartedAt = val ? startedAt : 0;
  lastSyncHeartbeatAt = val ? heartbeatAt : 0;
  if (typeof runId === 'number') {
    currentSyncRunId = runId;
  }
};

/**
 * Master sync — enforces event ordering to satisfy backend gating:
 *   1. Attendance STARTs (so server knows a shift is open before check-ins arrive)
 *   2. Check-ins (requires active attendance on server)
 *   3. Attendance ENDs
 *   4. Locations (non-blocking, can arrive anytime)
 */
export const syncAll = async (userId: string, force = false) => {
  checkAndResetSyncWatchdog();

  if (isSyncing) {
    logSyncDiag('[SYNC_SKIP] isSyncing=true (dropped concurrent syncAll)');
    return;
  }
  // Enforce backoff pause unless user explicitly forces sync
  if (!force && Date.now() < nextAllowedSyncTime) {
    logSyncDiag(`[SYNC_SKIP] backoff active (${nextAllowedSyncTime - Date.now()}ms remaining)`);
    return;
  }

  isSyncing = true;
  currentSyncRunId++;
  const runId = currentSyncRunId;
  syncStartedAt = Date.now();
  lastSyncHeartbeatAt = Date.now();
  console.log(`[SYNC] started (runId=${runId})`);
  try {
    // Phase 1: Sync START attendance events only
    await syncAttendances(userId); // internally sorted by deviceTime ASC, so STARTs come first
    touchSyncHeartbeat(runId);

    // Phase 2: Sync Check-ins
    await syncCheckins(userId);
    touchSyncHeartbeat(runId);

    // Phase 3: Sync Tasks
    await syncTaskUpdates(userId);
    touchSyncHeartbeat(runId);

    // Phase 4: Sync remaining attendance events (END)
    await syncAttendances(userId);
    touchSyncHeartbeat(runId);

    // Phase 5: Sync locations (non-blocking for business logic)
    await syncLocations(userId);
    touchSyncHeartbeat(runId);

    console.log('[SYNC] success');
  } catch (error: any) {
    console.log('[SYNC] failed reason=', error?.message || error);
    applySyncBackoff(error);
  } finally {
    if (currentSyncRunId === runId) {
      isSyncing = false;
      syncStartedAt = 0;
      lastSyncHeartbeatAt = 0;
    } else {
      console.warn(`[SYNC] Stale syncAll runId=${runId} completed; active lock preserved for runId=${currentSyncRunId}`);
    }
  }
};
