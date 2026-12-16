const Module = require('module');
const originalRequire = Module.prototype.require;

// Mock dependencies before importing SyncService
Module.prototype.require = function(id: string) {
  if (id === '@react-native-async-storage/async-storage') {
    return {
      getItem: async () => null,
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
    return {
      defineTask: () => {}
    };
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
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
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
      post: async () => ({ status: 200, data: {} }),
      put: async () => ({ status: 200, data: {} }),
      get: async () => ({ status: 200, data: [] }),
    };
  }
  return originalRequire.apply(this, arguments);
};

const {
  getIsSyncing,
  checkAndResetSyncWatchdog,
  __setSyncingForTest,
  SYNC_WATCHDOG_IDLE_TIMEOUT_MS,
} = require('../src/services/SyncService');

console.log('=== TEST: isSyncing Watchdog (45s) ===');

// 1. Initial state
if (getIsSyncing() !== false) {
  throw new Error('Initial isSyncing should be false');
}
console.log('✅ Initial isSyncing is false');

// 2. Set isSyncing with recent timestamp (e.g. 5s ago)
__setSyncingForTest(true, Date.now() - 5000);
if (getIsSyncing() !== true) {
  throw new Error('isSyncing within 45s should remain true');
}
console.log('✅ isSyncing within 45s remains true');

// 3. Set isSyncing with expired timestamp (> 45s ago, e.g. 46s)
__setSyncingForTest(true, Date.now() - 46000, Date.now() - 46000);
const wasReset = checkAndResetSyncWatchdog();
if (!wasReset) {
  throw new Error('Watchdog should detect expired isSyncing');
}
if (getIsSyncing() !== false) {
  throw new Error('isSyncing should be reset to false after watchdog triggers');
}
console.log('✅ Watchdog successfully resets isSyncing stuck > 45s to false');

// 4. getIsSyncing automatically calls watchdog
__setSyncingForTest(true, Date.now() - 50000, Date.now() - 50000);
if (getIsSyncing() !== false) {
  throw new Error('getIsSyncing should automatically reset stuck sync');
}
console.log('✅ getIsSyncing() automatically triggers watchdog reset');

__setSyncingForTest(true, Date.now() - 121000, Date.now());
if (!checkAndResetSyncWatchdog()) throw new Error('Hard ceiling must reset even with a fresh heartbeat');
console.log('=== ALL WATCHDOG TESTS PASSED ===');
