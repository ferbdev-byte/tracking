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
      latitude REAL,
      longitude REAL,
      accuracy REAL,
      deviceTime TEXT NOT NULL,
      imageUri TEXT,
      synced INTEGER DEFAULT 0,
      type TEXT DEFAULT 'REGULAR',
      locationUnavailable INTEGER DEFAULT 0
    );
  `);

  const addColumnIfMissing = async (t: any, table: string, col: string, type: string) => {
    const cols = await t.getAllAsync(`PRAGMA table_info(${table})`);
    if (!cols.some((c: any) => c.name.toLowerCase() === col.toLowerCase())) {
      await t.execAsync(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
    }
  };

  await addColumnIfMissing(txn, 'locations', 'userId', 'TEXT');
  await addColumnIfMissing(txn, 'attendances', 'userId', "TEXT NOT NULL DEFAULT ''");
  await addColumnIfMissing(txn, 'checkins', 'userId', 'TEXT');
  await addColumnIfMissing(txn, 'checkins', 'imageUri', 'TEXT');
  await addColumnIfMissing(txn, 'checkins', 'type', "TEXT DEFAULT 'REGULAR'");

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

// Cờ trong bộ nhớ để bảo đảm ensureTableSchemas chỉ chạy 1 lần duy nhất trong cùng phiên
let isSchemaMigrated = false;

export const ensureTableSchemas = async (d: SQLite.SQLiteDatabase) => {
  if (isSchemaMigrated) return;

  const addCol = async (table: string, col: string, def: string) => {
    try {
      const cols = await d.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
      if (!cols.some(c => c.name.toLowerCase() === col.toLowerCase())) {
        console.log(`[SQLite Migration] Adding missing column: ${table}.${col} (${def})`);
        await d.execAsync(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
      }
    } catch (err) {
      console.warn(`[SQLite Migration] Error checking/adding ${table}.${col}:`, err);
    }
  };

  try {
    // 1. Khởi tạo bảng nếu chưa có
    await d.execAsync(`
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
        userId TEXT NOT NULL DEFAULT '',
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
        latitude REAL,
        longitude REAL,
        accuracy REAL,
        deviceTime TEXT NOT NULL,
        imageUri TEXT,
        synced INTEGER DEFAULT 0,
        type TEXT DEFAULT 'REGULAR',
        locationUnavailable INTEGER DEFAULT 0
      );
    `);

    // 2. Tự động kiểm tra và thêm các cột bị thiếu vào bảng cũ của thiết bị
    // Bảng checkins
    await addCol('checkins', 'type', "TEXT DEFAULT 'REGULAR'");
    await addCol('checkins', 'imageUri', 'TEXT');
    await addCol('checkins', 'locationUnavailable', 'INTEGER DEFAULT 0');
    await addCol('checkins', 'userId', 'TEXT');
    await addCol('checkins', 'retryCount', 'INTEGER DEFAULT 0');
    await addCol('checkins', 'firstErrorAt', 'TEXT');
    await addCol('checkins', 'nextRetryAt', 'TEXT');
    await addCol('checkins', 'quarantineReason', 'TEXT');

    // Bảng attendances
    await addCol('attendances', 'userId', "TEXT NOT NULL DEFAULT ''");
    await addCol('attendances', 'retryCount', 'INTEGER DEFAULT 0');
    await addCol('attendances', 'firstErrorAt', 'TEXT');
    await addCol('attendances', 'nextRetryAt', 'TEXT');
    await addCol('attendances', 'quarantineReason', 'TEXT');

    // Bảng locations
    await addCol('locations', 'userId', 'TEXT');
    await addCol('locations', 'retryCount', 'INTEGER DEFAULT 0');
    await addCol('locations', 'firstErrorAt', 'TEXT');
    await addCol('locations', 'nextRetryAt', 'TEXT');
    await addCol('locations', 'quarantineReason', 'TEXT');
    // B251: insertLocation looks up the same user + time + coordinates before queueing a fix.
    await d.execAsync('CREATE INDEX IF NOT EXISTS idx_locations_user_time ON locations(userId, deviceTime)');

    isSchemaMigrated = true;
    console.log('[SQLite Migration] ensureTableSchemas completed successfully.');
  } catch (err) {
    console.error('[SQLite Migration] ensureTableSchemas failed:', err);
  }
};

export const initDatabase = () => {
  if (!initPromise) {
    initPromise = (async () => {
      // 1. Ensure migrations are structurally complete before any DB operations
      try {
        await ensureMigrated();
      } catch (err) {
        console.warn('[Database] ensureMigrated error, falling back to direct schema check:', err);
      }

      const d = await SQLite.openDatabaseAsync('tracking.db');
      await d.execAsync('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
      
      // 2. Chạy bổ sung cột an toàn (đặt cờ chỉ chạy 1 lần trong phiên)
      await ensureTableSchemas(d);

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
    // Privacy protection: clean up local checkin photos of synced records older than 24 hours
    const syncedWithPhotos = await db.getAllAsync<{ id: number; imageUri: string | null }>(`
      SELECT id, imageUri FROM checkins 
      WHERE synced = 1 AND imageUri IS NOT NULL AND (julianday('now') - julianday(deviceTime) > 1)
      LIMIT ${BATCH_SIZE}
    `);

    const deletedPhotoIds: number[] = [];
    for (const chk of syncedWithPhotos) {
      if (chk.imageUri) {
        try {
          const fileInfo = await FileSystem.getInfoAsync(chk.imageUri);
          if (fileInfo.exists) {
            await FileSystem.deleteAsync(chk.imageUri, { idempotent: true });
          }
          deletedPhotoIds.push(chk.id);
        } catch (e) {
          console.warn('[SQLite Cleanup] Error deleting synced checkin image:', chk.imageUri, e);
        }
      }
    }

    if (deletedPhotoIds.length > 0) {
      const placeholders = deletedPhotoIds.map(() => '?').join(',');
      await db.runAsync(`UPDATE checkins SET imageUri = NULL WHERE id IN (${placeholders})`, deletedPhotoIds);
    }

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

/**
 * Purge local sensitive photos of checkin records that have already been synced to cloud storage.
 * Minimizes sensitive biometric / facial photos kept on device disk.
 */
export const purgeSyncedCheckinPhotos = async (): Promise<void> => {
  try {
    const db = await initDatabase();
    const syncedPhotos = await db.getAllAsync<{ id: number; imageUri: string | null }>(`
      SELECT id, imageUri FROM checkins 
      WHERE synced = 1 AND imageUri IS NOT NULL
      LIMIT 100
    `);

    const purgedIds: number[] = [];
    for (const chk of syncedPhotos) {
      if (chk.imageUri) {
        try {
          const info = await FileSystem.getInfoAsync(chk.imageUri);
          if (info.exists) {
            await FileSystem.deleteAsync(chk.imageUri, { idempotent: true });
          }
          purgedIds.push(chk.id);
        } catch (e) {
          console.warn('[DataHygiene] Could not remove synced photo:', chk.imageUri, e);
        }
      }
    }

    if (purgedIds.length > 0) {
      const placeholders = purgedIds.map(() => '?').join(',');
      await db.runAsync(`UPDATE checkins SET imageUri = NULL WHERE id IN (${placeholders})`, purgedIds);
    }
  } catch (err) {
    console.error('[DataHygiene] Failed to purge synced checkin photos:', err);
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

      -- Release retryable locations from backoff immediately upon shift start
      UPDATE locations SET nextRetryAt = NULL, firstErrorAt = NULL WHERE synced = 0 AND nextRetryAt IS NOT NULL;
    `);
    console.log('[SQLite Cleanup] Reset quarantined (OUT_OF_SHIFT and MAX_RETRIES) records back to synced = 0.');
  } catch (error) {
    console.error('[SQLite Cleanup] Error resetting quarantined records:', error);
  }
};
