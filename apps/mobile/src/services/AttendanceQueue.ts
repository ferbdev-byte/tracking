import { initDatabase } from './Database';

export const initAttendanceDatabase = initDatabase;

export const insertAttendanceEvent = async (
  eventId: string,
  userId: string,
  type: 'START' | 'END',
  latitude: number,
  longitude: number,
  accuracy: number | null,
  deviceTime: string,
  synced: number = 0
) => {
  const db = await initDatabase();
  await db.runAsync(
    'INSERT INTO attendances (eventId, userId, type, latitude, longitude, accuracy, deviceTime, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    eventId, userId, type, latitude, longitude, accuracy, deviceTime, synced
  );
  console.log(`[SQLite Queue] Inserted attendance ${type} loc: lat=${latitude}, lng=${longitude}, ts=${deviceTime}`);
};

export const getUnsyncedAttendances = async (userId: string) => {
  const db = await initDatabase();
  
  // Quarantine logic
  await db.execAsync(`
    UPDATE attendances 
    SET synced = -1, quarantineReason = 'MAX_RETRIES' 
    WHERE synced = 0 AND (
      retryCount >= 5 OR 
      (firstErrorAt IS NOT NULL AND julianday('now') - julianday(firstErrorAt) > 2)
    )
  `);

  const allRows = await db.getAllAsync(
    'SELECT * FROM attendances WHERE synced = 0 AND userId = ? AND (nextRetryAt IS NULL OR datetime("now") >= nextRetryAt) ORDER BY deviceTime ASC',
    userId
  );
  return allRows;
};

export const incrementAttendanceRetries = async (eventIds: string[]) => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`
      UPDATE attendances 
      SET 
        retryCount = COALESCE(retryCount, 0) + 1,
        firstErrorAt = COALESCE(firstErrorAt, datetime('now')),
        nextRetryAt = datetime('now', '+' || (1 << COALESCE(retryCount, 0)) || ' minutes')
      WHERE eventId IN (${placeholders})
    `, chunk);
  }
};

export const markAttendancesAsFailed = async (eventIds: string[], reason: string = 'UNKNOWN') => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`UPDATE attendances SET synced = -1, quarantineReason = ? WHERE eventId IN (${placeholders})`, [reason, ...chunk]);
  }
};

export const markAttendancesAsSynced = async (eventIds: string[]) => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`UPDATE attendances SET synced = 1 WHERE eventId IN (${placeholders})`, chunk);
  }
};
