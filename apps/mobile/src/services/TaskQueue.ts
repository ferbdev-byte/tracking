import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import NetInfo from '@react-native-community/netinfo';
import * as SQLite from 'expo-sqlite';
import { getAuthToken } from './TokenStorage';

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
}

export const fetchTasks = async (userId: string): Promise<Task[]> => {
  const netState = await NetInfo.fetch();
  if (netState.isConnected) {
    try {
      const token = await getAuthToken();
      const response = await axios.get(`${API_URL}/api/v1/tasks/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = response.data;
      await AsyncStorage.setItem(`${TASKS_CACHE_KEY}_${userId}`, JSON.stringify(data));
      return data;
    } catch (error) {
      console.warn('Failed to fetch tasks from API, falling back to cache');
    }
  }
  
  // Fallback to cache
  const cached = await AsyncStorage.getItem(`${TASKS_CACHE_KEY}_${userId}`);
  if (cached) {
    return JSON.parse(cached);
  }
  return [];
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

export const syncTaskUpdates = async (currentUserId?: string | null): Promise<void> => {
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
  const updates = await db!.getAllAsync<{ id: number; userId: string | null; type: string; targetId: string; status: string }>(
    'SELECT * FROM task_updates WHERE userId = ? ORDER BY id ASC',
    userId
  );
  if (updates.length === 0) return;

  const token = await getAuthToken();
  if (!token) return;

  for (const update of updates) {
    try {
      if (update.type === 'TASK') {
        await axios.put(`${API_URL}/api/v1/tasks/${update.targetId}/status`, { status: update.status }, {
          headers: { Authorization: `Bearer ${token}` }
        });
      } else if (update.type === 'POINT') {
        await axios.put(`${API_URL}/api/v1/tasks/points/${update.targetId}/status`, { status: update.status }, {
          headers: { Authorization: `Bearer ${token}` }
        });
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
      // Xóa item này để tránh Head-of-Line Blocking và tiếp tục xử lý các item phía sau trong hàng đợi
      if ([400, 403, 404, 409].includes(status)) {
        console.error(`[TaskQueue] Permanent client error HTTP ${status} for update ${update.id}, deleting to unblock queue:`, e?.response?.data || e?.message);
        await db!.runAsync('DELETE FROM task_updates WHERE id = ?', update.id);
        continue;
      }

      // Đối với các lỗi HTTP client khác chưa phân loại: giữ item và dừng
      console.warn(`[TaskQueue] Unexpected HTTP ${status} for update ${update.id}, stopping sync:`, e?.message);
      break;
    }
  }
};
