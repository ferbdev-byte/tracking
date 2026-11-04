import { gpsLocallyPaused } from './DeveloperGpsPrivacyState';
import { initDatabase } from './Database';

export const initAttendanceDatabase = initDatabase;

export const insertAttendanceEvent = async (
  eventId: string,
  userId: string,
  type: 'START' | 'END' | 'RESUME',
  latitude: number,
  longitude: number,
  accuracy: number | null,
  deviceTime: string,
  synced: number = 0
) => {
  if (await gpsLocallyPaused(userId, Date.parse(deviceTime))) { latitude = 0; longitude = 0; accuracy = null; }
  const db = await initDatabase();
  await db.runAsync(
    'INSERT INTO attendances (eventId, userId, type, latitude, longitude, accuracy, deviceTime, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    eventId, userId, type, latitude, longitude, accuracy, deviceTime, synced
  );
  console.log(`[SQLite Queue] Inserted attendance ${type} loc: lat=${latitude}, lng=${longitude}, ts=${deviceTime}`);
};

export const getUnsyncedAttendances = async (userId: string) => {
  const db = await initDatabase();
  


  const allRows = await db.getAllAsync(
    `SELECT * FROM attendances WHERE synced = 0 AND userId = ? AND (nextRetryAt IS NULL OR datetime('now') >= nextRetryAt) ORDER BY deviceTime ASC`,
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
        nextRetryAt = datetime('now', '+' || min(1 << min(COALESCE(retryCount, 0), 8), 5) || ' minutes')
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

/** Chỉ đọc: mốc vào/kết thúc ca trên máy này cho màn Lịch sử (bản đã đồng bộ được dọn sau 7 ngày). */
export const getAttendanceTimeline = async (userId: string): Promise<{ type: string; deviceTime: string }[]> => {
  const db = await initDatabase();
  return db.getAllAsync(`SELECT type, deviceTime FROM attendances WHERE userId = ? AND type IN ('START', 'END') ORDER BY deviceTime ASC`, userId);
};

export const hasPendingStartAttendance =async (userId: string): Promise<boolean> => {
  const db = await initDatabase();
  const row: any = await db.getFirstAsync(
    `SELECT COUNT(*) as count FROM attendances WHERE synced = 0 AND userId = ? AND type = 'START'`,
    userId
  );
  return (row?.count ?? 0) > 0;
};

