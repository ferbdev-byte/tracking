const Module = require('module');
const originalRequire = Module.prototype.require;

let mockLocations: any[] = [];
let networkCalls: any[] = [];
let syncedEventIds: string[] = [];
let shouldFailStart = false;
let startFailStatus = 500;

let shouldReturn409ForBatch = false;
let batch409AcceptedEventIds: string[] = [];
let batchLiveViewerMs: number | undefined; // B239: the server's "an admin is watching" answer
let batchNetworkDown = false; // B192 kb06: no response at all, like a phone with wifi and 4G off
let batchRateLimited = false; // B239: the server's location budget is used up (429)

// tsx (esbuild) makes a module's exports read-only getters, so the queues below are writable copies served to SyncService by name.
const writable: Record<string, any> = {};
Module.prototype.require = function(id: string) {
  if (String(id).startsWith('.') && writable[String(id).split('/').pop()!]) return writable[String(id).split('/').pop()!];
  if (id === '@react-native-async-storage/async-storage') {
    return {
      getItem: async (k: string) => {
        if (k === 'user') return JSON.stringify({ id: 'test-user-id' });
        if (k === 'auth_token') return 'mock-jwt-token';
        return null;
      },
      setItem: async () => {},
      removeItem: async () => {},
      multiRemove: async () => {},
    };
  }
  if (id === 'expo-sqlite') {
    return {
      openDatabaseAsync: async () => ({
        execAsync: async () => {},
        getAllAsync: async () => [],
        runAsync: async () => {},
      })
    };
  }
  if (id === 'expo-file-system' || id === 'expo-file-system/legacy') {
    return {
      getInfoAsync: async () => ({ exists: true }),
      deleteAsync: async () => {},
    };
  }
  if (id === 'expo-constants') {
    return {
      __esModule: true,
      default: { executionEnvironment: 'bare' },
      ExecutionEnvironment: { StoreClient: 'storeClient', Bare: 'bare', Standalone: 'standalone' }
    };
  }
  if (id === 'expo-location') {
    return {
      hasStartedLocationUpdatesAsync: async () => false,
      startLocationUpdatesAsync: async () => {},
      stopLocationUpdatesAsync: async () => {},
      Accuracy: { High: 4, Balanced: 3 }
    };
  }
  if (id === 'expo-task-manager') {
    return { defineTask: () => {} };
  }
  if (id === '@react-native-community/netinfo') {
    return {
      __esModule: true,
      default: {
        fetch: async () => ({ isConnected: true, isInternetReachable: true }),
        addEventListener: () => () => {},
      }
    };
  }
  if (id === 'react-native') {
    return {
      Platform: { OS: 'android', select: (o: any) => o.android ?? o.default },
      AppState: { currentState: 'background', addEventListener: () => ({ remove() {} }) },
      Alert: { alert: () => {} },
      Share: { share: async () => {} },
      NativeModules: { RNCNetInfo: {} },
    };
  }

  if (id === 'expo-secure-store') return { isAvailableAsync: async () => true, getItemAsync: async () => 'mock-jwt-token', setItemAsync: async () => {}, deleteItemAsync: async () => {} };
  // Own keys, not a Proxy: `import * as Notifications` copies only the module's own keys.
  if (id === 'expo-notifications') return { AndroidImportance: {}, AndroidNotificationVisibility: {}, SchedulableTriggerInputTypes: {}, ...Object.fromEntries(['setNotificationHandler', 'setNotificationChannelAsync', 'getPermissionsAsync', 'requestPermissionsAsync', 'getExpoPushTokenAsync', 'dismissAllNotificationsAsync', 'getAllScheduledNotificationsAsync', 'cancelScheduledNotificationAsync', 'clearLastNotificationResponseAsync', 'scheduleNotificationAsync'].map(k => [k, async () => undefined])) };
  if (id === 'axios') {
    return {
      interceptors: { request: { use: () => 0 }, response: { use: () => 0 } },
      post: async (url: string, data: any, config: any) => {
        networkCalls.push({ url, data, config });
        if (url.includes('/api/v1/attendance/start')) {
          if (shouldFailStart) {
            const err: any = new Error('Start failed');
            err.response = { status: startFailStatus, data: { message: 'Start failed', error: 'Forbidden' } };
            throw err;
          }
          return { status: 201, data: { success: true } };
        }
        if (url.includes('/api/v1/location/batch')) {
          if (batchRateLimited) {
            const err: any = new Error('Request failed with status code 429');
            err.response = { status: 429, headers: { 'retry-after': '20' }, data: { error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' } };
            throw err;
          }
          if (batchNetworkDown) {
            const err: any = new Error('Network Error');
            err.code = 'ERR_NETWORK';
            throw err;
          }
          if (shouldReturn409ForBatch) {
            const err: any = new Error('Request failed with status code 409');
            err.response = {
              status: 409,
              data: {
                success: false,
                error: 'NO_ACTIVE_SHIFT',
                message: 'No active attendance shift found for user',
                retryable: true,
                acceptedEventIds: batch409AcceptedEventIds,
              }
            };
            throw err;
          }
        }
        return { status: 200, data: { accepted: data.locations?.length, acceptedEventIds: data.locations?.map((l: any) => l.eventId), liveViewerMs: batchLiveViewerMs } };
      },
      put: async () => ({ status: 200, data: {} }),
      get: async () => ({ status: 200, data: [] }),
    };
  }
  return originalRequire.apply(this, arguments);
};

const writableCopy = (rel: string) => (writable[rel.split('/').pop()!] = { ...require(rel) });

// Mock LocationQueue
const LocationQueue = writableCopy('../src/services/LocationQueue');
LocationQueue.getUnsyncedLocations = async (userId: string) => {
  return mockLocations.filter(l => {
    if (l.userId !== userId || l.synced !== 0) return false;
    if (l.nextRetryAt && Date.now() < new Date(l.nextRetryAt).getTime()) return false;
    return true;
  });
};
LocationQueue.markAsSynced = async (eventIds: string[]) => {
  syncedEventIds.push(...eventIds);
  for (const loc of mockLocations) {
    if (eventIds.includes(loc.eventId)) {
      loc.synced = 1;
    }
  }
};
LocationQueue.applyLocationRetryableBackoff = async (eventIds: string[]) => {
  for (const loc of mockLocations) {
    if (eventIds.includes(loc.eventId)) {
      loc.firstErrorAt = loc.firstErrorAt || new Date().toISOString();
      const mins = 1;
      loc.nextRetryAt = new Date(Date.now() + mins * 60000).toISOString();
    }
  }
};
LocationQueue.incrementLocationRetries = LocationQueue.applyLocationRetryableBackoff;

const Database = writableCopy('../src/services/Database');
Database.resetQuarantinedRecords = async () => {
  for (const loc of mockLocations) {
    if (loc.synced === 0 && loc.nextRetryAt) {
      loc.nextRetryAt = null;
    }
  }
};

// Mock AttendanceQueue
let mockAttendances: any[] = [];
const AttendanceQueue = writableCopy('../src/services/AttendanceQueue');
AttendanceQueue.getUnsyncedAttendances = async (userId: string) => {
  return mockAttendances.filter(a => a.userId === userId && a.synced === 0);
};
AttendanceQueue.hasPendingStartAttendance = async (userId: string) => {
  return mockAttendances.some(a => a.userId === userId && a.synced === 0 && a.type === 'START');
};
AttendanceQueue.markAttendancesAsSynced = async (eventIds: string[]) => {
  for (const att of mockAttendances) {
    if (eventIds.includes(att.eventId)) {
      att.synced = 1;
    }
  }
};
AttendanceQueue.markAttendancesAsFailed = async (eventIds: string[], reason: string) => {
  for (const att of mockAttendances) {
    if (eventIds.includes(att.eventId)) {
      att.synced = -1;
      att.quarantineReason = reason;
    }
  }
};

const {
  syncLocationsOnly,
  syncLocations,
  syncAll,
  getIsSyncing,
  getNextAllowedSyncTime,
  __setNextAllowedSyncTimeForTest,
  getLocationRetryCooldownUntil,
  __setLocationRetryCooldownUntilForTest,
  __setLastBackgroundSyncTimeForTest,
  __setSyncingForTest,
  getCurrentSyncRunId,
  checkAndResetSyncWatchdog,
  __setCurrentSyncRunIdForTest,
  touchSyncHeartbeat,
  getLastSyncHeartbeatAt,
  __setLocationFlushEnabledForTest,
  __fireLocationFlushForTest,
  getLocationFlushDueAt,
} = require('../src/services/SyncService');

async function runTests() {
  __setLocationFlushEnabledForTest(false); // B250: the one-shot flush timer is driven by hand in Case 19 only
  console.log('=== TEST: syncLocationsOnly ===');

  // Case 1: No pending locations
  mockLocations = [];
  networkCalls = [];
  syncedEventIds = [];
  __setLastBackgroundSyncTimeForTest(0); // reset throttle
  __setSyncingForTest(false);

  await syncLocationsOnly('user1');
  if (networkCalls.length !== 0) {
    throw new Error('Case 1 failed: Should not send HTTP request when no locations pending');
  }
  console.log('✅ Case 1: Skips when no pending locations');

  // Case 2: Has pending locations -> sends POST /location/batch and marks synced
  mockLocations = [
    {
      eventId: 'evt-1',
      userId: 'user1',
      latitude: 10.77,
      longitude: 106.69,
      accuracy: 5,
      speed: 0,
      heading: 0,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  networkCalls = [];
  syncedEventIds = [];
  __setLastBackgroundSyncTimeForTest(0);

  await syncLocationsOnly('user1');
  if (networkCalls.length !== 1) {
    throw new Error('Case 2 failed: Expected 1 network call, got ' + networkCalls.length);
  }
  if (!networkCalls[0].url.includes('/api/v1/location/batch')) {
    throw new Error('Case 2 failed: URL is not /api/v1/location/batch');
  }
  if (!syncedEventIds.includes('evt-1')) {
    throw new Error('Case 2 failed: evt-1 was not marked as synced');
  }
  if (getIsSyncing() !== false) {
    throw new Error('Case 2 failed: isSyncing should be false after execution');
  }
  console.log('✅ Case 2: Successfully sends pending locations and marks synced');

  // Case 3: 10s Throttle test
  // Calling immediately again should be throttled
  mockLocations = [
    {
      eventId: 'evt-2',
      userId: 'user1',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      speed: 0,
      heading: 0,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  networkCalls = [];
  await syncLocationsOnly('user1');
  if (networkCalls.length !== 0) {
    throw new Error('Case 3 failed: Immediate subsequent call should be throttled (< 5s)');
  }
  console.log('✅ Case 3: Throttle blocks subsequent call within 5s');

  // Case 4: After throttle expires (simulate 6s elapsed)
  __setLastBackgroundSyncTimeForTest(Date.now() - 6000);
  await syncLocationsOnly('user1');
  if ((networkCalls.length as number) !== 1) {
    throw new Error('Case 4 failed: Should allow sync after 5s elapsed');
  }
  if (!syncedEventIds.includes('evt-2')) {
    throw new Error('Case 4 failed: evt-2 was not marked as synced');
  }
  console.log('✅ Case 4: Allows sync after 5s throttle expires');

  // Case 4b (B239): nobody watching keeps the 5 s gap; with a viewer the gap is 1 s, and the answer's liveViewerMs turns the mode on
  const { liveViewerActive, LIVE_SYNC_MIN_INTERVAL_MS, resetLiveViewerForTest } = require('../src/services/LiveViewer');
  mockLocations = [{ eventId: 'evt-live', userId: 'user1', latitude: 10.78, longitude: 106.70, accuracy: 5, speed: 3, heading: 90, deviceTime: new Date().toISOString(), synced: 0 }];
  networkCalls = [];
  __setLastBackgroundSyncTimeForTest(Date.now() - 1500);
  await syncLocationsOnly('user1');
  if (networkCalls.length !== 0) throw new Error('Case 4b failed: without a viewer the 5 s gap must still hold');
  if (liveViewerActive()) throw new Error('Case 4b failed: viewer mode must be off before the server says so');
  batchLiveViewerMs = 120000;
  await syncLocationsOnly('user1', LIVE_SYNC_MIN_INTERVAL_MS);
  if ((networkCalls.length as number) !== 1) throw new Error('Case 4b failed: with a viewer the fix must go out after 1 s');
  if (networkCalls[0].data.locations[0].speed !== 3 || networkCalls[0].data.locations[0].heading !== 90) throw new Error('Case 4b failed: speed and heading must be sent');
  if (!liveViewerActive()) throw new Error('Case 4b failed: liveViewerMs in the answer must turn viewer mode on');
  batchLiveViewerMs = undefined; resetLiveViewerForTest();
  console.log('✅ Case 4b: viewer mode sends after 1 s and is switched on by the batch answer');

  // Case 5: When attendance START is pending (synced=0) and network push fails -> skip locations
  mockLocations = [
    {
      eventId: 'loc-with-pending-start',
      userId: 'user1',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      speed: 0,
      heading: 0,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  mockAttendances = [
    {
      eventId: 'att-start-1',
      userId: 'user1',
      type: 'START',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  networkCalls = [];
  shouldFailStart = true;
  startFailStatus = 500;
  __setLastBackgroundSyncTimeForTest(0);

  await syncLocationsOnly('user1');
  const locBatchCallsCase5 = networkCalls.filter(c => c.url.includes('/api/v1/location/batch'));
  if (locBatchCallsCase5.length > 0) {
    throw new Error('Case 5 failed: Should not send locations when START attendance failed to sync');
  }
  if (mockLocations[0].synced !== 0) {
    throw new Error('Case 5 failed: Location should remain synced=0');
  }
  console.log('✅ Case 5: Background sync skips sending locations when pending START fails to sync');

  // Case 6: When attendance START push succeeds -> flushes START then sends locations
  networkCalls = [];
  shouldFailStart = false;
  __setLastBackgroundSyncTimeForTest(0);

  await syncLocationsOnly('user1');
  const startCallsCase6 = networkCalls.filter(c => c.url.includes('/api/v1/attendance/start'));
  const locBatchCallsCase6 = networkCalls.filter(c => c.url.includes('/api/v1/location/batch'));
  if (startCallsCase6.length === 0) {
    throw new Error('Case 6 failed: Expected START attendance to be pushed before locations');
  }
  if (locBatchCallsCase6.length === 0) {
    throw new Error('Case 6 failed: Expected locations to be pushed after START succeeds');
  }
  if (mockLocations[0].synced !== 1) {
    throw new Error('Case 6 failed: Location should be marked synced=1 after push');
  }
  console.log('✅ Case 6: Successfully flushes pending START before sending locations');

  // Case 7: When START is permanently failed / quarantined (synced=-1) -> does NOT block location sync
  mockLocations = [
    {
      eventId: 'loc-with-quarantined-start',
      userId: 'user1',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      speed: 0,
      heading: 0,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  mockAttendances = [
    {
      eventId: 'att-start-quarantined',
      userId: 'user1',
      type: 'START',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      deviceTime: new Date().toISOString(),
      synced: -1, // Quarantined
      quarantineReason: 'HTTP_403',
    },
  ];
  networkCalls = [];
  __setLastBackgroundSyncTimeForTest(0);

  await syncLocationsOnly('user1');
  const locBatchCallsCase7 = networkCalls.filter(c => c.url.includes('/api/v1/location/batch'));
  if (locBatchCallsCase7.length === 0) {
    throw new Error('Case 7 failed: Quarantined START should NOT block location sync');
  }
  if (mockLocations[0].synced !== 1) {
    throw new Error('Case 7 failed: Location should be marked synced=1');
  }
  console.log('✅ Case 7: Quarantined START (synced=-1) does NOT block location sync');

  // Case 8: Foreground syncLocations skips sending when START is pending
  mockLocations = [
    {
      eventId: 'loc-foreground-pending-start',
      userId: 'user1',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      speed: 0,
      heading: 0,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  mockAttendances = [
    {
      eventId: 'att-start-fg',
      userId: 'user1',
      type: 'START',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  networkCalls = [];

  await syncLocations('user1');
  const locBatchCallsCase8 = networkCalls.filter(c => c.url.includes('/api/v1/location/batch'));
  if (locBatchCallsCase8.length > 0) {
    throw new Error('Case 8 failed: Foreground syncLocations should skip when START is pending');
  }
  console.log('✅ Case 8: Foreground syncLocations skips when attendance START is pending');

  // Case 9: 409 retryable response with break points in acceptedEventIds
  mockAttendances = []; // No pending START
  mockLocations = [
    {
      eventId: 'loc-inside-break-accepted',
      userId: 'user1',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      speed: 0,
      heading: 0,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
    {
      eventId: 'loc-retryable-no-shift',
      userId: 'user1',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      speed: 0,
      heading: 0,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  networkCalls = [];
  syncedEventIds = [];
  shouldReturn409ForBatch = true;
  batch409AcceptedEventIds = ['loc-inside-break-accepted'];
  __setLastBackgroundSyncTimeForTest(0);
  __setLocationRetryCooldownUntilForTest(0);
  __setNextAllowedSyncTimeForTest(0);

  await syncLocationsOnly('user1');

  // Verify break point is marked synced=1
  const breakLoc = mockLocations.find(l => l.eventId === 'loc-inside-break-accepted');
  const retryLoc = mockLocations.find(l => l.eventId === 'loc-retryable-no-shift');
  if (breakLoc?.synced !== 1) {
    throw new Error('Case 9 failed: Break point in acceptedEventIds should be marked synced=1');
  }
  if (retryLoc?.synced !== 0) {
    throw new Error('Case 9 failed: Retryable point without shift should remain synced=0');
  }
  // Verify nextAllowedSyncTime was NOT changed (no global syncAll backoff)
  if (getNextAllowedSyncTime() !== 0) {
    throw new Error('Case 9 failed: 409 should NOT change global nextAllowedSyncTime');
  }
  // Verify location cooldown was set
  const cooldownUntil = getLocationRetryCooldownUntil();
  if (cooldownUntil <= Date.now()) {
    throw new Error('Case 9 failed: 409 should set locationRetryCooldownUntil to future (+30s)');
  }
  console.log('✅ Case 9: 409 marks break point synced=1, leaves retryable at synced=0, and isolates global backoff');

  // Case 10: Location cooldown blocks subsequent location sending
  // Bổ sung điểm retryable MỚI (chưa có backoff) để đảm bảo không bị skip vì 'no pending locations'
  mockLocations.push({
    eventId: 'loc-new-during-cooldown',
    userId: 'user1',
    latitude: 10.78,
    longitude: 106.70,
    accuracy: 5,
    speed: 0,
    heading: 0,
    deviceTime: new Date().toISOString(),
    synced: 0,
    nextRetryAt: null,
  });

  networkCalls = [];
  __setLastBackgroundSyncTimeForTest(0);

  const originalConsoleLog = console.log;
  let cooldownBranchEntered = false;
  console.log = (...args: any[]) => {
    const msg = args.join(' ');
    if (msg.includes('location sending in 409 cooldown')) {
      cooldownBranchEntered = true;
    }
    originalConsoleLog(...args);
  };

  try {
    await syncLocationsOnly('user1');
  } finally {
    console.log = originalConsoleLog;
  }

  if (networkCalls.length !== 0) {
    throw new Error('Case 10 failed: Location cooldown should block sending locations');
  }
  if (!cooldownBranchEntered) {
    throw new Error('Case 10 failed: Expected to enter 409 cooldown branch, but did not');
  }
  console.log('✅ Case 10: Location cooldown actively blocks sending locations within 30s');

  // Case 11: 409 cooldown does NOT block syncAll / START attendance
  networkCalls = [];
  mockAttendances = [
    {
      eventId: 'att-start-while-loc-cooldown',
      userId: 'user1',
      type: 'START',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      deviceTime: new Date().toISOString(),
      synced: 0,
    },
  ];
  shouldFailStart = false;
  await syncAll('user1');
  const startCallsCase11 = networkCalls.filter(c => c.url.includes('/api/v1/attendance/start'));
  if (startCallsCase11.length === 0) {
    throw new Error('Case 11 failed: syncAll should NOT be blocked by 409 location cooldown');
  }
  const attStartCase11 = mockAttendances.find(a => a.eventId === 'att-start-while-loc-cooldown');
  if (attStartCase11?.synced !== 1) {
    throw new Error('Case 11 failed: START attendance should be synced successfully during location cooldown');
  }
  console.log('✅ Case 11: syncAll and START attendance are NOT blocked by location 409 cooldown');

  // Case 12: Sync running for 60s with active heartbeat is NOT reset by watchdog
  const now = Date.now();
  // Started 60s ago, but heartbeat was updated 10s ago
  __setSyncingForTest(true, now - 60000, now - 10000);
  if (getIsSyncing() !== true) {
    throw new Error('Case 12 failed: 60s sync with fresh heartbeat should NOT be reset by watchdog');
  }
  console.log('✅ Case 12: Sync running for 60s with active heartbeat is NOT reset');

  // Case 13: Sync idle for 50s without heartbeat (>45s) IS forcibly reset by watchdog
  __setSyncingForTest(true, now - 50000, now - 50000);
  if (getIsSyncing() !== false) {
    throw new Error('Case 13 failed: Sync idle for 50s without heartbeat should be reset');
  }
  console.log('✅ Case 13: Sync idle for 50s without heartbeat is forcibly reset by watchdog');

  // Case 14 (B250): a running syncAll no longer swallows the GPS upload; two syncAll still never run together
  networkCalls = [];
  mockLocations = [{ eventId: 'evt-14', userId: 'user1', latitude: 10.77, longitude: 106.69, accuracy: 5, speed: 0, heading: 0, deviceTime: new Date().toISOString(), synced: 0 }];
  __setLastBackgroundSyncTimeForTest(0);
  __setLocationRetryCooldownUntilForTest(0);
  shouldReturn409ForBatch = false; // left on by Case 9
  __setSyncingForTest(true, Date.now(), Date.now()); // Simulating an in-flight syncAll (slow check-in photo, tasks...)

  await syncLocationsOnly('user1');
  if (networkCalls.filter(c => c.url.includes('/api/v1/location/batch')).length !== 1 || mockLocations[0].synced !== 1) {
    throw new Error('Case 14 failed: the GPS upload must go out while syncAll is running: ' + JSON.stringify({ calls: networkCalls.map(c => c.url), loc: mockLocations.map(l => [l.eventId, l.synced, l.nextRetryAt]), att: mockAttendances.map(a => [a.eventId, a.type, a.synced]) }));
  }

  networkCalls = [];
  await syncAll('user1');
  if (networkCalls.length !== 0) {
    throw new Error('Case 14 failed: syncAll should be dropped when isSyncing=true');
  }
  __setSyncingForTest(false);
  console.log('✅ Case 14: a running syncAll does not block the GPS upload; two syncAll still never overlap');

  // Case 15: Watchdog resets stale sync, stale sync finally block does NOT release new run lock
  __setCurrentSyncRunIdForTest(10);
  __setSyncingForTest(true, Date.now() - 50000, Date.now() - 50000, 10);
  const oldRunId = getCurrentSyncRunId();

  // Watchdog fires and forcibly resets stuck sync (advances runId)
  const didReset = checkAndResetSyncWatchdog();
  if (!didReset || getIsSyncing() !== false) {
    throw new Error('Case 15 failed: Watchdog should have reset stuck sync');
  }
  const resetRunId = getCurrentSyncRunId();
  if (resetRunId <= oldRunId) {
    throw new Error('Case 15 failed: Watchdog should increment runId on reset');
  }

  // New sync acquires lock (runId = resetRunId + 1)
  __setSyncingForTest(true, Date.now(), Date.now(), resetRunId + 1);
  const activeRunId = getCurrentSyncRunId();

  // Stale run finishes late and enters finally block
  if (getCurrentSyncRunId() === oldRunId) {
    __setSyncingForTest(false);
  }

  // Verify the active lock is still held by the new run
  if (getIsSyncing() !== true || getCurrentSyncRunId() !== activeRunId) {
    throw new Error('Case 15 failed: Stale run improperly released active lock of new run');
  }
  __setSyncingForTest(false);
  console.log('✅ Case 15: Watchdog reset runId protection: Stale sync run finishing late cannot release active lock of new sync run');

  // Case 15b: Stale run calling touchSyncHeartbeat with stale runId does NOT delay watchdog for new run
  const nowCase15b = Date.now();
  __setCurrentSyncRunIdForTest(20);
  __setSyncingForTest(true, nowCase15b - 50000, nowCase15b - 50000, 20);

  // Stale run with runId=19 calls touchSyncHeartbeat
  touchSyncHeartbeat(19);

  // Heartbeat of new run should NOT be refreshed
  if (getLastSyncHeartbeatAt() > nowCase15b - 45000) {
    throw new Error('Case 15b failed: Stale touchSyncHeartbeat updated heartbeat of new run!');
  }

  // Watchdog correctly triggers idle reset because stale touch was ignored
  const didResetIdleCase15b = checkAndResetSyncWatchdog();
  if (!didResetIdleCase15b || getIsSyncing() !== false) {
    throw new Error('Case 15b failed: Watchdog should forcibly reset stuck new run despite stale heartbeat');
  }
  console.log('✅ Case 15b: Stale run calling touchSyncHeartbeat does NOT delay watchdog of new run');

  // Case 16: Anti-starvation: 150 old retryable points in backoff do not block new valid points
  mockLocations = [];
  syncedEventIds = [];
  networkCalls = [];
  for (let i = 0; i < 150; i++) {
    mockLocations.push({
      eventId: `loc-old-${i}`,
      userId: 'user1',
      latitude: 10.78,
      longitude: 106.70,
      accuracy: 5,
      speed: 0,
      heading: 0,
      deviceTime: new Date(Date.now() - 3600000 + i * 1000).toISOString(),
      synced: 0,
      nextRetryAt: null,
      retryCount: 0,
    });
  }

  // 1. Initial attempt: backend returns 409 retryable
  shouldReturn409ForBatch = true;
  batch409AcceptedEventIds = [];
  __setLastBackgroundSyncTimeForTest(0);
  __setLocationRetryCooldownUntilForTest(0);
  __setSyncingForTest(false);

  await syncLocationsOnly('user1');

  // Verify the first 100 points were placed in backoff (nextRetryAt > now)
  const backedOffCount = mockLocations.filter(l => l.nextRetryAt && new Date(l.nextRetryAt).getTime() > Date.now()).length;
  if (backedOffCount !== 100) {
    throw new Error(`Case 16 failed: Expected 100 points in backoff, got ${backedOffCount}`);
  }

  // Verify retryCount was NOT touched for 409 backoff, preventing false MAX_RETRIES quarantine
  const nonZeroRetry = mockLocations.filter(l => (l.retryCount || 0) > 0).length;
  if (nonZeroRetry > 0) {
    throw new Error('Case 16 failed: 409 retryable backoff should NOT increment retryCount');
  }
  const quarantined = mockLocations.filter(l => l.synced === -1).length;
  if (quarantined > 0) {
    throw new Error('Case 16 failed: 409 retryable should NOT quarantine locations (synced must remain 0)');
  }

  // 2. Add a new valid location while old points are in backoff
  mockLocations.push({
    eventId: 'loc-new-valid',
    userId: 'user1',
    latitude: 10.781,
    longitude: 106.701,
    accuracy: 3,
    speed: 0,
    heading: 0,
    deviceTime: new Date().toISOString(),
    synced: 0,
    nextRetryAt: null,
  });

  // Backend is now ready to accept locations
  shouldReturn409ForBatch = false;
  networkCalls = [];
  __setLastBackgroundSyncTimeForTest(0);
  __setLocationRetryCooldownUntilForTest(0); // Cooldown expired

  await syncLocationsOnly('user1');

  // Verify the new point was synced and NOT starved by the 100 backed-off points
  const newLoc = mockLocations.find(l => l.eventId === 'loc-new-valid');
  if (newLoc?.synced !== 1) {
    throw new Error('Case 16 failed: New valid location was starved by retryable points in backoff');
  }

  // 3. Shift starts (resetQuarantinedRecords clears nextRetryAt for pending locations)
  await Database.resetQuarantinedRecords();
  __setLastBackgroundSyncTimeForTest(0);
  __setLocationRetryCooldownUntilForTest(0);
  networkCalls = [];

  await syncLocationsOnly('user1');

  // Verify old points are now resent and accepted
  const syncedOldCount = mockLocations.filter(l => l.eventId.startsWith('loc-old-') && l.synced === 1).length;
  if (syncedOldCount === 0) {
    throw new Error('Case 16 failed: Old retryable points should be resent and accepted after shift start');
  }
  console.log(`✅ Case 16: Anti-starvation verified: 150 retryable points in backoff did not block new point; old points successfully recovered (${syncedOldCount} synced)`);

  // Case 17 (B192 kb06): 20 minutes without network while driving, then the network is back.
  // A network error must not quarantine points or give them a per-point retry time; once the network
  // is back the background path sends the whole backlog, oldest first, 100 points per call.
  mockLocations = Array.from({ length: 420 }, (_, i) => ({
    eventId: `loc-offline-${String(i).padStart(3, '0')}`,
    userId: 'user1',
    latitude: 10.01,
    longitude: 105.08,
    accuracy: 5,
    speed: 11,
    heading: 90,
    deviceTime: new Date(Date.UTC(2026, 11, 23, 1, 0, 0) + i * 3000).toISOString(),
    synced: 0,
  }));
  mockAttendances = [];
  __setLocationRetryCooldownUntilForTest(0);
  batchNetworkDown = true;
  for (let k = 0; k < 3; k++) {
    __setLastBackgroundSyncTimeForTest(0);
    await syncLocationsOnly('user1');
  }
  batchNetworkDown = false;
  if (mockLocations.some(l => l.synced !== 0 || l.nextRetryAt)) {
    throw new Error('Case 17 failed: a network error quarantined points or gave them a per-point retry time');
  }

  networkCalls = [];
  __setNextAllowedSyncTimeForTest(0);
  for (let k = 0; k < 5; k++) {
    __setLastBackgroundSyncTimeForTest(0);
    await syncLocationsOnly('user1');
  }
  const sentCase17 = networkCalls
    .filter(c => c.url.includes('/api/v1/location/batch'))
    .flatMap(c => c.data.locations.map((l: any) => l.eventId));
  if (sentCase17.join() !== mockLocations.map(l => l.eventId).join() || mockLocations.some(l => l.synced !== 1)) {
    throw new Error(`Case 17 failed: backlog not fully sent oldest first in 5 background calls (sent ${sentCase17.length}/420)`);
  }
  console.log('✅ Case 17: Network outage keeps points pending with no per-point delay; a 420-point backlog drains in 5 background calls');

  // Case 18 (B239): a 429 on /location/batch (its own budget on the server) keeps every point queued, pauses only location
  // sending for Retry-After, and leaves attendance syncing (no global backoff).
  mockLocations = [{ eventId: 'loc-rate-limited', userId: 'user1', latitude: 10.78, longitude: 106.70, accuracy: 5, speed: 8, heading: 90, deviceTime: new Date().toISOString(), synced: 0 }];
  mockAttendances = [];
  networkCalls = [];
  __setLocationRetryCooldownUntilForTest(0);
  __setNextAllowedSyncTimeForTest(0);
  __setLastBackgroundSyncTimeForTest(0);
  batchRateLimited = true;
  await syncLocationsOnly('user1');
  if (mockLocations[0].synced !== 0) throw new Error('Case 18 failed: a rate-limited point must stay queued (synced=0), not be marked or quarantined');
  if (getNextAllowedSyncTime() !== 0) throw new Error('Case 18 failed: a location 429 must not set the global backoff that blocks attendance');
  const pause18 = getLocationRetryCooldownUntil() - Date.now();
  if (pause18 < 15000 || pause18 > 20000) throw new Error(`Case 18 failed: location sending should pause for Retry-After 20 s (got ${pause18} ms)`);
  networkCalls = [];
  __setLastBackgroundSyncTimeForTest(0);
  await syncLocationsOnly('user1');
  if (networkCalls.some(c => c.url.includes('/api/v1/location/batch'))) throw new Error('Case 18 failed: no location request during the pause');
  mockAttendances = [{ eventId: 'att-start-while-rate-limited', userId: 'user1', type: 'START', latitude: 10.78, longitude: 106.70, accuracy: 5, deviceTime: new Date().toISOString(), synced: 0 }];
  shouldFailStart = false;
  await syncAll('user1');
  if (mockAttendances[0].synced !== 1) throw new Error('Case 18 failed: START attendance must still sync while location sending is paused');
  batchRateLimited = false;
  __setLocationRetryCooldownUntilForTest(0);
  __setLastBackgroundSyncTimeForTest(0);
  await syncLocationsOnly('user1');
  if (mockLocations[0].synced !== 1) throw new Error('Case 18 failed: after the pause the queued point is sent');
  console.log('✅ Case 18: location 429 keeps the point queued, pauses only locations for Retry-After, attendance keeps syncing');

  // Case 19 (B250): a throttled upload sets a one-shot flush instead of waiting for the next fix (a phone standing still has none)
  __setLocationFlushEnabledForTest(true);
  __setSyncingForTest(false);
  __setLocationRetryCooldownUntilForTest(0);
  mockLocations = [{ eventId: 'evt-19', userId: 'user1', latitude: 10.78, longitude: 106.70, accuracy: 5, speed: 0, heading: 0, deviceTime: new Date().toISOString(), synced: 0 }];
  networkCalls = [];
  __setLastBackgroundSyncTimeForTest(Date.now() - 1000); // sent 1 s ago: the 5 s gap has 4 s left
  await syncLocationsOnly('user1');
  if (networkCalls.length !== 0) throw new Error('Case 19 failed: the throttled call itself must not send');
  const due19 = getLocationFlushDueAt() - Date.now();
  if (!(due19 > 3000 && due19 <= 4200)) throw new Error(`Case 19 failed: a flush should be armed for the remaining ~4 s (got ${due19} ms)`);
  __setLastBackgroundSyncTimeForTest(Date.now() - 6000); // the gap has passed
  await __fireLocationFlushForTest('user1');
  if (networkCalls.filter(c => c.url.includes('/api/v1/location/batch')).length !== 1 || mockLocations[0].synced !== 1) {
    throw new Error('Case 19 failed: the flush must send the waiting point');
  }
  if (getLocationFlushDueAt() !== 0) throw new Error('Case 19 failed: nothing left to flush, no timer must stay armed');
  __setLocationFlushEnabledForTest(false);
  console.log('✅ Case 19: a throttled upload is flushed by a one-shot timer, not by the next fix');

  // Case 20 (B250): syncAll's location phase and the background upload never send the same point twice at once
  mockLocations = [{ eventId: 'evt-20', userId: 'user1', latitude: 10.78, longitude: 106.70, accuracy: 5, speed: 0, heading: 0, deviceTime: new Date().toISOString(), synced: 0 }];
  networkCalls = [];
  __setLastBackgroundSyncTimeForTest(0);
  await Promise.all([syncLocationsOnly('user1'), syncLocations('user1')]);
  const batchCalls20 = networkCalls.filter(c => c.url.includes('/api/v1/location/batch'));
  if (batchCalls20.length !== 1) throw new Error(`Case 20 failed: expected one batch request, got ${batchCalls20.length}`);
  console.log('✅ Case 20: overlapping uploads send the point once');

  // Case 21 (B250): the batch carries the network the phone is on (netinfo mock gives no type: it must not break the send)
  const net21 = batchCalls20[0].data.network;
  if (!net21 || typeof net21.type !== 'string' || net21.appState !== 'background' || net21.isInternetReachable !== true) {
    throw new Error('Case 21 failed: the batch should carry { type, appState, isInternetReachable }: ' + JSON.stringify(net21));
  }
  if (net21.cellularGeneration !== null || net21.carrier !== null) throw new Error('Case 21 failed: generation and carrier stay null when netinfo cannot read them');
  console.log('✅ Case 21: the batch carries the network (type, app state, reachability; generation and carrier null without the permission)');

  console.log('=== ALL syncLocationsOnly TESTS PASSED ===');
}

runTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
