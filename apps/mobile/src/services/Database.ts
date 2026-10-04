import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export const initDatabase = () => {
  if (!initPromise) {
    initPromise = (async () => {
      const d = await SQLite.openDatabaseAsync('tracking.db');
      await d.execAsync('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

      // Init locations table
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
      `);

      // Init attendances table
      await d.execAsync(`
        CREATE TABLE IF NOT EXISTS attendances (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          eventId TEXT UNIQUE,
          userId TEXT NOT NULL,
          type TEXT NOT NULL, -- 'START' | 'END'
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          accuracy REAL,
          deviceTime TEXT NOT NULL,
          synced INTEGER DEFAULT 0
        );
      `);

      // Init checkins table
      await d.execAsync(`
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

      const addColumnIfMissing = async (d: SQLite.SQLiteDatabase, table: string, col: string, type: string) => {
        const cols = await d.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
        if (!cols.some(c => c.name === col)) {
          await d.execAsync(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
        }
      };

      await addColumnIfMissing(d, 'locations', 'userId', 'TEXT');
      await addColumnIfMissing(d, 'attendances', 'userId', "TEXT NOT NULL DEFAULT ''");
      await addColumnIfMissing(d, 'checkins', 'userId', 'TEXT');
      await addColumnIfMissing(d, 'checkins', 'imageUri', 'TEXT');

      await addColumnIfMissing(d, 'locations', 'retryCount', 'INTEGER DEFAULT 0');
      await addColumnIfMissing(d, 'locations', 'firstErrorAt', 'TEXT');
      await addColumnIfMissing(d, 'locations', 'nextRetryAt', 'TEXT');
      await addColumnIfMissing(d, 'locations', 'quarantineReason', 'TEXT');
      
      await addColumnIfMissing(d, 'attendances', 'retryCount', 'INTEGER DEFAULT 0');
      await addColumnIfMissing(d, 'attendances', 'firstErrorAt', 'TEXT');
      await addColumnIfMissing(d, 'attendances', 'nextRetryAt', 'TEXT');
      await addColumnIfMissing(d, 'attendances', 'quarantineReason', 'TEXT');

      await addColumnIfMissing(d, 'checkins', 'retryCount', 'INTEGER DEFAULT 0');
      await addColumnIfMissing(d, 'checkins', 'firstErrorAt', 'TEXT');
      await addColumnIfMissing(d, 'checkins', 'nextRetryAt', 'TEXT');
      await addColumnIfMissing(d, 'checkins', 'quarantineReason', 'TEXT');

      // Migrate existing legacy quarantined records that have no quarantineReason to OUT_OF_SHIFT
      await d.execAsync(`
        UPDATE locations SET quarantineReason = 'OUT_OF_SHIFT' WHERE synced = -1 AND quarantineReason IS NULL;
        UPDATE attendances SET quarantineReason = 'OUT_OF_SHIFT' WHERE synced = -1 AND quarantineReason IS NULL;
        UPDATE checkins SET quarantineReason = 'OUT_OF_SHIFT' WHERE synced = -1 AND quarantineReason IS NULL;
      `);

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
  try {
    // 1. Delete synced locations older than 7 days, and quarantined (-1) locations older than 30 days
    await db.execAsync(`
      DELETE FROM locations WHERE synced = 1 AND julianday('now') - julianday(deviceTime) > 7;
      DELETE FROM locations WHERE synced = -1 AND julianday('now') - julianday(deviceTime) > 30;
    `);

    // 2. Delete synced attendances older than 7 days. Never auto-delete quarantined (-1).
    await db.execAsync(`
      DELETE FROM attendances WHERE synced = 1 AND julianday('now') - julianday(deviceTime) > 7;
    `);

    // 3. Delete synced checkins older than 7 days and remove their image files. Never auto-delete quarantined (-1).
    const oldCheckins = await db.getAllAsync<{ id: number; imageUri: string | null }>(`
      SELECT id, imageUri FROM checkins WHERE synced = 1 AND julianday('now') - julianday(deviceTime) > 7
    `);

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

    if (oldCheckins.length > 0) {
      const ids = oldCheckins.map(c => c.id).join(',');
      await db.runAsync(`DELETE FROM checkins WHERE id IN (${ids})`);
    }

    console.log('[SQLite Cleanup] Cleaned up old records and images.');
  } catch (error) {
    console.error('[SQLite Cleanup] Error cleaning old data:', error);
  }
};

export const resetQuarantinedRecords = async () => {
  const db = await initDatabase();
  try {
    await db.execAsync(`
      UPDATE locations SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'OUT_OF_SHIFT';
      UPDATE checkins SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'OUT_OF_SHIFT';
      UPDATE attendances SET synced = 0, retryCount = 0, firstErrorAt = NULL, nextRetryAt = NULL, quarantineReason = NULL WHERE synced = -1 AND quarantineReason = 'OUT_OF_SHIFT';
    `);
    console.log('[SQLite Cleanup] Reset quarantined (OUT_OF_SHIFT) records back to synced = 0.');
  } catch (error) {
    console.error('[SQLite Cleanup] Error resetting quarantined records:', error);
  }
};
