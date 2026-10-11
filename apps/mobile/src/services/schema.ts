import * as SQLite from 'expo-sqlite';

export const applySchemaV1 = async (txn: SQLite.SQLiteDatabase) => {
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
      userId TEXT NOT NULL DEFAULT '',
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

  const addColumnIfMissing = async (t: SQLite.SQLiteDatabase, table: string, col: string, type: string) => {
    const cols = await t.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    if (!cols.some(c => c.name.toLowerCase() === col.toLowerCase())) {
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
