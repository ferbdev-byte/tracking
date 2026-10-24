import { initDatabase } from './Database';

export { initDatabase };

export const insertLocation = async (
  eventId: string,
  userId: string | null,
  latitude: number,
  longitude: number,
  accuracy: number | null,
  speed: number | null,
  heading: number | null,
  deviceTime: string
) => {
  const db = await initDatabase();
  await db.runAsync(
    'INSERT INTO locations (eventId, userId, latitude, longitude, accuracy, speed, heading, deviceTime, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
    eventId, userId, latitude, longitude, accuracy, speed, heading, deviceTime
  );
  console.log(`[SQLite Queue] Inserted loc: lat=${latitude}, lng=${longitude}, ts=${deviceTime}`);
};

export const getUnsyncedLocations = async (userId: string) => {
  const db = await initDatabase();
  
  const allRows = await db.getAllAsync(
    `SELECT * FROM locations WHERE synced = 0 AND userId = ? AND (nextRetryAt IS NULL OR datetime('now') >= nextRetryAt) ORDER BY deviceTime ASC`, 
    userId
  );
  return allRows;
};

export const markAsSynced = async (eventIds: string[]) => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`UPDATE locations SET synced = 1 WHERE eventId IN (${placeholders})`, chunk);
  }
};

export const incrementLocationRetries = async (eventIds: string[]) => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`
      UPDATE locations 
      SET 
        retryCount = COALESCE(retryCount, 0) + 1,
        firstErrorAt = COALESCE(firstErrorAt, datetime('now')),
        nextRetryAt = CASE 
          WHEN COALESCE(retryCount, 0) = 0 THEN datetime('now', '+1 minutes')
          WHEN COALESCE(retryCount, 0) = 1 THEN datetime('now', '+2 minutes')
          WHEN COALESCE(retryCount, 0) = 2 THEN datetime('now', '+5 minutes')
          ELSE datetime('now', '+10 minutes')
        END
      WHERE eventId IN (${placeholders})
    `, chunk);
  }
};

export const markAsFailed = async (eventIds: string[], reason: string = 'UNKNOWN') => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`UPDATE locations SET synced = -1, quarantineReason = ? WHERE eventId IN (${placeholders})`, [reason, ...chunk]);
  }
};
