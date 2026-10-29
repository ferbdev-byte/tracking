import axios from 'axios';
import { DeviceEventEmitter } from 'react-native';
import { getAuthToken } from './TokenStorage';
import { getDeveloperAccess, getDeveloperGeneration, getDeveloperUserId, registerDeveloperRequest } from './DeveloperAccessState';
import { readGpsPause, saveGpsPause } from './DeveloperGpsPrivacyState';
import { startBackgroundTracking, stopBackgroundTracking } from './BackgroundTasks';
import { canCollectLocation } from './ShiftPrivacy';
import { connectSocket } from './SocketClient';
import { startHeartbeatService } from './HeartbeatService';
import { startSyncInterval, syncAll } from './SyncService';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
let commandRevision = 0;
let commands: Promise<void> = Promise.resolve();
export async function developerGpsPause(paused?: boolean, retryRecovery = false) {
  const id = getDeveloperUserId(), generation = getDeveloperGeneration();
  const revision = paused === undefined ? commandRevision : ++commandRevision;
  const controller = new AbortController();
  const ensure = () => {
    if (!id || !getDeveloperAccess() || generation !== getDeveloperGeneration() || revision !== commandRevision || controller.signal.aborted) throw new Error('ACCESS_REVOKED');
  };
  ensure();
  const previous = commands;
  let release!: () => void;
  commands = new Promise<void>(resolve => { release = resolve; });
  const unregister = registerDeveloperRequest(controller);
  try {
    if (paused === true) {
      await saveGpsPause(id!, true, true);
      DeviceEventEmitter.emit('developer_gps_privacy_changed', { paused: true });
      await stopBackgroundTracking();
    }
    await previous; ensure();
    if (paused === true) await saveGpsPause(id!, true, true);
    const local = await readGpsPause(id!);
    const desired = paused === undefined && local.pending ? true : paused;
    const token = await getAuthToken(); ensure();
    const openStart = local.windows.find(window => window.end === undefined)?.start;
    const pausedSince = openStart ? Math.max(openStart, Date.now() - 36 * 3600000) : undefined;
    const config = { timeout: 10000, signal: controller.signal, headers: { Authorization: `Bearer ${token}` } };
    // A pending offline pause must reach the ledger before resume can close its interval.
    if (desired === false && local.pending) {
      await axios.post(`${API_URL}/api/v1/dev/gps-privacy`, { paused: true, pausedSince: pausedSince ? new Date(pausedSince).toISOString() : undefined }, config);
      ensure();
    }
    const { data } = await axios.request({ url: `${API_URL}/api/v1/dev/gps-privacy`, method: desired === undefined ? 'GET' : 'POST',
      data: desired === undefined ? undefined : { paused: desired, pausedSince: desired && pausedSince ? new Date(pausedSince).toISOString() : undefined }, ...config });
    ensure();
    if (data.userId !== id || typeof data.paused !== 'boolean') throw new Error('INVALID_STATE');
    await saveGpsPause(id!, data.paused, false);
    let recovery: 'not_requested' | 'started' | 'blocked' | 'failed' = 'not_requested';
    if (!data.paused && (paused === false || local.paused || retryRecovery)) {
      if (!await canCollectLocation(Date.now(), id)) recovery = 'blocked';
      else {
        try {
          ensure();
          const started = await startBackgroundTracking();
          ensure();
          if (started && await canCollectLocation(Date.now(), id)) {
            void connectSocket();
            startHeartbeatService();
            startSyncInterval(id!);
            void syncAll(id!).catch(() => {});
            recovery = 'started';
          } else recovery = 'failed';
        } catch { ensure(); recovery = 'failed'; }
      }
    }
    if (local.paused !== data.paused || recovery === 'started') DeviceEventEmitter.emit('developer_gps_privacy_changed', { paused: data.paused, nativeReady: recovery === 'started' });
    if (data.paused) await stopBackgroundTracking();
    return { paused: data.paused as boolean, recovery };
  } finally { unregister(); release(); }
}
