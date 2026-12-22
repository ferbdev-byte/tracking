import { spawn, spawnSync } from 'child_process';

const HEALTH_URL = 'http://127.0.0.1:4000/health';

async function healthy(): Promise<boolean> {
  try {
    return (await fetch(HEALTH_URL, { signal: AbortSignal.timeout(2000) })).status === 200;
  } catch {
    return false;
  }
}

/**
 * The API on port 4000 for HTTP tests: reuse the one already answering /health (test:all may start one), else start
 * `npx tsx src/index.ts` with `env` and poll /health until 200 (90 s). Returns a stop function that kills only what it
 * started; on Windows shell:true spawns cmd.exe, so the whole tree is killed with taskkill, or the server would outlive
 * the test and serve the next file with this file's env. Exits the process when the API never comes up.
 */
export async function startApiServer(env: NodeJS.ProcessEnv = process.env): Promise<() => void> {
  if (await healthy()) return () => {};
  const child = spawn('npx', ['--yes', 'tsx', 'src/index.ts'], { cwd: process.cwd(), shell: true, env, stdio: 'inherit' });
  const stop = () => {
    if (!child.pid || child.exitCode !== null) return;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill();
  };
  // Keep polling even if the child exits (EADDRINUSE): another API may still be booting on 4000.
  for (const end = Date.now() + 90000; Date.now() < end;) {
    if (await healthy()) return stop;
    await new Promise((r) => setTimeout(r, 1000));
  }
  stop();
  console.error('API server did not answer GET /health on port 4000 within 90 s');
  process.exit(1);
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
