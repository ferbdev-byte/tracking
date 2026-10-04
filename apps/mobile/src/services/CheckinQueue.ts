import { initDatabase } from './Database';

export const initCheckinDatabase = initDatabase;

export const insertCheckin = async (
  eventId: string,
  userId: string,
  latitude: number,
  longitude: number,
  accuracy: number | null,
  deviceTime: string,
  imageUri: string,
  synced: number = 0
) => {
  const db = await initDatabase();

  // ensure schema handles imageUri if previously missing in some old migrations, though here we ignore for simplicity
  // Assuming 'imageUri' was added somewhere, or we just rely on standard schema. Wait, the original code had imageUri?
  // Let's add it to db schema if it was there.
  try { await db.execAsync('ALTER TABLE checkins ADD COLUMN imageUri TEXT;'); } catch (e) { }

  await db.runAsync(
    'INSERT INTO checkins (eventId, userId, latitude, longitude, accuracy, deviceTime, imageUri, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    eventId, userId, latitude, longitude, accuracy, deviceTime, imageUri, synced
  );
  console.log(`[SQLite Queue] Inserted checkin loc: lat=${latitude}, lng=${longitude}, ts=${deviceTime}, synced=${synced}`);
};

export const getUnsyncedCheckins = async (userId: string) => {
  const db = await initDatabase();
  // Quarantine checkins tried > 5 times or older than 48 hours
  await db.execAsync(`
    UPDATE checkins 
    SET synced = -1, quarantineReason = 'MAX_RETRIES' 
    WHERE synced = 0 AND (
      retryCount >= 5 OR 
      (firstErrorAt IS NOT NULL AND julianday('now') - julianday(firstErrorAt) > 2)
    )
  `);

  const allRows = await db.getAllAsync('SELECT * FROM checkins WHERE synced = 0 AND userId = ? AND (nextRetryAt IS NULL OR datetime("now") >= nextRetryAt) ORDER BY deviceTime ASC', userId);
  return allRows;
};

export const markCheckinsAsSynced = async (eventIds: string[]) => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`UPDATE checkins SET synced = 1 WHERE eventId IN (${placeholders})`, chunk);
  }
};

export const incrementCheckinRetries = async (eventIds: string[]) => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`
      UPDATE checkins 
      SET 
        retryCount = COALESCE(retryCount, 0) + 1,
        firstErrorAt = COALESCE(firstErrorAt, datetime('now')),
        nextRetryAt = datetime('now', '+' || (1 << COALESCE(retryCount, 0)) || ' minutes')
      WHERE eventId IN (${placeholders})
    `, chunk);
  }
};

export const markCheckinsAsFailed = async (eventIds: string[], reason: string = 'UNKNOWN') => {
  const db = await initDatabase();
  for (let i = 0; i < eventIds.length; i += 500) {
    const chunk = eventIds.slice(i, i + 500);
    const placeholders = chunk.map(() => '?').join(',');
    await db.runAsync(`UPDATE checkins SET synced = -1, quarantineReason = ? WHERE eventId IN (${placeholders})`, [reason, ...chunk]);
  }
};

export const getAllCheckins = async (userId: string) => {
  const db = await initDatabase();
  const allRows = await db.getAllAsync('SELECT * FROM checkins WHERE userId = ? ORDER BY deviceTime DESC', userId);
  return allRows;
};

export const getTodayCheckins = async (userId: string) => {
  const db = await initDatabase();
  const today = new Date().toISOString().split('T')[0];
  const allRows = await db.getAllAsync('SELECT * FROM checkins WHERE deviceTime LIKE ? AND userId = ? ORDER BY deviceTime DESC', `${today}%`, userId);
  return allRows;
};
