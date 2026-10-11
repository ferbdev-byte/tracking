import * as SQLite from 'expo-sqlite';
import { ensureMigrated } from './StorageMigration';

let db: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export const applySchemaV1 = async (txn: any) => {
  // Init locations table
  await txn.execAsync(`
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
  `);

  // Init attendances table
  await txn.execAsync(`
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
  `);

  // Init checkins table
  await txn.execAsync(`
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

  const addColumnIfMissing = async (t: any, table: string, col: string, type: string) => {
    const cols = await t.getAllAsync(`PRAGMA table_info(${table})`);
    if (!cols.some((c: any) => c.name === col)) {
      await t.execAsync(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
    }
  };

  await addColumnIfMissing(txn, 'locations', 'userId', 'TEXT');
  await addColumnIfMissing(txn, 'attendances', 'userId', "TEXT NOT NULL DEFAULT ''");
  await addColumnIfMissing(txn, 'checkins', 'userId', 'TEXT');
  await addColumnIfMissing(txn, 'checkins', 'imageUri', 'TEXT');

  await addColumnIfMissing(txn, 'locations', 'retryCount', 'INTEGER DEFAULT 0');
  await addColumnIfMissing(txn, 'locations', 'firstErrorAt', 'TEXT');
  await addColumnIfMissing(txn, 'locations', 'nextRetryAt', 'TEXT');
  await addColumnIfMissing(txn, 'locations', 'quarantineReason', 'TEXT');
  
  await addColumnIfMissing(txn, 'attendances', 'retryCount', 'INTEGER DEFAULT 0');
  await addColumnIfMissing(txn, 'attendances', 'firstErrorAt', 'TEXT');
  await addColumnIfMissing(txn, 'attendances', 'nextRetryAt', 'TEXT');
  await addColumnIfMissing(txn, 'attendances', 'quarantineReason', 'TEXT');

  await addColumnIfMissing(txn, 'checkins', 'retryCount', 'INTEGER DEFAULT 0');
  await addColumnIfMissing(txn, 'checkins', 'firstErrorAt', 'TEXT');
  await addColumnIfMissing(txn, 'checkins', 'nextRetryAt', 'TEXT');
  await addColumnIfMissing(txn, 'checkins', 'quarantineReason', 'TEXT');
  await addColumnIfMissing(txn, 'checkins', 'locationUnavailable', 'INTEGER DEFAULT 0');

  // Migrate existing legacy quarantined records that have no quarantineReason to OUT_OF_SHIFT
  await txn.execAsync(`
    UPDATE locations SET quarantineReason = 'OUT_OF_SHIFT' WHERE synced = -1 AND quarantineReason IS NULL;
    UPDATE attendances SET quarantineReason = 'OUT_OF_SHIFT' WHERE synced = -1 AND quarantineReason IS NULL;
    UPDATE checkins SET quarantineReason = 'OUT_OF_SHIFT' WHERE synced = -1 AND quarantineReason IS NULL;
  `);
};

export const initDatabase = () => {
  if (!initPromise) {
    initPromise = (async () => {
      // 1. Ensure migrations are structurally complete before any DB operations
      await ensureMigrated();

      const d = await SQLite.openDatabaseAsync('tracking.db');
      await d.execAsync('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
      
      db = d;
      return d;
    })().catch(e => {
      initPromise = null;
      throw e;
    });
  }
  return initPromise;
};

import * as FileSystem from 'expo-file-system';

export const cleanOldData = async () => {
  const db = await initDatabase();
  const BATCH_SIZE = 2000;
  let hasError = false;

  try {
    while (true) {
      const result = await db.runAsync(`
        DELETE FROM locations 
        WHERE rowid IN (
          SELECT rowid FROM locations 
          WHERE synced = 1 AND julianday('now') - julianday(deviceTime) > 7 
          LIMIT ${BATCH_SIZE}
        )
      `);
      if (result.changes === 0) break;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  } catch (error) {
    hasError = true;
    console.error('[SQLite Cleanup] Error cleaning locations:', error);
  }

  try {
    while (true) {
      const result = await db.runAsync(`
        DELETE FROM attendances 
        WHERE rowid IN (
          SELECT rowid FROM attendances 
          WHERE synced = 1 AND julianday('now') - julianday(deviceTime) > 7 
          LIMIT ${BATCH_SIZE}
        )
      `);
      if (result.changes === 0) break;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  } catch (error) {
    hasError = true;
    console.error('[SQLite Cleanup] Error cleaning attendances:', error);
  }

  try {
    while (true) {
      const oldCheckins = await db.getAllAsync<{ id: number; imageUri: string | null }>(`
        SELECT id, imageUri FROM checkins 
        WHERE synced = 1 AND julianday('now') - julianday(deviceTime) > 7 
        LIMIT ${BATCH_SIZE}
      `);

      if (oldCheckins.length === 0) break;

      for (const chk of oldCheckins) {
        if (chk.imageUri) {
          try {
            const fileInfo = await FileSystem.getInfoAsync(chk.imageUri);
            if (fileInfo.exists) {
              await FileSystem.deleteAsync(chk.imageUri, { idempotent: true });
            }
          } catch (e) {
            console.warn('[SQLite Cleanup] Error deleting image:', chk.imageUri, e);
          }
        }
      }

      const placeholders = oldCheckins.map(() => '?').join(',');
      const ids = oldCheckins.map(c => c.id);
      await db.runAsync(`DELETE FROM checkins WHERE id IN (${placeholders})`, ids);
      
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  } catch (error) {
    hasError = true;
    console.error('[SQLite Cleanup] Error cleaning checkins:', error);
  }

  if (!hasError) {
    console.log('[SQLite Cleanup] Cleaned up old records and images.');
  }
};

export const resetQuarantinedRecords = async () => {
  const db = await initDatabase();
  try {
    await db.execAsync(`
      UPDATE locations SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'OUT_OF_SHIFT';
      UPDATE checkins SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'OUT_OF_SHIFT';
      UPDATE attendances SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'OUT_OF_SHIFT';
      
      UPDATE locations SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'MAX_RETRIES';
      UPDATE checkins SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'MAX_RETRIES';
      UPDATE attendances SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'MAX_RETRIES';
    `);
    console.log('[SQLite Cleanup] Reset quarantined (OUT_OF_SHIFT and MAX_RETRIES) records back to synced = 0.');
  } catch (error) {
    console.error('[SQLite Cleanup] Error resetting quarantined records:', error);
  }
};
