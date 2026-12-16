import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
let failures = 0;
const check = (cond: boolean, msg: string) => {
  if (cond) {
    console.log(`✅ PASS: ${msg}`);
  } else {
    console.error(`❌ FAIL: ${msg}`);
    failures++;
  }
};

let currentDb: any = null;

// ==========================================
// 1. OVERRIDE REQUIRE CACHE FOR EXPO-SQLITE
// ==========================================
const mockSQLite = {
  openDatabaseAsync: async (dbName: string) => {
    if (!currentDb) {
      currentDb = new Database(':memory:');
    }
    return {
      execAsync: async (sql: string) => currentDb.exec(sql),
      runAsync: async (sql: string, ...args: any[]) => {
        const params = Array.isArray(args[0]) ? args[0] : args;
        return currentDb.prepare(sql).run(...params);
      },
      getAllAsync: async (sql: string, ...args: any[]) => {
        const params = Array.isArray(args[0]) ? args[0] : args;
        return currentDb.prepare(sql).all(...params);
      },
      getFirstAsync: async (sql: string, ...args: any[]) => {
        const params = Array.isArray(args[0]) ? args[0] : args;
        return currentDb.prepare(sql).get(...params);
      },
      closeAsync: async () => {},
      withExclusiveTransactionAsync: async (cb: any) => {
        await cb({
          execAsync: async (sql: string) => currentDb.exec(sql),
          executeAsync: async (sql: string, args: any[] = []) => currentDb.prepare(sql).run(...args),
          getAllAsync: async (sql: string, args: any[] = []) => currentDb.prepare(sql).all(...args),
          getFirstAsync: async (sql: string, args: any[] = []) => currentDb.prepare(sql).get(...args)
        });
      }
    };
  }
};

const mockFileSystem = {
  getInfoAsync: async (uri: string) => ({ exists: true }),
  deleteAsync: async (uri: string) => {
    if (!(global as any).deletedFiles) (global as any).deletedFiles = [];
    (global as any).deletedFiles.push(uri);
  }
};

const mockAsyncStorage = {
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {}
};

const mockNetInfo = {
  fetch: async () => ({ isConnected: true, isInternetReachable: true }),
  addEventListener: () => ({ remove: () => {} }),
  useNetInfo: () => ({ isConnected: true, isInternetReachable: true })
};

const mockReactNative = {
  Platform: { OS: 'ios', select: (o: any) => o.ios ?? o.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) },
  NativeModules: {},
  Alert: { alert: () => {} }
};

const modulePathSQLite = require.resolve('expo-sqlite');
require.cache[modulePathSQLite] = {
  id: modulePathSQLite,
  filename: modulePathSQLite,
  loaded: true,
  exports: mockSQLite
} as unknown as NodeModule;

const modulePathFS = require.resolve('expo-file-system');
require.cache[modulePathFS] = {
  id: modulePathFS,
  filename: modulePathFS,
  loaded: true,
  exports: mockFileSystem
} as unknown as NodeModule;

const modulePathNetInfo = require.resolve('@react-native-community/netinfo');
require.cache[modulePathNetInfo] = {
  id: modulePathNetInfo,
  filename: modulePathNetInfo,
  loaded: true,
  exports: mockNetInfo,
  __esModule: true,
  default: mockNetInfo
} as unknown as NodeModule;

const modulePathRN = require.resolve('react-native');
require.cache[modulePathRN] = {
  id: modulePathRN,
  filename: modulePathRN,
  loaded: true,
  exports: mockReactNative,
  __esModule: true,
  default: mockReactNative
} as unknown as NodeModule;

const modulePathAsyncStorage = require.resolve('@react-native-async-storage/async-storage');
require.cache[modulePathAsyncStorage] = {
  id: modulePathAsyncStorage,
  filename: modulePathAsyncStorage,
  loaded: true,
  exports: mockAsyncStorage,
  __esModule: true,
  default: mockAsyncStorage
} as unknown as NodeModule;

// ==========================================
// 2. IMPORTS AFTER MOCKS
// ==========================================
// require, not import: imports are hoisted above the require.cache mocks and would load the real react-native.
const { applySchemaV1, cleanOldData, resetQuarantinedRecords } = require('../src/services/Database');
const { getUnsyncedCheckins, incrementCheckinRetries } = require('../src/services/CheckinQueue');
const { getUnsyncedLocations, incrementLocationRetries } = require('../src/services/LocationQueue');
const { getUnsyncedAttendances, incrementAttendanceRetries } = require('../src/services/AttendanceQueue');

