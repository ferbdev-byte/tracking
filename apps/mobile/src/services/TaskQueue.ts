import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import NetInfo from '@react-native-community/netinfo';
import * as SQLite from 'expo-sqlite';
import { getAuthToken } from './TokenStorage';
import { takesTasks } from '../navigation/roleGroups';

const TASKS_CACHE_KEY = '@tasks_cache';
let db: SQLite.SQLiteDatabase | null = null;
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

export interface TaskPoint {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  order: number;
  status: string;
}

export interface Task {
  id: string;
  name: string;
  description: string | null;
  status: string;
  points: TaskPoint[];
  createdAt: string;
  // Giao việc (04/11/2026): absent on older servers and cached lists.
  dueAt?: string | null;
  requirePhoto?: boolean;
  createdByName?: string | null;
  completedAt?: string | null;
  completionNote?: string | null;
  photoCount?: number;
}

export interface TaskLoad {
  tasks: Task[];
  /** true when the list comes from the on-device cache (offline or the request failed). */
  fromCache: boolean;
  offline: boolean;
  /** The request error, when the server could not be read (kept so the screen never shows it as "empty"). */
  error?: unknown;
}

/** Same network-then-cache behaviour as before, plus where the list came from. */
export const loadTasks = async (userId: string): Promise<TaskLoad> => {
  // NV1 (B258): the accountant takes no tasks and the server always answered 403 here, so do not ask
  const role = await AsyncStorage.getItem('user').then(u => JSON.parse(u || 'null')?.role).catch(() => null);
  if (!takesTasks(role)) return { tasks: [], fromCache: false, offline: false };
  const netState = await NetInfo.fetch();
  let error: unknown;
  if (netState.isConnected) {
    try {
      const token = await getAuthToken();
      const response = await axios.get(`${API_URL}/api/v1/tasks/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = response.data;
      await AsyncStorage.setItem(`${TASKS_CACHE_KEY}_${userId}`, JSON.stringify(data));
      return { tasks: data, fromCache: false, offline: false };
    } catch (e) {
      error = e;
      console.warn('Failed to fetch tasks from API, falling back to cache');
    }
  }

  // Fallback to cache
  const cached = await AsyncStorage.getItem(`${TASKS_CACHE_KEY}_${userId}`);
  return { tasks: cached ? JSON.parse(cached) : [], fromCache: !!cached, offline: !netState.isConnected, error };
};

export const fetchTasks = async (userId: string): Promise<Task[]> => (await loadTasks(userId)).tasks;

// Updates the server refused (400/403/404/409). They still leave the SQLite queue so later items are
// not blocked, but are kept here (per user) with the reason until the user retries or dismisses them.
const REJECTED_KEY = '@task_rejected_updates';
const REJECTED_LIMIT = 50;

export interface PendingTaskUpdate { type: 'TASK' | 'POINT'; targetId: string; status: string; timestamp: string }
export interface RejectedTaskUpdate extends PendingTaskUpdate {
  id: string;
  httpStatus: number;
  reason: string;
  serverMessage?: string;
  rejectedAt: string;
}

const REJECT_REASONS: Record<number, string> = {
  400: 'Dữ liệu không hợp lệ',
  403: 'Nhiệm vụ không còn được giao cho bạn',
  404: 'Nhiệm vụ hoặc điểm đến không còn trên máy chủ',
  409: 'Trạng thái đã được đổi trên máy chủ',
};

export const getRejectedTaskUpdates = async (userId: string): Promise<RejectedTaskUpdate[]> => {
  try {
    const raw = await AsyncStorage.getItem(`${REJECTED_KEY}_${userId}`);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const saveRejected = (userId: string, list: RejectedTaskUpdate[]) =>
  AsyncStorage.setItem(`${REJECTED_KEY}_${userId}`, JSON.stringify(list.slice(-REJECTED_LIMIT)));

export const dismissRejectedTaskUpdate = async (userId: string, id: string) =>
  saveRejected(userId, (await getRejectedTaskUpdates(userId)).filter(r => r.id !== id));

/** Puts a refused update back at the end of the queue and tries to send it now. */
export const retryRejectedTaskUpdate = async (userId: string, id: string) => {
  const item = (await getRejectedTaskUpdates(userId)).find(r => r.id === id);
  if (!item) return;
  await queueTaskUpdate(item.type, item.targetId, item.status, userId);
  await dismissRejectedTaskUpdate(userId, id);
  await syncTaskUpdates(userId);
};

/** Updates still waiting in the SQLite queue for this user (oldest first). */
export const listPendingTaskUpdates = async (userId: string): Promise<PendingTaskUpdate[]> => {
  if (!db) await initTaskQueue();
  return db!.getAllAsync<PendingTaskUpdate>(
    'SELECT type, targetId, status, timestamp FROM task_updates WHERE userId = ? ORDER BY id ASC',
    userId
  );
};

// Queueing updates when offline
export const initTaskQueue = async () => {
  if (db) return;
  db = await SQLite.openDatabaseAsync('fieldpulse.db');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS task_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId TEXT,
      type TEXT NOT NULL,
      targetId TEXT NOT NULL,
      status TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );
  `);

  try {
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(task_updates)');
    if (!cols.some(c => c.name.toLowerCase() === 'userid')) {
      await db.execAsync('ALTER TABLE task_updates ADD COLUMN userId TEXT;');
    }
  } catch (err) {
    console.warn('[TaskQueue Migration] Error checking/adding userId to task_updates:', err);
  }
};

export const queueTaskUpdate = async (
  type: 'TASK' | 'POINT',
  targetId: string,
  status: string,
  userId?: string | null
) => {
  if (!db) await initTaskQueue();
  let currentUserId = userId;
  if (!currentUserId) {
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        const parsed = JSON.parse(userData);
        currentUserId = parsed?.id || null;
      }
    } catch {}
  }
  const timestamp = new Date().toISOString();
  await db!.runAsync(
    `INSERT INTO task_updates (userId, type, targetId, status, timestamp) VALUES (?, ?, ?, ?, ?)`,
    currentUserId || null,
    type,
    targetId,
    status,
    timestamp
  );
};

