import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, DeviceEventEmitter } from 'react-native';
import { listPendingTaskUpdates, syncTaskUpdates } from './TaskQueue';

// B260: task updates queued while offline used to leave only through syncAll, which runs only during a shift. This drain
// is app-wide and shift-free. It sends task updates only: no location, attendance or check-in code is imported here.
export const TASK_QUEUE_DRAINED = 'task_queue_drained';

const IDLE_MS = 30000; // cheap look at the local queue while nothing is waiting or the phone is offline
const BACKOFF_MS = [5000, 10000, 20000, 40000, 60000];

export function startTaskQueueDrain(opts: { idleMs?: number; backoffMs?: number[] } = {}): () => void {
  const idleMs = opts.idleMs ?? IDLE_MS;
  const backoff = opts.backoffMs ?? BACKOFF_MS;
  let stopped = false, running = false, again = false, failures = 0, lastCount = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  // Screens reload when the queue goes from waiting to empty, whoever emptied it (this drain or the shift loop).
  const settle = (count: number) => {
    if (lastCount > 0 && count === 0) DeviceEventEmitter.emit(TASK_QUEUE_DRAINED);
    lastCount = count;
  };
  const userId = async (): Promise<string | null> => {
    try { const raw = await AsyncStorage.getItem('user'); return raw ? JSON.parse(raw)?.id ?? null : null; } catch { return null; }
  };
  const schedule = (ms: number) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { void run(); }, ms);
  };
  const retryPause = () => backoff[Math.min(failures++, backoff.length - 1)];

  const run = async () => {
    if (stopped) return;
    if (running) { again = true; return; } // a trigger arrived mid-run: go round once more right after
    running = true;
    let next = idleMs;
    try {
      const uid = await userId();
      if (!uid) { failures = 0; lastCount = 0; return; }
      const before = (await listPendingTaskUpdates(uid)).length;
      settle(before);
      if (before === 0) { failures = 0; return; }
      const net = await NetInfo.fetch().catch(() => ({ isConnected: true }));
      if (net.isConnected === false) return; // the NetInfo listener wakes us when it comes back
      await syncTaskUpdates(uid);
      const after = (await listPendingTaskUpdates(uid)).length;
      settle(after);
      if (after > 0) next = after < before ? backoff[0] : retryPause();
      else failures = 0;
    } catch {
      next = retryPause();
    } finally {
      running = false;
      schedule(again ? 0 : next);
      again = false;
    }
  };
  const kick = () => { failures = 0; if (timer) clearTimeout(timer); void run(); };

  const unsubscribeNet = NetInfo.addEventListener(state => { if (state.isConnected) kick(); });
  const appState = AppState.addEventListener('change', state => { if (state === 'active') kick(); });
  void run();
  return () => { stopped = true; if (timer) clearTimeout(timer); unsubscribeNet(); appState.remove(); };
}
