/**
 * B239d load test, LOCAL ONLY: ten simulated phones ("NV Demo 01".."10", seed accounts demo10-01..10 from e2e-preload.cjs)
 * each post one point every 5 s to POST /api/v1/location/batch, one point per request as the app does while watched.
 * A seed superadmin listens on the socket like the dashboard. Measures:
 *   - post -> socket `user_location_update` delay at the viewer (same machine clock), and HTTP time;
 *   - CPU and RAM of the API process (found by its listening port) and of all postgres processes, every 5 s;
 *   - database work per point from pg_stat_database of the test database (transactions, rows read, rows written).
 * Refuses any API or database that is not on this machine, and any database whose name lacks "p0test".
 *
 * Run from apps/web-admin (README.md next to this file has the whole sequence):
 *   npx tsx scripts/demo10/load-test.ts --api http://127.0.0.1:4240 --minutes 5 --offset <ms> --out <file.json>
 * --db defaults to the local seed database p0test_b239d_e2e (DEMO10_DB) on 55433.
 * --offset: how far ahead the API's clock runs (B239_CLOCK_OFFSET_MS given to the API), so device times match it.
 */
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { writeFileSync } from 'node:fs';
import { buildDemoTeam } from '../../src/lib/demo10/team';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { io } = require('socket.io-client');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Client } = require('pg');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const seed = require('../../../api-server/scripts/e2e-local.seed.example.json');

const arg = (name: string, fallback?: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const API = arg('api', 'http://127.0.0.1:4240')!, DB = arg('db', `postgresql://${seed.database.user}:${seed.database.password}@127.0.0.1:55433/${process.env.DEMO10_DB || 'p0test_b239d_e2e'}`), MINUTES = Number(arg('minutes', '5')), OFFSET = Number(arg('offset', process.env.B239_CLOCK_OFFSET_MS || '0'));
const OUT = arg('out'), STEP_MS = 5000, PEOPLE = 10;
const local = (url: string) => ['127.0.0.1', 'localhost'].includes(new URL(url).hostname);
if (!local(API)) throw new Error(`--api must be this machine, got ${new URL(API).hostname}`);
if (DB && (!local(DB) || !new URL(DB).pathname.includes('p0test'))) throw new Error('--db must be a local database whose name contains p0test');
if (!(MINUTES > 0)) throw new Error('--minutes must be positive');

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const pct = (values: number[], p: number) => { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };
const summary = (values: number[]) => ({ n: values.length, median: pct(values, 0.5), p90: pct(values, 0.9), p99: pct(values, 0.99), max: values.length ? Math.max(...values) : NaN });

async function login(username: string): Promise<string> {
  const res = await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'X-Device-Label': 'demo10-load' }, body: JSON.stringify({ username, password: seed.password }) });
  const body: any = await res.json().catch(() => ({}));
  if (!body.token) throw new Error(`login ${username}: HTTP ${res.status}`); // token and body never printed
  return body.token;
}

function listeningPid(port: string): number {
  const out = execFileSync('powershell', ['-NoProfile', '-Command', `(Get-NetTCPConnection -LocalPort ${Number(port)} -State Listen | Select-Object -First 1).OwningProcess`], { encoding: 'utf8' }).trim();
  if (!/^\d+$/.test(out)) throw new Error(`no process listens on port ${port}`);
  return Number(out);
}

type Usage = { at: number; apiCpu: number; apiMb: number; pgCpu: number; pgMb: number; pgCount: number };
function readUsage(apiPid: number): Usage {
  const script = `$a = Get-Process -Id ${apiPid}; $p = @(Get-Process postgres -ErrorAction SilentlyContinue); `
    + `@{ apiCpu = $a.CPU; apiMb = $a.WorkingSet64 / 1MB; pgCpu = ($p | Measure-Object CPU -Sum).Sum; pgMb = ($p | Measure-Object WorkingSet64 -Sum).Sum / 1MB; pgCount = $p.Count } | ConvertTo-Json -Compress`;
  const u = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }));
  return { at: Date.now(), apiCpu: u.apiCpu, apiMb: u.apiMb, pgCpu: u.pgCpu || 0, pgMb: u.pgMb || 0, pgCount: u.pgCount || 0 };
}

async function dbStats(client: any) {
  const { rows } = await client.query('SELECT xact_commit + xact_rollback AS xacts, tup_returned + tup_fetched AS read, tup_inserted + tup_updated + tup_deleted AS written FROM pg_stat_database WHERE datname = current_database()');
  await client.query('SELECT pg_stat_clear_snapshot()');
  return { xacts: Number(rows[0].xacts), read: Number(rows[0].read), written: Number(rows[0].written) };
}

