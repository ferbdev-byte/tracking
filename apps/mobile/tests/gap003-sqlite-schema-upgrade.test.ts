import Database from 'better-sqlite3';
import { applySchemaV1 } from '../src/services/schema';

let testsFailed = 0;
const assert = (cond: boolean, msg: string) => {
  if (cond) { console.log(`✅ PASS: ${msg}`); }
  else { console.error(`❌ FAIL: ${msg}`); testsFailed++; }
};

const runTest = async () => {
  console.log('\n=== SQLITE SCHEMA UPGRADE TEST ===\n');
  const dbFile = ':memory:';
  try {
    const db = new Database(dbFile);
    db.pragma('user_version = 0');
    
    // Create OLD schema (exactly as in commit 69a6963)
    db.exec(`
      CREATE TABLE IF NOT EXISTS locations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        eventId TEXT UNIQUE,
        userId TEXT,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        accuracy REAL,
        speed REAL,
        heading REAL,
        deviceTime TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS attendances (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        eventId TEXT UNIQUE,
        userId TEXT NOT NULL,
        type TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        accuracy REAL,
        deviceTime TEXT NOT NULL,
        synced INTEGER DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS checkins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        eventId TEXT UNIQUE,
        userId TEXT,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        accuracy REAL,
        deviceTime TEXT NOT NULL,
        imageUri TEXT,
        synced INTEGER DEFAULT 0
      );
    `);

    // Insert dummy data
    db.prepare(`INSERT INTO locations (eventId, latitude, longitude, deviceTime, synced) VALUES ('loc1', 1, 1, '2023-01-01', 0)`).run();
    db.prepare(`INSERT INTO locations (eventId, latitude, longitude, deviceTime, synced) VALUES ('loc2', 1, 1, '2023-01-01', -1)`).run();
    db.prepare(`INSERT INTO checkins (eventId, latitude, longitude, deviceTime, imageUri, synced) VALUES ('chk1', 1, 1, '2023-01-01', 'file://img1', 0)`).run();
    db.prepare(`INSERT INTO checkins (eventId, latitude, longitude, deviceTime, imageUri, synced) VALUES ('chk2', 1, 1, '2020-01-01', 'file://img2', 1)`).run();

    // Wrapper for applySchemaV1
    const txn = {
      execAsync: async (sql: string) => { db.exec(sql); },
      getAllAsync: async (sql: string) => { return db.prepare(sql).all(); }
    };

    // Run first time
    await applySchemaV1(txn as any);
    assert(true, 'applySchemaV1 completed without error (first run)');

    // Check data
    const loc1 = db.prepare(`SELECT * FROM locations WHERE eventId = 'loc1'`).get() as any;
    assert(loc1.synced === 0, 'Unsynced location is preserved');
    
    // Check columns (PRAGMA table_info)
    const locCols = (db.prepare(`PRAGMA table_info(locations)`).all() as any[]).map(c => c.name);
    assert(locCols.includes('quarantineReason') && locCols.includes('retryCount'), 'V1 columns exist in locations');

    const chkCols = (db.prepare(`PRAGMA table_info(checkins)`).all() as any[]).map(c => c.name);
    assert(chkCols.includes('quarantineReason') && chkCols.includes('retryCount'), 'V1 columns exist in checkins');

    const loc2 = db.prepare(`SELECT * FROM locations WHERE eventId = 'loc2'`).get() as any;
    assert(loc2.quarantineReason === 'OUT_OF_SHIFT', 'Legacy quarantine reason updated to OUT_OF_SHIFT');

    // Run second time (Idempotency)
    await applySchemaV1(txn as any);
    assert(true, 'applySchemaV1 completed without error (second run - Idempotency)');

    // Insert new data with all columns
    try {
      db.prepare(`INSERT INTO checkins (eventId, userId, latitude, longitude, accuracy, deviceTime, imageUri, synced, retryCount, firstErrorAt, nextRetryAt, quarantineReason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('chk3', 'u1', 1, 1, 1, '2024', 'uri', 0, 0, 'err', 'next', 'reason');
      assert(true, 'Successfully inserted checkin with full V1 columns');
    } catch (e: any) {
      assert(false, 'Failed to insert full V1 checkin: ' + e.message);
    }
    
    try {
      db.prepare(`INSERT INTO attendances (eventId, userId, type, latitude, longitude, accuracy, deviceTime, synced, retryCount, firstErrorAt, nextRetryAt, quarantineReason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('att3', 'u1', 'START', 1, 1, 1, '2024', 0, 0, 'err', 'next', 'reason');
      assert(true, 'Successfully inserted attendance with full V1 columns');
    } catch (e: any) {
      assert(false, 'Failed to insert full V1 attendance: ' + e.message);
    }
    
    try {
      db.prepare(`INSERT INTO locations (eventId, userId, latitude, longitude, accuracy, speed, heading, deviceTime, synced, retryCount, firstErrorAt, nextRetryAt, quarantineReason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run('loc3', 'u1', 1, 1, 1, 0, 0, '2024', 0, 0, 'err', 'next', 'reason');
      assert(true, 'Successfully inserted location with full V1 columns');
    } catch (e: any) {
      assert(false, 'Failed to insert full V1 location: ' + e.message);
    }

  } catch (error: any) {
    console.error("Test error:", error);
    testsFailed++;
  } finally {
    process.exit(testsFailed > 0 ? 1 : 0);
  }
};

runTest();
