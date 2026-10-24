const Module = require('module');
const originalRequire = Module.prototype.require;

let mockLocations: any[] = [];
let networkCalls: any[] = [];
let syncedEventIds: string[] = [];

Module.prototype.require = function(id: string) {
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
  if (id === 'axios') {
    return {
      interceptors: { request: { use: () => 0 }, response: { use: () => 0 } },
      post: async (url: string, data: any, config: any) => {
        networkCalls.push({ url, data, config });
        return { status: 200, data: { accepted: data.locations?.length, acceptedEventIds: data.locations?.map((l: any) => l.eventId) } };
      },
      put: async () => ({ status: 200, data: {} }),
      get: async () => ({ status: 200, data: [] }),
    };
  }
  return originalRequire.apply(this, arguments);
};

// Mock LocationQueue
const LocationQueue = require('../src/services/LocationQueue');
LocationQueue.getUnsyncedLocations = async (userId: string) => {
  return mockLocations.filter(l => l.userId === userId && l.synced === 0);
};
LocationQueue.markAsSynced = async (eventIds: string[]) => {
  syncedEventIds.push(...eventIds);
  for (const loc of mockLocations) {
    if (eventIds.includes(loc.eventId)) {
      loc.synced = 1;
    }
  }
};

const {
  syncLocationsOnly,
  getIsSyncing,
  __setLastBackgroundSyncTimeForTest,
  __setSyncingForTest,
} = require('../src/services/SyncService');

async function runTests() {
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
    throw new Error('Case 3 failed: Immediate subsequent call should be throttled (< 10s)');
  }
  console.log('✅ Case 3: Throttle blocks subsequent call within 10s');

  // Case 4: After throttle expires (simulate 11s elapsed)
  __setLastBackgroundSyncTimeForTest(Date.now() - 11000);
  await syncLocationsOnly('user1');
  if ((networkCalls.length as number) !== 1) {
    throw new Error('Case 4 failed: Should allow sync after 10s elapsed');
  }
  if (!syncedEventIds.includes('evt-2')) {
    throw new Error('Case 4 failed: evt-2 was not marked as synced');
  }
  console.log('✅ Case 4: Allows sync after 10s throttle expires');

  console.log('=== ALL syncLocationsOnly TESTS PASSED ===');
}

runTests().catch(err => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
