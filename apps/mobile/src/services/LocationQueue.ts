import { initDatabase } from './Database';
import { canCollectLocation } from './ShiftPrivacy';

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
  if (!await canCollectLocation(Date.parse(deviceTime), userId)) return false;
  const db = await initDatabase();
  // B251: the same fix delivered twice (a restarted task, the screen watcher) is queued once: one row per user + time + coordinates.
  const result = await db.runAsync(
    'INSERT INTO locations (eventId, userId, latitude, longitude, accuracy, speed, heading, deviceTime, synced) SELECT ?, ?, ?, ?, ?, ?, ?, ?, 0 WHERE NOT EXISTS (SELECT 1 FROM locations WHERE userId IS ? AND deviceTime = ? AND latitude = ? AND longitude = ?)',
    eventId, userId, latitude, longitude, accuracy, speed, heading, deviceTime, userId, deviceTime, latitude, longitude
  );
  if (result && result.changes === 0) return false;
};

export const getUnsyncedLocations = async (userId: string) => {
  const db = await initDatabase();
  
  const allRows = await db.getAllAsync(
    `SELECT * FROM locations WHERE synced = 0 AND userId = ? AND (nextRetryAt IS NULL OR datetime('now') >= nextRetryAt) ORDER BY deviceTime ASC`, 
    userId
  );
  return allRows;
};

/** Read-only count for Hôm nay: points this user recorded since `sinceIso` (synced rows stay 7 days). */
export const countLocationsSince = async (userId: string, sinceIso: string): Promise<number> => {
  const db = await initDatabase();
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM locations WHERE userId = ? AND deviceTime >= ?', userId, sinceIso);
  return Number(row?.n) || 0;
};

export const markAsSynced = async (eventIds: string[]) => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`UPDATE locations SET synced = 1 WHERE eventId IN (${placeholders})`, chunk);
  }
};

/**
 * Backoff purely for 409 retryable locations (waiting for shift to start).
 * Does NOT increment network retryCount, completely preventing premature MAX_RETRIES quarantine.
 * Backoff progression: 1m -> 2m -> 5m -> max 10m based on elapsed duration since firstErrorAt.
 */
export const applyLocationRetryableBackoff = async (eventIds: string[]) => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`
      UPDATE locations 
      SET 
        firstErrorAt = COALESCE(firstErrorAt, datetime('now')),
        nextRetryAt = CASE 
          WHEN firstErrorAt IS NULL OR (strftime('%s', 'now') - strftime('%s', firstErrorAt)) < 60 THEN datetime('now', '+1 minutes')
          WHEN (strftime('%s', 'now') - strftime('%s', firstErrorAt)) < 180 THEN datetime('now', '+2 minutes')
          WHEN (strftime('%s', 'now') - strftime('%s', firstErrorAt)) < 480 THEN datetime('now', '+5 minutes')
          ELSE datetime('now', '+10 minutes')
        END
      WHERE eventId IN (${placeholders})
    `, chunk);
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
