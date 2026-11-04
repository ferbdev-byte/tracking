import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import uuid from 'react-native-uuid';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { getAuthToken } from './TokenStorage';
import { getGpsDiagnostic, getGpsDatabaseFullCounts, getOldestPendingTimestamp } from './DiagnosticHelper';
import { isBackgroundTrackingRunning } from './BackgroundTasks';
import { getIsSyncing } from './SyncService';
import { applyDeveloperUser, getDeveloperAccess, getDeveloperGeneration, getDeveloperUserId, registerDeveloperRequest } from './DeveloperAccessState';
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
let lastAttemptAt = 0;
let lastGeneration = -1;
export async function sendDeveloperSnapshot() {
  if (!getDeveloperAccess()) return;
  const generation = getDeveloperGeneration();
  if (lastGeneration === generation && Date.now() - lastAttemptAt < 60000) return;
  lastGeneration = generation; lastAttemptAt = Date.now();
  const controller = new AbortController(); const unregister = registerDeveloperRequest(controller);
  try {
    const userId = getDeveloperUserId();
    const [token, summary, counts, oldestPendingAt, backgroundRunning] = await Promise.all([
      getAuthToken(), getGpsDiagnostic(), getGpsDatabaseFullCounts(), getOldestPendingTimestamp(), isBackgroundTrackingRunning(),
    ]);
    if (!token || !userId || !getDeveloperAccess() || generation !== getDeveloperGeneration()) return;
    const key = `dev_device_${userId}`;
    let deviceId = await AsyncStorage.getItem(key);
    if (!deviceId) { deviceId = uuid.v4() as string; await AsyncStorage.setItem(key, deviceId); }
    const dropped: Record<string, number> = {};
    const allowedReasons = ['POLICY_BEFORE_WORK', 'POLICY_LUNCH_BREAK', 'POLICY_AFTER_WORK', 'NO_USER_ID', 'LOW_ACCURACY', 'SHIFT_ON_BREAK', 'DB_ERROR'];
    for (const item of summary.lastDropped) if (allowedReasons.includes(item.reason)) dropped[item.reason] = (dropped[item.reason] || 0) + 1;
    if (summary.lastDroppedCounts) {
      for (const reason of allowedReasons) {
        if (Number.isInteger(summary.lastDroppedCounts[reason]) && summary.lastDroppedCounts[reason] >= 0) dropped[reason] = summary.lastDroppedCounts[reason];
      }
    }
    const status = summary.lastSyncError?.status;
    const payload = { deviceId, capturedAt: new Date().toISOString(), appVersion: Constants.expoConfig?.version || 'unknown',
      runtimeVersion: Updates.runtimeVersion, updateId: Updates.updateId, channel: Updates.channel,
      ...counts, oldestPendingAt, lastSyncAt: summary.lastSyncAt, lastTaskRunAt: summary.lastTaskRunAt,
      lastSyncResult: summary.lastSyncResult, lastErrorStatus: Number.isInteger(status) && status >= 100 && status <= 599 ? status : null,
      backgroundRunning, isSyncing: getIsSyncing(), dropped, taskReceived: summary.lastDroppedCounts ? summary.lastReceived : null };
    if (!getDeveloperAccess() || generation !== getDeveloperGeneration()) return;
    await axios.post(`${API_URL}/api/v1/dev/snapshots`, payload, { headers: { Authorization: `Bearer ${token}` }, timeout: 5000, signal: controller.signal });
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && [401, 403, 404].includes(error.response?.status || 0)) applyDeveloperUser({}, generation);
    // Diagnostic upload never blocks or changes GPS queues, backoff or sync.
  } finally { unregister(); }
}
