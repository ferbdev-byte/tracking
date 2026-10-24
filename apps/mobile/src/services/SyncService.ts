import { getUnsyncedLocations, markAsSynced, markAsFailed, incrementLocationRetries } from './LocationQueue';
import { getUnsyncedCheckins, markCheckinsAsSynced, markCheckinsAsFailed, incrementCheckinRetries } from './CheckinQueue';
import {
  getUnsyncedAttendances,
  markAttendancesAsSynced,
  markAttendancesAsFailed,
  incrementAttendanceRetries,
} from './AttendanceQueue';
import { syncTaskUpdates } from './TaskQueue';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EventEmitter } from 'eventemitter3';
import { cleanOldData, resetQuarantinedRecords } from './Database';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
if (!API_URL) {
  console.warn('CRITICAL ERROR: EXPO_PUBLIC_API_URL is missing!');
}

// Event emitter to notify the app when authentication expires
// Usage: authEvents.on('unauthorized', () => { navigate to Login })
export const authEvents = new EventEmitter();

let loggingOut = false;

// Global interceptor for background tasks and foreground
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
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
let syncTimerRef: ReturnType<typeof setTimeout> | null = null;
let isSyncLoopRunning = false;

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

import { getAuthToken, removeAuthToken } from './TokenStorage';

/**
 * Build axios config with Authorization header.
 * Returns null if no token is found (not logged in yet).
 */
const getAuthHeaders = async (timeoutMs: number = 15000): Promise<{ headers: Record<string, string>, timeout: number } | null> => {
  const token = await getAuthToken();
  if (!token) return null;
  return { headers: { Authorization: `Bearer ${token}`, 'ngrok-skip-browser-warning': 'true' }, timeout: timeoutMs };
};

import { stopBackgroundTracking } from './BackgroundTasks';
import { stopHeartbeatService } from './HeartbeatService';
import { disconnectSocket } from './SocketClient';

/**
 * Perform a complete logout, clearing local auth state.
 * Preserves SQLite queues to avoid data loss.
 */