const runTests = async () => {
  
  console.log('\n=== MOBILE RETENTION AND RETRY TESTS ===\n');

  try {
    currentDb = new Database(':memory:');
    (global as any).deletedFiles = [];

    // Init schema
    await applySchemaV1({
      execAsync: async (sql: string) => currentDb.exec(sql),
      getAllAsync: async (sql: string) => currentDb.prepare(sql).all()
    });

    console.log('--- 1. REQUIRED TEST: Network error 12 times ---');
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced) VALUES ('chk-1', 'userA', 1, 1, datetime('now'), 0)").run();
    currentDb.prepare("INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced) VALUES ('loc-1', 'userA', 1, 1, datetime('now'), 0)").run();
    currentDb.prepare("INSERT INTO attendances (eventId, userId, type, latitude, longitude, deviceTime, synced) VALUES ('att-1', 'userA', 'START', 1, 1, datetime('now'), 0)").run();

    for (let i = 0; i < 12; i++) {
      currentDb.exec("UPDATE checkins SET nextRetryAt = datetime('now', '-1 minutes')");
      currentDb.exec("UPDATE locations SET nextRetryAt = datetime('now', '-1 minutes')");
      currentDb.exec("UPDATE attendances SET nextRetryAt = datetime('now', '-1 minutes')");

      await getUnsyncedCheckins('userA');
      await getUnsyncedLocations('userA');
      await getUnsyncedAttendances('userA');

      await incrementCheckinRetries(['chk-1']);
      await incrementLocationRetries(['loc-1']);
      await incrementAttendanceRetries(['att-1']);
    }

    const chk = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-1'").get();
    check(chk.synced === 0, 'Checkin is still synced=0, never -1');
    check(chk.retryCount === 12, 'Retry count is 12');
    
    const loc = currentDb.prepare("SELECT * FROM locations WHERE eventId = 'loc-1'").get();
    check(loc.synced === 0, 'Location is still synced=0, never -1');
    check(loc.retryCount === 12, 'Location retry count is 12');

    const att = currentDb.prepare("SELECT * FROM attendances WHERE eventId = 'att-1'").get();
    check(att.synced === 0, 'Attendance is still synced=0, never -1');
    check(att.retryCount === 12, 'Attendance retry count is 12');
    
    // Check nextRetryAt <= 5 mins from now
    const nextRetryDiff = currentDb.prepare("SELECT (julianday(nextRetryAt) - julianday('now')) * 24 * 60 AS diff FROM checkins WHERE eventId = 'chk-1'").get().diff;
    check(nextRetryDiff <= 6 && nextRetryDiff > 0, `nextRetryAt is <= 5 mins after now (diff: ${nextRetryDiff} mins)`);

    console.log('\n--- 2. REQUIRED TEST: resetQuarantinedRecords ---');
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, quarantineReason, retryCount) VALUES ('chk-max', 'userA', 1, 1, datetime('now'), -1, 'MAX_RETRIES', 5)").run();
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, quarantineReason) VALUES ('chk-400', 'userA', 1, 1, datetime('now'), -1, 'HTTP_400')").run();

    currentDb.prepare("INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced, quarantineReason, retryCount) VALUES ('loc-max', 'userA', 1, 1, datetime('now'), -1, 'MAX_RETRIES', 5)").run();
    currentDb.prepare("INSERT INTO attendances (eventId, userId, type, latitude, longitude, deviceTime, synced, quarantineReason, retryCount) VALUES ('att-max', 'userA', 'START', 1, 1, datetime('now'), -1, 'MAX_RETRIES', 5)").run();

    await resetQuarantinedRecords();

    const chkMax = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-max'").get();
    const chk400 = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-400'").get();
    const locMax = currentDb.prepare("SELECT * FROM locations WHERE eventId = 'loc-max'").get();
    const attMax = currentDb.prepare("SELECT * FROM attendances WHERE eventId = 'att-max'").get();

    check(chkMax.synced === 0, 'Checkins MAX_RETRIES is recovered to synced=0');
    check(chkMax.retryCount === 0, 'Checkins MAX_RETRIES retryCount is reset');
    check(chk400.synced === -1, 'Checkins HTTP_400 remains quarantined');

    check(locMax.synced === 0, 'Locations MAX_RETRIES is recovered to synced=0');
    check(attMax.synced === 0, 'Attendances MAX_RETRIES is recovered to synced=0');

    console.log('\n--- 3. REQUIRED TEST: cleanOldData ---');
    (global as any).deletedFiles = [];

    const datetime = (sqlStr: string) => currentDb.prepare(`SELECT datetime(${sqlStr}) as t`).get().t;

    // --- CHECKINS ---
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, imageUri) VALUES ('chk-del', 'userA', 1, 1, datetime('now', '-8 days'), 1, 'file:///del.jpg')").run();
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, imageUri) VALUES ('chk-keep1', 'userA', 1, 1, datetime('now', '-12 hours'), 1, 'file:///keep1.jpg')").run();
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, imageUri) VALUES ('chk-synced-24h', 'userA', 1, 1, datetime('now', '-2 days'), 1, 'file:///synced_24h.jpg')").run();
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, imageUri) VALUES ('chk-keep2', 'userA', 1, 1, datetime('now', '-40 days'), 0, 'file:///keep2.jpg')").run();
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, quarantineReason, imageUri) VALUES ('chk-keep3', 'userA', 1, 1, datetime('now', '-40 days'), -1, 'MAX_RETRIES', 'file:///keep3.jpg')").run();
    currentDb.prepare("INSERT INTO checkins (eventId, userId, latitude, longitude, deviceTime, synced, quarantineReason, imageUri) VALUES ('chk-keep4', 'userA', 1, 1, datetime('now', '-40 days'), -1, 'HTTP_400', 'file:///keep4.jpg')").run();

    // --- LOCATIONS ---
    currentDb.prepare("INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced) VALUES ('loc-del', 'userA', 1, 1, datetime('now', '-8 days'), 1)").run();
    currentDb.prepare("INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced) VALUES ('loc-keep1', 'userA', 1, 1, datetime('now', '-3 days'), 1)").run();
    currentDb.prepare("INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced) VALUES ('loc-keep2', 'userA', 1, 1, datetime('now', '-40 days'), 0)").run();
    currentDb.prepare("INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced, quarantineReason) VALUES ('loc-keep3', 'userA', 1, 1, datetime('now', '-40 days'), -1, 'MAX_RETRIES')").run();
    currentDb.prepare("INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced, quarantineReason) VALUES ('loc-keep4', 'userA', 1, 1, datetime('now', '-40 days'), -1, 'HTTP_400')").run();

    // --- ATTENDANCES ---
    currentDb.prepare("INSERT INTO attendances (eventId, userId, type, latitude, longitude, deviceTime, synced) VALUES ('att-del', 'userA', 'START', 1, 1, datetime('now', '-8 days'), 1)").run();
    currentDb.prepare("INSERT INTO attendances (eventId, userId, type, latitude, longitude, deviceTime, synced) VALUES ('att-keep1', 'userA', 'START', 1, 1, datetime('now', '-3 days'), 1)").run();
    currentDb.prepare("INSERT INTO attendances (eventId, userId, type, latitude, longitude, deviceTime, synced) VALUES ('att-keep2', 'userA', 'START', 1, 1, datetime('now', '-40 days'), 0)").run();
    currentDb.prepare("INSERT INTO attendances (eventId, userId, type, latitude, longitude, deviceTime, synced, quarantineReason) VALUES ('att-keep3', 'userA', 'START', 1, 1, datetime('now', '-40 days'), -1, 'MAX_RETRIES')").run();
    currentDb.prepare("INSERT INTO attendances (eventId, userId, type, latitude, longitude, deviceTime, synced, quarantineReason) VALUES ('att-keep4', 'userA', 'START', 1, 1, datetime('now', '-40 days'), -1, 'HTTP_400')").run();

    // --- BULK LOCATIONS ---
    const insertLoc = currentDb.prepare("INSERT INTO locations (eventId, userId, latitude, longitude, deviceTime, synced) VALUES (?, 'userA', 1, 1, ?, 1)");
    currentDb.exec('BEGIN TRANSACTION;');
    for(let i = 0; i < 4500; i++) {
      insertLoc.run(`loc-bulk-del-${i}`, datetime("'now', '-8 days'"));
    }
    for(let i = 0; i < 10; i++) {
      insertLoc.run(`loc-bulk-keep-${i}`, datetime("'now'"));
    }
    currentDb.exec('COMMIT;');

    await cleanOldData();

    // CHECK CHECKINS
    const allCheckins = currentDb.prepare("SELECT eventId FROM checkins").all().map((c: any) => c.eventId);
    check(!allCheckins.includes('chk-del'), 'Checkins: Old synced record is deleted');
    check(allCheckins.includes('chk-keep1'), 'Checkins: New synced record is kept');
    check(allCheckins.includes('chk-synced-24h'), 'Checkins: Synced record > 24h (< 7 days) is kept');
    check(allCheckins.includes('chk-keep2'), 'Checkins: Old unsynced record is kept');
    check(allCheckins.includes('chk-keep3'), 'Checkins: Old MAX_RETRIES record is kept');
    check(allCheckins.includes('chk-keep4'), 'Checkins: Old HTTP_400 record is kept');

    check((global as any).deletedFiles.includes('file:///del.jpg'), 'Images: Old synced image is deleted');
    check((global as any).deletedFiles.includes('file:///synced_24h.jpg'), 'Images: Synced image > 24h is deleted');
    check(!(global as any).deletedFiles.includes('file:///keep1.jpg'), 'Images: Synced image < 24h (12h) is NOT deleted');
    check(!(global as any).deletedFiles.includes('file:///keep2.jpg'), 'Images: Old unsynced image is NOT deleted');
    check(!(global as any).deletedFiles.includes('file:///keep3.jpg'), 'Images: Old MAX_RETRIES image is NOT deleted');
    check(!(global as any).deletedFiles.includes('file:///keep4.jpg'), 'Images: Old HTTP_400 image is NOT deleted');

    // CHECK imageUri NULLIFICATION IN DB
    const rowSynced24h = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-synced-24h'").get();
    check(rowSynced24h && rowSynced24h.imageUri === null, 'Checkins: Synced image > 24h has imageUri updated to NULL in DB');

    const rowKeep1 = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-keep1'").get();
    check(rowKeep1 && rowKeep1.imageUri === 'file:///keep1.jpg', 'Checkins: Synced image < 24h (12h) preserves imageUri');

    const rowKeep2 = currentDb.prepare("SELECT * FROM checkins WHERE eventId = 'chk-keep2'").get();
    check(rowKeep2 && rowKeep2.imageUri === 'file:///keep2.jpg', 'Checkins: Unsynced image preserves imageUri');

    // CHECK LOCATIONS
    const allLocations = currentDb.prepare("SELECT eventId FROM locations").all().map((c: any) => c.eventId);
    check(!allLocations.includes('loc-del'), 'Locations: Old synced record is deleted');
    check(allLocations.includes('loc-keep1'), 'Locations: New synced record is kept');
    check(allLocations.includes('loc-keep2'), 'Locations: Old unsynced record is kept');
    check(allLocations.includes('loc-keep3'), 'Locations: Old MAX_RETRIES record is kept');
    check(allLocations.includes('loc-keep4'), 'Locations: Old HTTP_400 record is kept');
    
    // CHECK BULK LOCATIONS
    const bulkLocsCount = currentDb.prepare("SELECT COUNT(*) AS count FROM locations WHERE eventId LIKE 'loc-bulk-%'").get().count;
    check(bulkLocsCount === 10, `Bulk Locations: Expected exactly 10 rows remaining, got ${bulkLocsCount}`);

    // CHECK ATTENDANCES
    const allAttendances = currentDb.prepare("SELECT eventId FROM attendances").all().map((c: any) => c.eventId);
    check(!allAttendances.includes('att-del'), 'Attendances: Old synced record is deleted');
    check(allAttendances.includes('att-keep1'), 'Attendances: New synced record is kept');
    check(allAttendances.includes('att-keep2'), 'Attendances: Old unsynced record is kept');
    check(allAttendances.includes('att-keep3'), 'Attendances: Old MAX_RETRIES record is kept');
    check(allAttendances.includes('att-keep4'), 'Attendances: Old HTTP_400 record is kept');
    

  } catch (error: any) {
    console.error(`\n❌ FAIL: ${error.message}`);
    failures++;
  }

  process.exit(failures > 0 ? 1 : 0);
};

runTests();
