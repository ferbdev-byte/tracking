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
      type TEXT NOT NULL,
      targetId TEXT NOT NULL,
      status TEXT NOT NULL,
      timestamp TEXT NOT NULL
    );
  `);
};

export const queueTaskUpdate = async (type: 'TASK' | 'POINT', targetId: string, status: string) => {
  if (!db) await initTaskQueue();
  const timestamp = new Date().toISOString();
  await db!.runAsync(
    `INSERT INTO task_updates (type, targetId, status, timestamp) VALUES (?, ?, ?, ?)`,
    type, targetId, status, timestamp
  );
};

export const syncTaskUpdates = async (): Promise<void> => {
  if (!db) await initTaskQueue();
  const updates = await db!.getAllAsync<{ id: number; type: string; targetId: string; status: string }>('SELECT * FROM task_updates ORDER BY id ASC');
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
    } catch (e) {
      console.error(`Failed to sync task update ${update.id}`, e);
      break; // Stop syncing on first error
    }
  }
};
