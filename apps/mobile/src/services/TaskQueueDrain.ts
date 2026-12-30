import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, DeviceEventEmitter } from 'react-native';
import { listPendingTaskUpdates, syncTaskUpdates } from './TaskQueue';
import { keptCountFor as keptPapers, sendKeptPapers } from '../api/papers';
import { keptCount as keptReceipts, sendKept as sendKeptReceipts } from '../accounting/receiptFlow';

// B260: task updates, scanned papers and receipt photos queued while offline left only when the app opened Hôm nay or through
// syncAll (shift only). This drain is app-wide and shift-free. It sends those three queues and nothing else:
// no location, attendance or check-in code is imported here.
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
  // after the pauses are used up (and two more at the longest), look only every 10 minutes: a refused paper stays on the phone
  const retryPause = () => { const i = failures++; return i >= backoff.length + 2 ? 600000 : backoff[Math.min(i, backoff.length - 1)]; };
  const waiting = async (uid: string) => (await listPendingTaskUpdates(uid)).length + (await keptPapers(uid)) + (await keptReceipts(uid));
  const sendAll = async (uid: string) => {
    await syncTaskUpdates(uid);
    await sendKeptPapers().catch(() => {});
    await sendKeptReceipts(uid).catch(() => {});
  };

  const run = async () => {
    if (stopped) return;
    if (running) { again = true; return; } // a trigger arrived mid-run: go round once more right after
    running = true;
    let next = idleMs;
    try {
      const uid = await userId();
      if (!uid) { failures = 0; lastCount = 0; return; }
      const before = await waiting(uid);
      settle(before);
      if (before === 0) { failures = 0; return; }
      const net = await NetInfo.fetch().catch(() => ({ isConnected: true }));
      if (net.isConnected === false) return; // the NetInfo listener wakes us when it comes back
      await sendAll(uid);
      const after = await waiting(uid);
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
