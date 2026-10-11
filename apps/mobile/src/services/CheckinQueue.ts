import { initDatabase } from './Database';

export const initCheckinDatabase = initDatabase;

export const insertCheckin = async (
  eventId: string,
  userId: string,
  latitude: number | null,
  longitude: number | null,
  accuracy: number | null,
  deviceTime: string,
  imageUri: string,
  synced: number = 0,
  type: string = 'REGULAR',
  locationUnavailable: number = 0
) => {
  const db = await initDatabase();

  const isLocUnavailable = locationUnavailable === 1 || latitude === null || longitude === null;
  const safeLat = isLocUnavailable ? null : latitude;
  const safeLng = isLocUnavailable ? null : longitude;
  const safeUnavailable = isLocUnavailable ? 1 : 0;

  try {
    await db.runAsync(
      'INSERT INTO checkins (eventId, userId, latitude, longitude, accuracy, deviceTime, imageUri, synced, type, locationUnavailable) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      eventId, userId, safeLat, safeLng, accuracy, deviceTime, imageUri, synced, type, safeUnavailable
    );
    console.log(`[SQLite Queue] Inserted checkin: lat=${safeLat}, lng=${safeLng}, ts=${deviceTime}, synced=${synced}, type=${type}, locationUnavailable=${safeUnavailable}`);
  } catch (err: any) {
    const errMsg = String(err?.message || '');
    if (errMsg.includes('no column named')) {
      console.warn('[SQLite Queue] Missing column detected on insert, running emergency patch:', errMsg);
      try {
        await db.execAsync(`
          ALTER TABLE checkins ADD COLUMN type TEXT DEFAULT 'REGULAR';
          ALTER TABLE checkins ADD COLUMN locationUnavailable INTEGER DEFAULT 0;
          ALTER TABLE checkins ADD COLUMN imageUri TEXT;
        `);
      } catch {}
      // Thử lại lần 2
      await db.runAsync(
        'INSERT INTO checkins (eventId, userId, latitude, longitude, accuracy, deviceTime, imageUri, synced, type, locationUnavailable) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        eventId, userId, safeLat, safeLng, accuracy, deviceTime, imageUri, synced, type, safeUnavailable
      );
      return;
    }

    // Nếu bảng SQLite cũ có NOT NULL constraint trên cột latitude/longitude
    if (errMsg.includes('NOT NULL')) {
      console.warn('[SQLite Queue] NOT NULL constraint on latitude/longitude, fallback inserting with 0,0 and locationUnavailable=1');
      await db.runAsync(
        'INSERT INTO checkins (eventId, userId, latitude, longitude, accuracy, deviceTime, imageUri, synced, type, locationUnavailable) VALUES (?, ?, 0, 0, ?, ?, ?, ?, ?, 1)',
        eventId, userId, accuracy, deviceTime, imageUri, synced, type
      );
    } else {
      throw err;
    }
  }
};

export const getUnsyncedCheckins = async (userId: string) => {
  const db = await initDatabase();
  const allRows = await db.getAllAsync(`SELECT * FROM checkins WHERE synced = 0 AND userId = ? AND (nextRetryAt IS NULL OR datetime('now') >= nextRetryAt) ORDER BY deviceTime ASC`, userId);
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
        nextRetryAt = datetime('now', '+' || min(1 << min(COALESCE(retryCount, 0), 8), 5) || ' minutes')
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