export const logout = async () => {
  try {
    // 1. Stop all background tasks and connections
    await stopBackgroundTracking();
    stopHeartbeatService();
    stopSyncInterval();
    disconnectSocket();
  } catch (e) {
    console.log('[SyncService] Failed to stop background tracking on logout', e);
  }

  // 3. Clear auth state and shift status
  await removeAuthToken();
  await AsyncStorage.removeItem('user');
  await AsyncStorage.removeItem('attendance_shift_status');

  // 4. Emit event to reset navigation and stop any active components
  authEvents.emit('unauthorized');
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

export const syncAttendances = async (userId: string) => {
  try {
    const events: any[] = await getUnsyncedAttendances(userId);
    if (events.length === 0) return;

    const authConfig = await getAuthHeaders();
    if (!authConfig) return; // Not logged in, skip silently

    // Process in chronological order (already ordered by deviceTime ASC)
    const synced: string[] = [];
    for (const evt of events) {
      try {
        const endpoint =
          evt.type === 'START'
            ? `${API_URL}/api/v1/attendance/start`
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
          authConfig
        );

        // 200 = already processed (dedup), 201 = newly created
        if (response.status === 200 || response.status === 201) {
          synced.push(evt.eventId);
          resetSyncBackoff();
          if (evt.type === 'START') {
            await resetQuarantinedRecords();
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
        if (status && [400, 403, 422].includes(status)) {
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
    console.error('Failed to sync attendances:', error);
  }
};

export const syncLocations = async (userId: string) => {
  let locations: any[] = [];
  try {
    locations = await getUnsyncedLocations(userId);
    if (locations.length === 0) {
      console.log('[LOCATION SYNC] Queue empty, nothing to send.');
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

      const first = payload[0];
      const last = payload[payload.length - 1];
      console.log(`[LOCATION SYNC] count=${payload.length}, endpoint=/api/v1/location/batch`);
      console.log(`[LOCATION SYNC] oldest deviceTime=${first.deviceTime}, lat=${first.latitude}, lng=${first.longitude}`);
      if (payload.length > 1) {
        console.log(`[LOCATION SYNC] newest deviceTime=${last.deviceTime}, lat=${last.latitude}, lng=${last.longitude}`);
      }

      try {
        const response = await axios.post(
          `${API_URL}/api/v1/location/batch`,
          { locations: payload },
          authConfig
        );
        console.log(`[API] POST /api/v1/location/batch | status=${response.status} accepted=${response.data?.accepted ?? '?'}`);

        if (response.status === 200 || response.status === 201) {
          resetSyncBackoff();
          const accepted = Array.isArray(response.data?.acceptedEventIds)
            ? response.data.acceptedEventIds.filter(Boolean)
            : chunk.map((loc: any) => loc.eventId);
          if (accepted.length > 0) {
            await markAsSynced(accepted);
          }
        }
      } catch (error: any) {
        if (error?.response?.status === 401) {
          await handleUnauthorized(error);
          return;
        }

        if (error?.response?.status === 429) {
          applySyncBackoff(error);
          return; // Stop immediately to respect rate limit
        }

        if (error?.response && [400, 403, 422].includes(error.response.status)) {
          const msg = error.response.data?.error || error.response.data?.message || 'unknown';
          if (error.response.status === 403 && String(msg).includes('attendance')) {
            console.error(`[LOCATION SYNC 403] Backend rejected ${chunk.length} points: "${msg}". Quarantine with OUT_OF_SHIFT.`);
            await markAsFailed(chunk.map((loc: any) => loc.eventId), 'OUT_OF_SHIFT');
          } else {
            console.error(`[API] POST /api/v1/location/batch | status=${error.response.status} message="${msg}" → quarantine ${chunk.length} locations.`);
            await markAsFailed(chunk.map((loc: any) => loc.eventId), 'HTTP_' + error.response.status);
          }
          continue;
        }

        applySyncBackoff(error);
        console.error(`[API] POST /api/v1/location/batch | NETWORK_ERROR: ${error.message}`);
        return;
      }
    }
  } catch (error: any) {
    console.error('Failed to sync locations:', error);
  }
};

export const syncCheckins = async (userId: string) => {
  try {
    const checkins: any[] = await getUnsyncedCheckins(userId);
    if (checkins.length === 0) return;

    const authConfig = await getAuthHeaders(60000);
    if (!authConfig) return;

    const checkinsWithPhoto = checkins.filter(c => c.imageUri);
    const checkinsWithoutPhoto = checkins.filter(c => !c.imageUri);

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
        console.error('Failed to sync checkins batch:', error);
        await incrementCheckinRetries(checkinsWithoutPhoto.map(chk => chk.eventId));
      }
    }

    // 2. Process checkins with photo individually
    for (const chk of checkinsWithPhoto) {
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
        formData.append('photo', {
          uri: chk.imageUri,
          name: chk.imageUri.split('/').pop() || 'photo.jpg',
          type: 'image/jpeg'
        } as any);

        const response = await axios.post(
          `${API_URL}/api/v1/checkins`,
          formData,
          {
            headers: {
              ...authConfig.headers,
              'Content-Type': 'multipart/form-data',
            },
            timeout: 60000
          }
        );

        if (response.status === 200 || response.status === 201) {
          resetSyncBackoff();
          await markCheckinsAsSynced([chk.eventId]);
        }
      } catch (error: any) {
        const status = error?.response?.status;
        if (status === 401) {
          await handleUnauthorized(error);
          return;
        }

        if (status === 429) {
          applySyncBackoff(error);
          await incrementCheckinRetries([chk.eventId]);
          return;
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
          continue;
        }

        // 5xx or Network Error -> keep synced = 0, increment retries
        applySyncBackoff(error);
        console.error(`Failed to sync checkin ${chk.eventId}, will retry:`, error?.message);
        await incrementCheckinRetries([chk.eventId]);
      }
    }
  } catch (error: any) {
    console.error('Failed to sync checkins:', error);
  }
};

let isSyncing = false;

/** Returns true while a syncAll is in progress. Used by End Shift to wait for in-flight sync. */
export const getIsSyncing = () => isSyncing;

/**
 * Master sync — enforces event ordering to satisfy backend gating:
 *   1. Attendance STARTs (so server knows a shift is open before check-ins arrive)
 *   2. Check-ins (requires active attendance on server)
 *   3. Attendance ENDs
 *   4. Locations (non-blocking, can arrive anytime)
 */
export const syncAll = async (userId: string, force = false) => {
  if (isSyncing) {
    return;
  }
  // Enforce backoff pause unless user explicitly forces sync
  if (!force && Date.now() < nextAllowedSyncTime) {
    return;
  }

  isSyncing = true;
  console.log('[SYNC] started');
  try {
    // Phase 1: Sync START attendance events only
    await syncAttendances(userId); // internally sorted by deviceTime ASC, so STARTs come first

    // Phase 2: Sync Check-ins
    await syncCheckins(userId);

    // Phase 3: Sync Tasks
    await syncTaskUpdates(userId);

    // Phase 4: Sync remaining attendance events (END)
    await syncAttendances(userId);

    // Phase 5: Sync locations (non-blocking for business logic)
    await syncLocations(userId);

    console.log('[SYNC] success');
  } catch (error: any) {
    console.log('[SYNC] failed reason=', error?.message || error);
    applySyncBackoff(error);
  } finally {
    isSyncing = false;
  }
};
