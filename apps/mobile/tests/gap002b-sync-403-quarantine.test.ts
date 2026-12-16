import fs from 'fs';
import path from 'path';
import os from 'os';
import Database from 'better-sqlite3';

const ASYNC_STORAGE_FILE = path.join(os.tmpdir(), 'mock_async_storage_403.json');
const DB_FILE = path.join(__dirname, 'tracking_403.db');

let asyncStorageData: Record<string, string> = {};
const loadAsyncStorage = () => {
  if (fs.existsSync(ASYNC_STORAGE_FILE)) {
    asyncStorageData = JSON.parse(fs.readFileSync(ASYNC_STORAGE_FILE, 'utf8'));
  }
};
const saveAsyncStorage = () => fs.writeFileSync(ASYNC_STORAGE_FILE, JSON.stringify(asyncStorageData));

const cleanup = () => {
  if (currentDb) {
    try {
      currentDb.exec("DELETE FROM checkins;");
    } catch(e) {}
  }
  if (fs.existsSync(ASYNC_STORAGE_FILE)) fs.unlinkSync(ASYNC_STORAGE_FILE);
  asyncStorageData = {};
  (global as any).deletedFiles = [];
};

// MOCK SETUP
const mockAsyncStorage = {
  getItem: async (k: string) => asyncStorageData[k] || null,
  setItem: async (k: string, v: string) => { asyncStorageData[k] = v; saveAsyncStorage(); },
  removeItem: async (k: string) => { delete asyncStorageData[k]; saveAsyncStorage(); }
};

let currentDb: any = null;
const mockSQLite = {
  openDatabaseAsync: async (name: string) => {
    if (!currentDb) currentDb = new Database(DB_FILE);
    return {
      execAsync: async (sql: string) => { 
        if (!currentDb) currentDb = new Database(DB_FILE);
        currentDb.exec(sql); 
      },
      prepareAsync: async (sql: string) => {
        if (!currentDb) currentDb = new Database(DB_FILE);
        const stmt = currentDb.prepare(sql);
        return {
          executeAsync: async (...params: any[]) => { stmt.run(...params); },
          finalizeAsync: async () => {}
        };
      },
      getAllAsync: async (sql: string, ...params: any[]) => {
        if (!currentDb) currentDb = new Database(DB_FILE);
        return currentDb.prepare(sql).all(...params);
      },
      closeAsync: async () => {}, runAsync: async (sql: string, ...params: any[]) => { if (!currentDb) currentDb = new Database(DB_FILE); currentDb.prepare(sql).run(...params); }, getFirstAsync: async (sql: string, ...params: any[]) => { if (!currentDb) currentDb = new Database(DB_FILE); return currentDb.prepare(sql).get(...params); },
      withExclusiveTransactionAsync: async (cb: any) => {
        return cb({
          execAsync: async (sql: string) => { if (!currentDb) currentDb = new Database(DB_FILE); currentDb.exec(sql); },
          runAsync: async (sql: string, ...params: any[]) => { if (!currentDb) currentDb = new Database(DB_FILE); currentDb.prepare(sql).run(...params); },
          getAllAsync: async (sql: string, ...params: any[]) => { if (!currentDb) currentDb = new Database(DB_FILE); return currentDb.prepare(sql).all(...params); },
          getFirstAsync: async (sql: string, ...params: any[]) => { if (!currentDb) currentDb = new Database(DB_FILE); return currentDb.prepare(sql).get(...params); }
        });
      }
    };
  }
};

const mockFileSystem = {
  deleteAsync: async (uri: string) => {
    (global as any).deletedFiles.push(uri);
  }
};

// OVERRIDE REQUIRE CACHE
const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function(id: string) {
  if (id === '@react-native-async-storage/async-storage') return mockAsyncStorage;
  if (id === 'expo-sqlite') return mockSQLite;
  if (id === 'expo-file-system/legacy') return mockFileSystem;
  if (id === 'expo-location') return {};
  if (id === 'expo-task-manager') return { defineTask: () => {} };
  if (id === 'expo-file-system') return { getInfoAsync: async (uri: string) => ({ exists: true }), deleteAsync: async (uri: string) => { if ((global as any).deletedFiles) (global as any).deletedFiles.push(uri); } };
  if (id === '@react-native-community/netinfo') return { __esModule: true, default: { fetch: async () => ({ isConnected: true, isInternetReachable: true }), addEventListener: () => { return () => {}; } } };
  if (id === 'react-native') return { Platform: { OS: 'ios', select: (o: any) => o.ios ?? o.default }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }, NativeModules: {}, Alert: { alert: () => {} }, AppStateStatus: {} };
  if (id === 'expo-constants') return { __esModule: true, default: { executionEnvironment: 'bare' }, ExecutionEnvironment: { StoreClient: 'storeClient', Bare: 'bare', Standalone: 'standalone' } };
  if (id === 'expo-secure-store') return { isAvailableAsync: async () => true, getItemAsync: async () => 'mock-jwt-token', setItemAsync: async () => {}, deleteItemAsync: async () => {} };
  // Own keys, not a Proxy: `import * as Notifications` copies only the module's own keys.
  if (id === 'expo-notifications') return { AndroidImportance: {}, AndroidNotificationVisibility: {}, SchedulableTriggerInputTypes: {}, ...Object.fromEntries(['setNotificationHandler', 'setNotificationChannelAsync', 'getPermissionsAsync', 'requestPermissionsAsync', 'getExpoPushTokenAsync', 'dismissAllNotificationsAsync', 'getAllScheduledNotificationsAsync', 'cancelScheduledNotificationAsync', 'clearLastNotificationResponseAsync', 'scheduleNotificationAsync'].map(k => [k, async () => undefined])) };
  if (id === 'axios') return {
    interceptors: { request: { use() { return 0; } }, response: { use(onOk: any, onErr: any) { (global as any).__axiosErrHandler = onErr; return 0; } } },
    post: async (url: string, data: any) => {
      // Simulate different responses based on eventId inside FormData
      // FormData is mocked if it's sent from SyncService
      let eventId = '';
      if (data && data._parts) {
        const eventIdPart = data._parts.find((p: any) => p[0] === 'eventId');
        if (eventIdPart) eventId = eventIdPart[1];
      }
      
      (global as any).networkRequests.push({ url, eventId });
      
      if (eventId === 'chk-403') {
        const error = new Error('Forbidden') as any;
        error.response = { status: 403 };
        throw error;
      }
      if (eventId === 'chk-network') {
        throw new Error('Network error');
      }
      return { status: 200 };
    }
  };
  return originalRequire.apply(this, arguments);
};

