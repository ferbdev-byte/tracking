import { spawn, spawnSync } from 'child_process';
import { randomUUID } from 'crypto';

const HEALTH_URL = 'http://127.0.0.1:4000/health';

/** GET /health on port 4000: null when nothing answers, else the status and the `instance` id the server echoes. */
async function health(): Promise<{ status: number; instance?: string } | null> {
  try {
    const res = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(2000) });
    const body = await res.json().catch(() => null);
    return { status: res.status, instance: body?.instance };
  } catch {
    return null;
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/**
 * The API on port 4000 for HTTP tests, always one this test starts: `npx tsx src/index.ts` with `env`, API_LISTEN_HOST=127.0.0.1 and a random
 * API_TEST_INSTANCE_ID, polled until /health answers 200 with that id (90 s). Port 4000 already answering, a 200 with
 * another id, or the server exiting first ends the test with exit 1: a leftover API, another worktree's code or another
 * env must never run in its place. Returns a stop function; on Windows shell:true spawns cmd.exe, so the whole tree is
 * killed with taskkill, or the server would outlive the test and hold port 4000 for the next file.
 */
export async function startApiServer(env: NodeJS.ProcessEnv = process.env): Promise<() => void> {
  if (await health()) fail('Cổng 4000 đang có server không do bài này bật (API sót lại, worktree hay phiên khác). Bài không chạy trên server lạ: tắt server đó (netstat -ano | findstr :4000) rồi chạy lại.');
  const instance = randomUUID();
  const child = spawn('npx', ['--yes', 'tsx', 'src/index.ts'], { cwd: process.cwd(), shell: true, env: { ...env, API_LISTEN_HOST: '127.0.0.1', API_TEST_INSTANCE_ID: instance }, stdio: 'inherit' });
  const stop = () => {
    if (!child.pid || child.exitCode !== null) return;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill();
  };
  for (const end = Date.now() + 90000; Date.now() < end;) {
    const h = await health();
    if (h?.status === 200 && h.instance === instance) return stop;
    if (h?.status === 200) { stop(); fail('Server khác trả /health ở cổng 4000 trong lúc API của bài đang bật. Bài không chạy trên server lạ: tắt server đó rồi chạy lại.'); }
    if (child.exitCode !== null || child.signalCode !== null) fail(`API do bài bật đã thoát (${child.exitCode ?? child.signalCode}) trước khi /health trả 200: xem lỗi của nó ở trên.`);
    await new Promise((r) => setTimeout(r, 1000));
  }
  stop();
  fail('API do bài bật không trả /health 200 ở cổng 4000 trong 90 s.');
}

/**
 * B116 (5814cc2b): an assigned shift plan starting at the VN minute of `at`, 4 h, no break. `at` is then inside its
 * Vào ca window (start ± 45 min) and its tracking hours, so the test does not depend on the fixed day 07:30-17:30.
 * Same shape as Attendance.shiftPlan and the ShiftPlan columns.
 */
// shortcut: a plan cannot cross 00:00 VN, so a test started just before midnight can fail until ~00:30; rerun then.
export function shiftPlanAt(at: Date) {
  const startMinute = Math.floor(((at.getTime() + 25200000) % 86400000) / 60000);
  return { startMinute, endMinute: Math.min(1440, startMinute + 240), breakStartMinute: null, breakEndMinute: null, lateGraceMinutes: 15 };
}
