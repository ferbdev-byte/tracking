import AsyncStorage from '@react-native-async-storage/async-storage';
import { initDatabase } from './Database';

export const DIAGNOSTIC_STORAGE_KEY = 'last_gps_diagnostic';
export const DIAGNOSTIC_LOGS_KEY = 'gps_diagnostic_logs';
const MAX_LOGS = 200;

let diagnosticWrites: Promise<void> = Promise.resolve();
const serializeDiagnosticWrite = (write: () => Promise<void>): Promise<void> => {
  const pending = diagnosticWrites.then(write);
  diagnosticWrites = pending.catch(() => {});
  return pending;
};

export interface DroppedPointInfo {
  reason: string;
  timestamp: string;
  accuracy?: number | null;
}

export interface TaskRunInfo {
  received: number;
  valid: number;
  inserted: number;
  dropped: DroppedPointInfo[];
}

export interface SyncInfo {
  isSyncing: boolean;
  unsyncedCount: number;
  backoffRemainingMs: number;
  result: 'SUCCESS' | 'FAILED';
  error?: {
    status?: number;
    message?: string;
    quarantinedCount?: number;
    reason?: string;
  } | null;
}

export interface GpsDiagnosticSummary {
  lastTaskRunAt: string | null;
  lastReceived: number;
  lastValid: number;
  lastInserted: number;
  lastDropped: DroppedPointInfo[];
  lastDroppedCounts?: Record<string, number>;
  lastSyncAt: string | null;
  lastSyncResult: 'SUCCESS' | 'FAILED' | null;
  lastSyncError: any;
  unsyncedCount: number;
  quarantinedCount: number;
}

/**
 * Ghi 1 dòng log chẩn đoán vào hàng đợi (tối đa 50 dòng)
 */
export const appendDiagnosticLog = (line: string): Promise<void> => serializeDiagnosticWrite(async () => {
  try {
    const timeStr = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    const formattedLine = `[${timeStr}] ${line}`;
    const raw = await AsyncStorage.getItem(DIAGNOSTIC_LOGS_KEY);
    let list: string[] = raw ? JSON.parse(raw) : [];
    list.push(formattedLine);
    if (list.length > MAX_LOGS) {
      list = list.slice(list.length - MAX_LOGS);
    }
    await AsyncStorage.setItem(DIAGNOSTIC_LOGS_KEY, JSON.stringify(list));
  } catch {}
});

/**
 * Đọc 50 dòng log chẩn đoán gần nhất
 */
export const getDiagnosticLogs = async (): Promise<string[]> => {
  try {
    const raw = await AsyncStorage.getItem(DIAGNOSTIC_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

/**
 * Xóa toàn bộ dữ liệu log chẩn đoán
 */
export const clearDiagnosticData = (): Promise<void> => serializeDiagnosticWrite(async () => {
  try {
    await AsyncStorage.multiRemove([DIAGNOSTIC_STORAGE_KEY, DIAGNOSTIC_LOGS_KEY]);
  } catch {}
});

/**
 * Lấy số lượng bản ghi locations hiện tại trong SQLite theo trạng thái synced (0: chờ, 1: đã gửi, -1: cách ly)
 */
export const getGpsDatabaseFullCounts = async (): Promise<{ pending: number; synced: number; quarantined: number }> => {
  try {
    const db = await initDatabase();
    const rows: any[] = await db.getAllAsync('SELECT synced, count(*) as count FROM locations GROUP BY synced');
    let pending = 0;
    let synced = 0;
    let quarantined = 0;
    for (const r of rows) {
      if (r.synced === 0) pending = Number(r.count);
      else if (r.synced === 1) synced = Number(r.count);
      else if (r.synced === -1) quarantined = Number(r.count);
    }
    return { pending, synced, quarantined };
  } catch {
    return { pending: 0, synced: 0, quarantined: 0 };
  }
};

/**
 * Lấy mốc thời gian của điểm cũ nhất đang chờ gửi (synced = 0)
 */
export const getOldestPendingTimestamp = async (): Promise<string | null> => {
  try {
    const db = await initDatabase();
    const rows: any[] = await db.getAllAsync('SELECT MIN(deviceTime) as oldest FROM locations WHERE synced = 0');
    if (rows && rows.length > 0 && rows[0].oldest) {
      return String(rows[0].oldest);
    }
    return null;
  } catch {
    return null;
  }
};

/**
 * Lấy số lượng bản ghi locations hiện tại trong SQLite (synced = 0 và synced = -1)
 */
export const getGpsDatabaseCounts = async (): Promise<{ unsyncedCount: number; quarantinedCount: number }> => {
  try {
    const counts = await getGpsDatabaseFullCounts();
    return {
      unsyncedCount: counts.pending,
      quarantinedCount: counts.quarantined,
    };
  } catch (err) {
    return { unsyncedCount: 0, quarantinedCount: 0 };
  }
};

/**
 * Đọc bản tóm tắt chẩn đoán gần nhất
 */
export const getGpsDiagnostic = async (): Promise<GpsDiagnosticSummary> => {
  try {
    const raw = await AsyncStorage.getItem(DIAGNOSTIC_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {}

  return {
    lastTaskRunAt: null,
    lastReceived: 0,
    lastValid: 0,
    lastInserted: 0,
    lastDropped: [],
    lastSyncAt: null,
    lastSyncResult: null,
    lastSyncError: null,
    unsyncedCount: 0,
    quarantinedCount: 0,
  };
};

/**
 * Ghi nhận mỗi lần background task thức dậy
 */
export const recordDiagnosticTaskRun = (info: TaskRunInfo): Promise<void> => serializeDiagnosticWrite(async () => {
  try {
    const current = await getGpsDiagnostic();
    const counts = await getGpsDatabaseCounts();

    const updated: GpsDiagnosticSummary = {
      ...current,
      lastTaskRunAt: new Date().toISOString(),
      lastReceived: info.received,
      lastValid: info.valid,
      lastInserted: info.inserted,
      lastDroppedCounts: info.dropped.reduce<Record<string, number>>((counts, point) => { counts[point.reason] = (counts[point.reason] || 0) + 1; return counts; }, {}),
      lastDropped: info.dropped.slice(-20), // Giữ tối đa 20 điểm bị bỏ gần nhất
      unsyncedCount: counts.unsyncedCount,
      quarantinedCount: counts.quarantinedCount,
    };

    await AsyncStorage.setItem(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('[DiagnosticHelper] Failed to save task run diagnostic:', err);
  }
});

/**
 * Ghi nhận mỗi lần syncLocations chạy hoặc gặp lỗi
 */
export const recordDiagnosticSync = (info: SyncInfo): Promise<void> => serializeDiagnosticWrite(async () => {
  try {
    const current = await getGpsDiagnostic();
    const counts = await getGpsDatabaseCounts();

    const updated: GpsDiagnosticSummary = {
      ...current,
      lastSyncAt: new Date().toISOString(),
      lastSyncResult: info.result,
      lastSyncError: info.error ?? (info.result === 'SUCCESS' ? null : current.lastSyncError),
      unsyncedCount: counts.unsyncedCount,
      quarantinedCount: counts.quarantinedCount,
    };

    await AsyncStorage.setItem(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('[DiagnosticHelper] Failed to save sync diagnostic:', err);
  }
});