// B260: one send at a time. The shift loop (syncAll), the app-level drain and a manual refresh all end here; a caller that
// arrives meanwhile waits for the running send, then looks at the queue again, so no update is sent twice at once.
let sending: Promise<void> | null = null;
export const syncTaskUpdates = async (currentUserId?: string | null): Promise<void> => {
  while (sending) await sending.catch(() => {});
  const run = sendQueuedTaskUpdates(currentUserId);
  sending = run;
  try { await run; } finally { if (sending === run) sending = null; }
};

const sendQueuedTaskUpdates = async (currentUserId?: string | null): Promise<void> => {
  let userId = currentUserId;
  if (!userId) {
    try {
      const userData = await AsyncStorage.getItem('user');
      if (userData) {
        const parsed = JSON.parse(userData);
        userId = parsed?.id || null;
      }
    } catch {}
  }

  if (!userId) {
    console.log('[TaskQueue] No userId provided or available in storage, skipping sync.');
    return;
  }

  if (!db) await initTaskQueue();
  const updates = await db!.getAllAsync<{ id: number; userId: string | null; type: string; targetId: string; status: string; timestamp: string }>(
    'SELECT * FROM task_updates WHERE userId = ? ORDER BY id ASC',
    userId
  );
  if (updates.length === 0) return;

  const token = await getAuthToken();
  if (!token) return;

  for (const update of updates) {
    try {
      const reqConfig = {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      };
      if (update.type === 'TASK') {
        await axios.put(`${API_URL}/api/v1/tasks/${update.targetId}/status`, { status: update.status }, reqConfig);
      } else if (update.type === 'POINT') {
        await axios.put(`${API_URL}/api/v1/tasks/points/${update.targetId}/status`, { status: update.status }, reqConfig);
      }
      await db!.runAsync('DELETE FROM task_updates WHERE id = ?', update.id);
    } catch (e: any) {
      const status = e?.response?.status;
      // 1. Lỗi mạng, 5xx, hoặc 401 (hết hạn token): giữ item và dừng hàng đợi
      if (!status || status >= 500 || status === 401) {
        console.warn(`[TaskQueue] Network/Server/Auth error (${status || 'NETWORK'}), keeping item ${update.id} and stopping sync:`, e?.message);
        break;
      }

      // 2. Lỗi 400, 403, 404, 409: Lỗi client vĩnh viễn (bad request, task không tồn tại, forbidden, conflict trạng thái)
      // Gỡ khỏi hàng đợi để tránh Head-of-Line Blocking, nhưng ghi lại kèm lý do để người dùng thấy và thử lại / bỏ.
      if ([400, 403, 404, 409].includes(status)) {
        console.error(`[TaskQueue] Permanent client error HTTP ${status} for update ${update.id}, moving to rejected list:`, e?.response?.data || e?.message);
        const serverMessage = e?.response?.data?.error ?? e?.response?.data?.message;
        try {
          const rejected = await getRejectedTaskUpdates(userId);
          rejected.push({
            id: `${update.id}-${Date.now()}`,
            type: update.type === 'POINT' ? 'POINT' : 'TASK',
            targetId: update.targetId,
            status: update.status,
            timestamp: update.timestamp,
            httpStatus: status,
            reason: REJECT_REASONS[status],
            serverMessage: typeof serverMessage === 'string' ? serverMessage : undefined,
            rejectedAt: new Date().toISOString(),
          });
          await saveRejected(userId, rejected);
        } catch (storeErr) {
          console.warn('[TaskQueue] Could not record rejected update; keeping it queued:', storeErr);
          break;
        }
        await db!.runAsync('DELETE FROM task_updates WHERE id = ?', update.id);
        continue;
      }

      // Đối với các lỗi HTTP client khác chưa phân loại: giữ item và dừng
      console.warn(`[TaskQueue] Unexpected HTTP ${status} for update ${update.id}, stopping sync:`, e?.message);
      break;
    }
  }
};