// mock FormData for Node environment
global.FormData = class FormData {
  _parts: any[] = [];
  append(k: string, v: any) { this._parts.push([k, v]); }
} as any;

// NOW IMPORT MODULES
// require, not import: imports are hoisted above the mocks and would load the real react-native.
const { insertCheckin, initCheckinDatabase, getUnsyncedCheckins } = require('../src/services/CheckinQueue');
const { syncCheckins } = require('../src/services/SyncService');

let testsFailed = 0;
const assert = (cond: boolean, msg: string) => {
  if (cond) { console.log(`✅ PASS: ${msg}`); }
  else { console.error(`❌ FAIL: ${msg}`); testsFailed++; }
};

const runTests = async () => {
  console.log('\n=== MOBILE 403 SYNC QUARANTINE TESTS ===\n');

  try {
    // ----------------------------------------------------
    // TEST 1: 403 quarantine & isolation
    // ----------------------------------------------------
    console.log('--- 1. REQUIRED TEST: 403 quarantine and isolation ---');
    
    // Init DB structure
    currentDb = new Database(DB_FILE);
    await initCheckinDatabase();
    cleanup();
    
    (global as any).networkRequests = [];
    (global as any).deletedFiles = [];

    // User A login
    await mockAsyncStorage.setItem('auth_token', 'tokenA');
    await mockAsyncStorage.setItem('user', JSON.stringify({ id: 'userA' }));
    
    // Create offline events with photos
    await insertCheckin('chk-403', 'userA', 1, 1, 10, new Date().toISOString(), 'file:///403.jpg');
    await insertCheckin('chk-success', 'userA', 1, 1, 10, new Date().toISOString(), 'file:///success.jpg');
    await insertCheckin('chk-network', 'userA', 1, 1, 10, new Date().toISOString(), 'file:///network.jpg');

    // Run sync
    await syncCheckins('userA');

    // Verify 403 quarantine (synced = -1) and image kept
    const chk403 = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-403'").get();
    assert(chk403.synced === -1, '403 record is quarantined (synced = -1)');
    assert(!(global as any).deletedFiles.includes('file:///403.jpg'), '403 local image is NOT deleted');

    // Verify success (synced = 1) and image deleted
    const chkSuccess = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-success'").get();
    assert(chkSuccess.synced === 1, 'Success record is marked synced (synced = 1)');
    assert(!(global as any).deletedFiles.includes('file:///success.jpg'), 'Success local image is NOT deleted (kept for 7 days)');

    // Verify network error (synced = 0) and image kept
    const chkNetwork = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-network'").get();
    assert(chkNetwork.synced === 0, 'Network error record is retried later (synced = 0)');
    assert(!(global as any).deletedFiles.includes('file:///network.jpg'), 'Network error local image is NOT deleted');

    // ----------------------------------------------------
    // TEST 2: Re-sync does not upload 403 again
    // ----------------------------------------------------
    console.log('\n--- 2. REQUIRED TEST: Re-sync behavior ---');
    currentDb.exec("UPDATE checkins SET nextRetryAt = datetime('now', '-1 minutes') WHERE eventId = 'chk-network'");
    (global as any).networkRequests = [];
    await syncCheckins('userA');
    
    // Check network requests - should only contain 'chk-network' since 403 and success are excluded
    const attemptedEvents = (global as any).networkRequests.map((r: any) => r.eventId);
    assert(!attemptedEvents.includes('chk-403'), 'Quarantined 403 record is NOT uploaded again');
    assert(!attemptedEvents.includes('chk-success'), 'Synced record is NOT uploaded again');
    assert(attemptedEvents.includes('chk-network'), 'Network error record IS uploaded again');

    console.log(`\n=== 403 SYNC TEST COMPLETE: ${testsFailed === 0 ? 'ALL PASSED' : testsFailed + ' FAILED'} ===\n`);

  } catch (error) {
    console.error("Test error:", error);
    testsFailed++;
  } finally {
    if (currentDb) {
      currentDb.close();
    }
    if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
    process.exit(testsFailed > 0 ? 1 : 0);
  }
};

runTests();
