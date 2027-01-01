/**
 * B255: pressing a menu item starts the page's first reads (lib/routeData), and the page gets those answers instead of asking
 * again; a write the server accepted marks the kept reads of its part of the API as old (authFetch -> operationalCache), so a
 * page shown from memory is read again; /accounting reads /context once and starts Dòng tiền's reads alongside it.
 * Fake fetch, fake storage, no network.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { authFetch } from '../src/lib/auth';
import { getTodayDateStringGMT7 } from '../src/lib/dateUtils';
import * as cache from '../src/lib/operationalCache';
import { routeReads, warmRouteData } from '../src/lib/routeData';
import { flowQuery } from '../src/components/accounting/moneyFlowLogic';

const src = (p: string) => readFileSync(join(__dirname, '../src', p), 'utf8');
let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) { await fn(); passed++; console.log(`✅ PASS: ${name}`); }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// a browser-like global: events, storage with a token of the chosen role
const win = new EventTarget() as unknown as Window & typeof globalThis;
const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 } as Storage;
Object.assign(globalThis, { window: win, localStorage: storage, sessionStorage: storage });
const signIn = (role: string) => store.set('admin_jwt_token', `x.${Buffer.from(JSON.stringify({ username: 'thu', role })).toString('base64url')}.y`);

const calls: string[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
let answer = (url: string, init?: RequestInit) => json({ url, n: calls.length, method: init?.method || 'GET' });
let delay: (url: string) => number = () => 20;
globalThis.fetch = (async (url: string, init?: RequestInit) => { calls.push(`${init?.method || 'GET'} ${url}`); await wait(delay(url)); return answer(url, init); }) as typeof fetch;

cache.registerOperationalCacheWindowListeners(); // the module loaded before this window existed

const API = 'http://localhost:4000';
const acct = (p: string) => `${API}/api/v1/accounting${p}`;
const periods = `${API}/api/v1/admin/payroll/periods?year=${getTodayDateStringGMT7().slice(0, 4)}`;

(async () => {
  await test('routeReads: the reads of Kế toán and Công & Lương, only for the roles whose page reads them', () => {
    const accounting = [[acct('/context'), 60_000], [acct('/tasks'), 30_000], [acct('/flow'), 30_000]];
    for (const role of ['ACCOUNTANT', 'SUPER_ADMIN']) {
      assert.deepEqual(routeReads('/accounting', role), accounting);
      assert.deepEqual(routeReads('/accounting/dong-tien', role), accounting);
      assert.deepEqual(routeReads('/timesheets', role), [[periods, 30_000]]);
      assert.deepEqual(routeReads('/payroll', role), [[periods, 30_000]]);
    }
    for (const role of ['ADMIN', 'IT', 'MANAGER', 'EMPLOYEE', null, undefined]) {
      assert.deepEqual([routeReads('/accounting', role), routeReads('/accounting/dong-tien', role), routeReads('/timesheets', role)], [[], [], []], String(role));
    }
    assert.deepEqual(routeReads('/accounting?muc=thu-chi', 'ACCOUNTANT'), [], 'an address naming a screen reads other things');
    // Bảng điều khiển, Đơn nghỉ phép, Báo cáo, Tài khoản: tests/b255-tuc-thi.test.ts; a page with no early reads sends none
    assert.deepEqual(routeReads('/website', 'SUPER_ADMIN'), []);
    assert.deepEqual(routeReads('/audit-log', 'IT'), []);
  });

  await test('the pages read the same addresses with the same keep times (else the early read would be a second request)', () => {
    const flow = src('components/accounting/MoneyFlow.tsx'), shell = src('components/accounting/AccountingShell.tsx');
    assert.ok(flow.includes('operationalFetch(`${API}/api/v1/accounting/flow${flowQuery(range, d)}`, undefined, fresh ? 0 : 30_000)'));
    assert.equal(flowQuery(null, null), '', 'B257: today is still the bare address the menu warms');
    assert.ok(flow.includes('peekOperationalCache<Flow>(`${API}/api/v1/accounting/flow`)'), 'the kept answer shows at once');
    assert.equal((flow.match(/await load\(day, true\)/g) || []).length, 2, 'after a label press and an approval: read fresh');
    assert.ok(flow.includes('onClick={() => void load(day, true)} aria-label="Tải lại dòng tiền"'));
    assert.ok(shell.includes('operationalFetch(`${API}/api/v1/accounting/tasks`, undefined, 30_000)'));
    assert.ok(shell.includes('operationalFetch(`${API}/api/v1/accounting/context`, undefined, 60_000)'));
    const pp = src('components/payroll/PayrollPeriods.tsx');
    assert.ok(pp.includes('const readKept = (url: string) => operationalFetch(url, undefined, 30_000);') && pp.includes('}, readKept);'));
    assert.ok(src('lib/payrollApi.ts').includes('const res = await read(payrollPeriodsUrl(filter));'));
    const ws = src('components/accounting/AccountingWorkspace.tsx');
    assert.ok(ws.includes('void request("/context", {}, 60_000)'), '/context shared with useScrap: asked once');
    assert.ok(/warmRouteData\("\/accounting\/dong-tien"\);\s*void request\("\/context"/.test(ws), "Dòng tiền's reads leave with /context");
    for (const f of ['components/calm/CalmRail.tsx', 'components/calm/CalmBottomTabBar.tsx']) assert.ok(src(f).includes('onPointerDown={() => warmRouteData(item.href)}'), f);
    // Tổng quan asked for the geofence list twice: the map layer read it without the shared cache
    for (const f of ['components/GeofenceLayer.tsx', 'hooks/useRealtimeTracking.ts', 'components/NotificationCenter.tsx']) assert.ok(src(f).includes('operationalFetch(`${API_URL}/api/v1/admin/geofences`'), f);
    assert.ok(!src('components/GeofenceLayer.tsx').includes('authFetch(`${API_URL}/api/v1/admin/geofences`)'), 'no plain second read');
  });

  await test('pressing Kế toán: 3 reads leave at once and the page gets them without a second request; other roles send none', async () => {
    cache.clearOperationalCache(); calls.length = 0;
    signIn('ADMIN');
    warmRouteData('/accounting');
    assert.equal(calls.length, 0);
    signIn('ACCOUNTANT');
    warmRouteData('/accounting');
    assert.deepEqual(calls, [`GET ${acct('/context')}`, `GET ${acct('/tasks')}`, `GET ${acct('/flow')}`]);
    // the page mounts while they are on their way (useScrap, useWorklistCount, MoneyFlow), then again after they arrived
    await Promise.all([cache.operationalFetch(acct('/context'), undefined, 60_000), cache.operationalFetch(acct('/tasks'), undefined, 30_000), cache.operationalFetch(acct('/flow'), undefined, 30_000)]);
    await cache.operationalFetch(acct('/flow'), undefined, 30_000);
    assert.equal(calls.length, 3, 'no second request');
    // with the scrap trade on, the bare /accounting stays on its own screens: no flow read
    cache.clearOperationalCache(); calls.length = 0;
    answer = (url) => json(url.endsWith('/context') ? { scrap: true } : {});
    await cache.operationalFetch(acct('/context'), undefined, 60_000);
    warmRouteData('/accounting');
    assert.deepEqual(calls, [`GET ${acct('/context')}`, `GET ${acct('/tasks')}`]);
    await wait(30);
  });

  await test('a write the server accepted: its part of the API is read again, the last figures still show meanwhile', async () => {
    cache.clearOperationalCache(); calls.length = 0;
    answer = (url, init) => json({ url, n: calls.length, method: init?.method || 'GET' }, url.includes('/refused') ? 400 : 200);
    await cache.operationalFetch(acct('/flow'), undefined, 30_000);
    await cache.operationalFetch(`${API}/api/v1/leaves`, undefined, 30_000);
    const before = cache.peekOperationalCache(acct('/flow'));
    await authFetch(acct('/flow/refused'), { method: 'POST', body: '{}' }); // refused: nothing changed on the server
    await authFetch(acct('/flow'));                                           // a read is not a write
    calls.length = 0;
    await cache.operationalFetch(acct('/flow'), undefined, 30_000);
    assert.equal(calls.length, 0, 'still kept after a refused write and a read');
    await authFetch(acct('/flow/tag'), { method: 'POST', body: '{}' });
    assert.deepEqual(cache.peekOperationalCache(acct('/flow')), before, 'the last figures stay on screen');
    calls.length = 0;
    await cache.operationalFetch(acct('/flow'), undefined, 30_000);
    await cache.operationalFetch(`${API}/api/v1/leaves`, undefined, 30_000);
    assert.deepEqual(calls, [`GET ${acct('/flow')}`], 'read again; another part of the API keeps its copy');
    await cache.operationalFetch(acct('/flow'), undefined, 30_000);
    assert.equal(calls.length, 1, 'the new answer is kept again');
  });

  await test('a read on its way when a write goes through is not kept (it may hold the figures from before)', async () => {
    cache.clearOperationalCache(); calls.length = 0;
    delay = (url) => (url.endsWith('/tasks') ? 80 : 5);
    const early = cache.operationalFetch(acct('/tasks'), undefined, 30_000);
    await authFetch(acct('/entries'), { method: 'POST', body: '{}' }); // answered while the read is still out
    await early;
    assert.equal(cache.peekOperationalCache(acct('/tasks')), undefined, 'not kept');
    calls.length = 0;
    await cache.operationalFetch(acct('/tasks'), undefined, 30_000);
    assert.deepEqual(calls, [`GET ${acct('/tasks')}`]);
  });

  await test('vercel.json: the web server functions run in Singapore (they ran in iad1, Washington)', () => {
    assert.deepEqual(JSON.parse(readFileSync(join(__dirname, '../vercel.json'), 'utf8')).regions, ['sin1']);
  });

  console.log(`\n${passed} passed (B255 route data and kept reads)`);
})().catch((e) => { console.error('❌ FAIL', e); process.exit(1); });