(async () => {
  const pg = DB ? new Client({ connectionString: DB }) : null;
  if (pg) {
    await pg.connect();
    // The API also checks working hours; the clock offset puts "now" inside them. The flag only lifts the shift requirement.
    await pg.query(`UPDATE "User" SET "allowTrackingWithoutShift" = true WHERE id LIKE 'e2e-user-demo10-%'`);
  }
  const people = Array.from({ length: PEOPLE }, (_, i) => `demo10-${String(i + 1).padStart(2, '0')}`);
  const viewerToken = await login('superadmin');
  const tokens: string[] = [];
  for (const username of people) tokens.push(await login(username));
  const team = buildDemoTeam(0, STEP_MS);

  const sent = new Map<string, number>();           // userId|deviceTime -> wall time posted
  const socketMs: number[] = [], httpMs: number[] = [], statuses: Record<string, number> = {};
  const socket = io(API, { auth: { token: viewerToken }, transports: ['websocket'] });
  socket.on('user_location_update', (data: any) => {
    const key = `${data?.userId}|${new Date(data?.deviceTime).toISOString()}`, at = sent.get(key);
    if (at !== undefined) { socketMs.push(Date.now() - at); sent.delete(key); }
  });
  await new Promise<void>((done, fail) => { socket.once('connect', () => done()); socket.once('connect_error', (e: Error) => fail(new Error(`socket: ${e.message}`))); });
  await sleep(2000); // the server joins rooms after an async auth lookup

  const apiPid = listeningPid(new URL(API).port || '80');
  const usage: Usage[] = [readUsage(apiPid)];
  const before = pg ? await dbStats(pg) : null;
  const start = Date.now(), end = start + MINUTES * 60000;
  const sampler = setInterval(() => { try { usage.push(readUsage(apiPid)); } catch { /* one missed sample is fine */ } }, 5000);
  let posted = 0;

  // Person i posts sample k at start + i * 500 ms + sample.at: 2 requests per second spread evenly, stops and lost signal as scripted.
  const phones = team.map((person, i) => (async () => {
    for (const sample of person.samples) {
      const due = start + i * (STEP_MS / PEOPLE) + sample.at;
      if (due >= end) return;
      await sleep(due - Date.now());
      const userId = `e2e-user-${people[i]}`, deviceTime = new Date(Date.now() + OFFSET).toISOString(), t0 = Date.now();
      sent.set(`${userId}|${deviceTime}`, t0);
      posted++;
      try {
        const res = await fetch(`${API}/api/v1/location/batch`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[i]}`, 'X-Device-Label': 'demo10-load' },
          body: JSON.stringify({ locations: [{ eventId: randomUUID(), userId, latitude: sample.point.lat, longitude: sample.point.lng, accuracy: sample.point.accuracy, speed: sample.point.speed, heading: sample.point.heading, deviceTime }] }) });
        const body: any = await res.json().catch(() => ({}));
        httpMs.push(Date.now() - t0);
        const key = `${res.status}${body.count === 0 ? ' count0' : ''}${body.error ? ` ${String(body.error).slice(0, 60)}` : ''}`;
        statuses[key] = (statuses[key] || 0) + 1;
      } catch (error) {
        statuses[`ERR ${(error as Error).message.slice(0, 60)}`] = (statuses[`ERR ${(error as Error).message.slice(0, 60)}`] || 0) + 1;
      }
    }
  })());
  await Promise.all(phones);
  await sleep(5000); // late socket events
  clearInterval(sampler);
  usage.push(readUsage(apiPid));
  const after = pg ? await dbStats(pg) : null;
  socket.close();
  if (pg) await pg.end();

  const cores = cpus().length;
  const rates = usage.slice(1).map((u, k) => {
    const seconds = (u.at - usage[k].at) / 1000;
    return { api: ((u.apiCpu - usage[k].apiCpu) / seconds) * 100, pg: ((u.pgCpu - usage[k].pgCpu) / seconds) * 100 }; // percent of ONE core
  });
  const report = {
    where: 'local machine only (API + Postgres on this Host), not Render',
    api: API, minutes: MINUTES, people: PEOPLE, stepMs: STEP_MS, cores,
    posted, statuses,
    httpMs: summary(httpMs),
    socketDelayMs: summary(socketMs), socketMissing: sent.size,
    apiCpuPctOfOneCore: { avg: rates.reduce((a, r) => a + r.api, 0) / rates.length, max: Math.max(...rates.map((r) => r.api)) },
    apiRamMb: { start: usage[0].apiMb, max: Math.max(...usage.map((u) => u.apiMb)), end: usage[usage.length - 1].apiMb },
    postgresCpuPctOfOneCore: { avg: rates.reduce((a, r) => a + r.pg, 0) / rates.length, max: Math.max(...rates.map((r) => r.pg)), note: 'all postgres processes on the machine, shared server' },
    postgresRamMb: { max: Math.max(...usage.map((u) => u.pgMb)), processes: usage[usage.length - 1].pgCount },
    cpuSecondsPerPoint: posted ? { api: (usage[usage.length - 1].apiCpu - usage[0].apiCpu) / posted, postgres: (usage[usage.length - 1].pgCpu - usage[0].pgCpu) / posted } : null,
    dbPerPoint: before && after && posted ? { transactions: (after.xacts - before.xacts) / posted, rowsRead: (after.read - before.read) / posted, rowsWritten: (after.written - before.written) / posted } : null,
  };
  console.log(JSON.stringify(report, null, 2));
  if (OUT) writeFileSync(OUT, JSON.stringify(report, null, 2));
  const ok = socketMs.length > 0 && pct(socketMs, 0.99) < 5000 && sent.size <= posted * 0.01;
  console.log(ok ? 'RESULT PASS: 99th percentile socket delay under 5 s, at most 1 in 100 events missing' : 'RESULT FAIL');
  process.exit(ok ? 0 : 1);
})().catch((error) => { console.error('FAIL', error.message); process.exit(1); });
