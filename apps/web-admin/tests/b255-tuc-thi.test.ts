/**
 * B255 items 11-14 (instant answers): kept reads survive a page reload in the token's own browser store, for that person and
 * that build only, and go when the person signs out (11); the main sections' first reads leave after sign-in and when the
 * pointer rests on a menu item (12); a leave decision shows at once and goes back when the server refuses it (13); a socket
 * message reads the kept copies again so the next visit is current (14). Fake fetch, fake storage, no network.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decideLeaves, undoDecision, type LeaveRequest } from '../src/components/calm/hr/hrShared';
import { getTodayDateStringGMT7 } from '../src/lib/dateUtils';
import * as cache from '../src/lib/operationalCache';
import { reportPresetDates } from '../src/lib/reportReview';
import { routeReads, warmMainSections } from '../src/lib/routeData';

const src = (p: string) => readFileSync(join(__dirname, '../src', p), 'utf8');
let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) { await fn(); passed++; console.log(`✅ PASS: ${name}`); }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

class FakeStorage {
  private items = new Map<string, string>();
  full = false;
  get length() { return this.items.size; }
  key(i: number) { return [...this.items.keys()][i] ?? null; }
  getItem(k: string) { return this.items.get(k) ?? null; }
  setItem(k: string, v: string) { if (this.full) throw new Error('QuotaExceededError'); this.items.set(k, String(v)); }
  removeItem(k: string) { this.items.delete(k); }
  clear() { this.items.clear(); }
  kept() { return [...this.items.keys()].filter((k) => k.startsWith('fp_oc1:')).sort(); }
}
const local = new FakeStorage(), session = new FakeStorage();
const win = new EventTarget() as unknown as Window & typeof globalThis;
Object.assign(globalThis, { window: win, localStorage: local, sessionStorage: session });
const tokenOf = (userId: string, username: string, role: string) => `x.${Buffer.from(JSON.stringify({ userId, username, role })).toString('base64url')}.sig`;
// "ghi nhớ" puts the token in localStorage, otherwise sessionStorage (lib/auth setToken)
function signIn(userId: string, role: string, store: FakeStorage = local) {
  local.removeItem('admin_jwt_token'); session.removeItem('admin_jwt_token');
  store.setItem('admin_jwt_token', tokenOf(userId, `thu-${userId}`, role));
}

const calls: string[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
let delay: (url: string) => number = () => 5;
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  calls.push(`${init?.method || 'GET'} ${url}`);
  const n = calls.length;
  await wait(delay(url));
  return json({ url, n });
}) as typeof fetch;

cache.registerOperationalCacheWindowListeners(); // the module loaded before this window existed

const API = 'http://localhost:4000';
const admin = (p: string) => `${API}/api/v1/admin${p}`;
const acct = (p: string) => `${API}/api/v1/accounting${p}`;
const LEAVES = `${API}/api/v1/leaves`;
const kept = () => [...local.kept(), ...session.kept()];
const saved = (d: unknown, ageMs = 60_000) => JSON.stringify({ d, s: 200, t: 'OK', h: [['content-type', 'application/json']], c: Date.now() - ageMs });

(async () => {
  // ── 11 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
  await test('11: a read of a main section is kept in the token\'s store, under the build and the person; no token in it', async () => {
    signIn('u-1', 'SUPER_ADMIN');
    await cache.operationalFetch(LEAVES, undefined, 30_000);
    await cache.operationalFetch(`${API}/api/v1/auth/sessions`);      // the sign-in sessions: never written out
    await cache.operationalFetch(acct('/bank-feed'));                  // not a main section's first read
    await cache.operationalFetch(`${API}/api/v1/employees`);           // the command palette's list
    await cache.operationalFetch(admin('/dashboard'));                 // staff GPS positions: memory only
    await cache.operationalFetch(admin('/employees'));
    await cache.operationalFetch(admin('/departments'));               // Tài khoản's department and team lists: kept
    await cache.operationalFetch(admin('/teams'));
    assert.deepEqual(local.kept(), [LEAVES, admin('/departments'), admin('/teams')].map((u) => `fp_oc1:dev:u-1:${u}`).sort());
    assert.deepEqual(session.kept(), []);
    for (const p of ['/dashboard', '/employees']) assert.equal(cache.peekOperationalCache<{ url: string }>(admin(p))?.url, admin(p), `${p} still kept in memory`);
    const text = local.getItem(`fp_oc1:dev:u-1:${LEAVES}`)!;
    assert.equal(JSON.parse(text).d.url, LEAVES);
    assert.ok(!text.includes(tokenOf('u-1', 'thu-u-1', 'SUPER_ADMIN')) && !text.includes('admin_jwt_token') && !text.includes('sig'), 'no token');
    // without "ghi nhớ" the copy lives as long as the token: in sessionStorage
    cache.clearOperationalCache();
    signIn('u-1', 'SUPER_ADMIN', session);
    await cache.operationalFetch(admin('/accounts'));
    assert.deepEqual([local.kept(), session.kept()], [[], [`fp_oc1:dev:u-1:${admin('/accounts')}`]]);
    // no token: nothing is written
    cache.clearOperationalCache();
    session.removeItem('admin_jwt_token');
    await cache.operationalFetch(admin('/accounts'));
    assert.deepEqual(kept(), []);
  });

  await test('11: the next page load shows the kept copy at once and reads it again; copies of others, of another build or store, too old or broken are dropped', async () => {
    cache.clearOperationalCache();
    signIn('u-1', 'ADMIN');
    const mine = admin('/geofences'), other = admin('/reports/summary?from=2026-12-21&to=2026-12-27&groupBy=user');
    local.setItem(`fp_oc1:dev:u-1:${mine}`, saved({ online: 3 }));
    local.setItem(`fp_oc1:dev:u-2:${other}`, saved([{ id: 'someone else' }]));
    local.setItem(`fp_oc1:b-old:u-1:${other}`, saved([{ id: 'old build' }]));
    local.setItem(`fp_oc1:dev:u-1:${LEAVES}`, saved({ data: [] }, 25 * 60 * 60 * 1000));
    local.setItem(`fp_oc1:dev:u-1:${admin('/accounts')}`, '{broken');
    session.setItem(`fp_oc1:dev:u-1:${other}`, saved([{ id: 'other store' }]));
    local.setItem('fp_siderail_expanded', '1'); // not the cache's: left alone
    cache.hydratePersistedCache();
    assert.deepEqual(kept(), [`fp_oc1:dev:u-1:${mine}`]);
    assert.equal(local.getItem('fp_siderail_expanded'), '1');
    assert.deepEqual(cache.peekOperationalCache(mine), { online: 3 }, 'shown at once');
    assert.equal(cache.peekOperationalCache(other), undefined);
    assert.equal(cache.peekOperationalCache(LEAVES), undefined);
    calls.length = 0;
    const res = await cache.operationalFetch(mine, undefined, 10 * 60_000);
    assert.deepEqual(calls, [`GET ${mine}`], 'read again before use, however long the page keeps it');
    assert.equal((await res.json()).url, mine);
    calls.length = 0;
    await cache.operationalFetch(mine, undefined, 10 * 60_000);
    assert.equal(calls.length, 0, 'the new answer is kept');
  });

  await test('11: sign-out, sign-in, another account and a cleared cache remove every kept copy from both stores', async () => {
    cache.clearOperationalCache();
    for (const event of ['auth-logout', 'auth-login', 'auth-account-changed']) {
      signIn('u-1', 'SUPER_ADMIN');
      await cache.operationalFetch(LEAVES, undefined, 0);
      session.setItem(`fp_oc1:dev:u-1:${LEAVES}`, saved({ data: [] }));
      assert.equal(kept().length, 2);
      win.dispatchEvent(new Event(event));
      assert.deepEqual(kept(), [], event);
      assert.equal(cache.peekOperationalCache(LEAVES), undefined, event);
    }
    signIn('u-1', 'SUPER_ADMIN');
    await cache.operationalFetch(admin('/accounts'));
    cache.invalidateOperationalCache(admin('/accounts')); // the accounts page after a change
    assert.deepEqual(kept(), []);
    await cache.operationalFetch(admin('/accounts'));
    await cache.operationalFetch(LEAVES, undefined, 0);
    win.dispatchEvent(new Event('leaves-updated'));
    assert.deepEqual(kept(), [`fp_oc1:dev:u-1:${admin('/accounts')}`], 'a leave decision drops the kept leave list only');
  });

  await test('11: a full store never breaks a read: the written copies go, the page keeps working from memory', async () => {
    cache.clearOperationalCache();
    signIn('u-1', 'SUPER_ADMIN');
    await cache.operationalFetch(LEAVES, undefined, 30_000);
    local.full = true;
    calls.length = 0;
    const res = await cache.operationalFetch(admin('/accounts'));
    assert.equal(res.status, 200);
    assert.deepEqual(kept(), [], 'the store is emptied of this cache\'s copies');
    await cache.operationalFetch(admin('/accounts'));
    assert.equal(calls.length, 1, 'still kept in memory');
    local.full = false;
  });

  // ── 12 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
  const { from, to } = reportPresetDates('this_week', getTodayDateStringGMT7());
  const summary = admin(`/reports/summary?from=${from}&to=${to}&groupBy=user`);
  await test('12: the first reads of Bảng điều khiển, Đơn nghỉ phép, Báo cáo and Tài khoản, for the roles whose page reads them', () => {
    const dashboard = [[admin('/employees'), 10_000], [admin('/dashboard'), 10_000], [admin('/geofences'), 30_000]];
    for (const role of ['SUPER_ADMIN', 'ADMIN', 'IT']) assert.deepEqual(routeReads('/', role), dashboard, role);
    for (const role of ['SUPER_ADMIN', 'ADMIN']) {
      assert.deepEqual(routeReads('/leaves', role), [[LEAVES, 30_000]]);
      assert.deepEqual(routeReads('/reports', role), [[summary, 30_000]]);
      assert.deepEqual(routeReads('/accounts', role), [[admin('/accounts'), 30_000], [admin('/departments'), 30_000], [admin('/teams'), 30_000]]);
    }
    for (const role of ['ACCOUNTANT', 'MANAGER', 'EMPLOYEE', null, undefined]) {
      assert.deepEqual(['/', '/leaves', '/reports', '/accounts'].map((h) => routeReads(h, role)), [[], [], [], []], String(role));
    }
    for (const h of ['/leaves', '/reports', '/accounts']) assert.deepEqual(routeReads(h, 'IT'), [], h);
    assert.deepEqual(routeReads('/reports?tab=daily', 'ADMIN'), []);
    // the same addresses the pages read
    const rt = src('hooks/useRealtimeTracking.ts');
    for (const p of ['employees', 'dashboard', 'geofences']) assert.ok(rt.includes(`= \`\${API_URL}/api/v1/admin/${p}\`;`), p);
    assert.ok(src('app/leaves/page.tsx').includes('operationalFetch(`${API_URL}/api/v1/leaves`, undefined, maxAgeMs)'));
    const reports = src('app/reports/page.tsx');
    assert.ok(reports.includes("getPresetDates('this_week')") && reports.includes('return reportPresetDates(preset, getTodayVN());'));
    assert.ok(reports.includes('`${API_URL}/api/v1/admin/reports/summary?from=${initialDates.from}&to=${initialDates.to}&groupBy=user`'));
    const accounts = src('app/accounts/page.tsx');
    assert.ok(accounts.includes('const ACCOUNTS_URL = `${API_URL}/api/v1/admin/accounts`;'));
    // Tài khoản shows the kept department and team lists at once and reads them through the same cache
    for (const [name, p, type] of [['DEPARTMENTS_URL', 'departments', 'Department'], ['TEAMS_URL', 'teams', 'Team']]) {
      assert.ok(accounts.includes(`const ${name} = \`\${API_URL}/api/v1/admin/${p}\`;`), p);
      assert.ok(accounts.includes(`useState<${type}[]>(() => peekOperationalCache<${type}[]>(${name}) || [])`), `${p} shown at once`);
      assert.ok(accounts.includes(`readKeptList<${type}>(${name}),`), `${p} read through the cache`);
    }
    assert.ok(accounts.includes('operationalFetch(url).then((res) => (res.ok ? res.json() : [])).catch(() => [])'), 'a refused or failed read is an empty list');
  });

  await test('12: after sign-in every main section the person may open is read once, and Dòng tiền\'s code is fetched; another account is read again', async () => {
    cache.clearOperationalCache(); calls.length = 0;
    signIn('u-5', 'SUPER_ADMIN');
    const pages: string[] = [];
    const prefetch = (href: string) => { pages.push(href); };
    warmMainSections(prefetch);
    const everything = [admin('/employees'), admin('/dashboard'), admin('/geofences'), acct('/context'), acct('/tasks'), acct('/flow'),
      `${API}/api/v1/admin/payroll/periods?year=${getTodayDateStringGMT7().slice(0, 4)}`, LEAVES, summary, admin('/accounts'), admin('/departments'), admin('/teams')];
    assert.deepEqual([...calls].sort(), everything.map((u) => `GET ${u}`).sort());
    assert.deepEqual(pages, ['/accounting/dong-tien'], 'the page Kế toán opens on');
    warmMainSections();
    assert.equal(calls.length, everything.length, 'reads on their way or still kept are not sent again');
    await wait(20);
    warmMainSections();
    assert.equal(calls.length, everything.length, 'nor once they arrived');
    win.dispatchEvent(new Event('auth-account-changed'));
    calls.length = 0;
    signIn('u-6', 'ACCOUNTANT');
    pages.length = 0;
    warmMainSections(prefetch);
    assert.deepEqual([...calls].sort(), [acct('/context'), acct('/tasks'), acct('/flow'), `${API}/api/v1/admin/payroll/periods?year=${getTodayDateStringGMT7().slice(0, 4)}`].map((u) => `GET ${u}`).sort());
    assert.deepEqual(pages, ['/accounting/dong-tien']);
    await wait(20);
    win.dispatchEvent(new Event('auth-account-changed'));
    signIn('u-7', 'ADMIN');
    pages.length = 0;
    warmMainSections(prefetch);
    assert.deepEqual(pages, [], 'no Kế toán in the menu: no page code fetched');
    await wait(20);
    const shell = src('components/AppShell.tsx');
    assert.ok(shell.includes('const signedIn = !isPublic && isAuthed;') && shell.includes('window.setTimeout(() => warmMainSections((href) => router.prefetch(href)), 2500)'), 'a moment after sign-in');
    const rail = src('components/calm/CalmRail.tsx');
    assert.ok(rail.includes('onMouseEnter={() => warmRouteData(item.href)}') && rail.includes('onFocus={() => warmRouteData(item.href)}'), 'pointer resting on, or keyboard on, a menu item');
  });

  // ── 13 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
  await test('13: a decision shows at once; when refused, each request still showing it goes back, a newer one stays', () => {
    const row = (id: string, status: string): LeaveRequest => ({ id, type: 'ANNUAL', startDate: '2026-12-28', endDate: '2026-12-28', reason: 'Việc nhà', status, createdAt: '2026-12-27', user: { id: `n-${id}`, fullName: id, employeeCode: id } });
    const rows = [row('a', 'PENDING'), row('b', 'PENDING'), row('c', 'APPROVED')];
    const shown = decideLeaves(rows, ['a', 'b'], 'REJECTED', 'Thiếu người');
    assert.deepEqual(shown.map((l) => [l.status, l.rejectReason]), [['REJECTED', 'Thiếu người'], ['REJECTED', 'Thiếu người'], ['APPROVED', undefined]]);
    assert.equal(shown[2], rows[2], 'others untouched');
    assert.deepEqual(decideLeaves(rows, ['a'], 'APPROVED').map((l) => l.status), ['APPROVED', 'PENDING', 'APPROVED']);
    const later = shown.map((l) => (l.id === 'b' ? { ...l, status: 'APPROVED' } : l)); // a read brought someone else's decision
    const back = undoDecision(later, rows.slice(0, 2), 'REJECTED');
    assert.equal(back[0], rows[0], 'back as it was');
    assert.equal(back[1].status, 'APPROVED', 'the newer figure stays');
    assert.equal(back[2], rows[2]);
  });

  await test('13: the leave page shows the decision before it asks the server, says "đã duyệt" only after the answer, and puts it back when refused', () => {
    const page = src('app/leaves/page.tsx');
    const part = (from: string, to: string) => {
      const start = page.indexOf(from), end = page.indexOf(to, start);
      assert.ok(start >= 0 && end > start, `${from} ... ${to}`);
      return page.slice(start, end);
    };
    // each step is there, after the one before it
    const order = (text: string, ...steps: string[]) => steps.reduce((at, step) => {
      const i = text.indexOf(step, at + 1);
      assert.ok(i > at, `missing or out of order: ${step}`);
      return i;
    }, -1);
    const approve = part('const handleApprove', 'const submitReject');
    order(approve, "setLeaves(prev => decideLeaves(prev, [id], 'APPROVED'));", 'authFetch(', "setLeaves(prev => undoDecision(prev, before, 'APPROVED'));",
      "showToast('Đã duyệt đơn thành công', 'success')", '} catch (err: any) {', "setLeaves(prev => undoDecision(prev, before, 'APPROVED'));");
    const reject = part('const submitReject', '// Filter');
    order(reject, "setLeaves(prev => decideLeaves(prev, [rejectModal.leaveId], 'REJECTED', rejectModal.reason));", 'authFetch(',
      "setLeaves(prev => undoDecision(prev, before, 'REJECTED'));", "showToast('Đã từ chối đơn', 'success')", '} catch (err: any) {',
      "setLeaves(prev => undoDecision(prev, before, 'REJECTED'));", 'setRejectModal(rejectModal);'); // the dialog opens again with the typed reason
    assert.equal(page.split('fetchLeaves(true, 0);').length - 1, 2, 'after "already decided": the server\'s list, not the kept one');
    const bulk = part('const executeBulkDecision', 'const motionScope');
    order(bulk, 'setLeaves(prev => decideLeaves(prev, idsToProcess, status, reason));', 'authFetch(', 'const successSet = new Set(successIds);',
      'setLeaves(prev => undoDecision(prev, refused, status));', '} catch (err: any) {', 'setLeaves(prev => undoDecision(prev, before, status));');
  });

  // ── 14 ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
  await test('14: a socket message reads the kept copies again a moment later, once for a burst; a hidden tab only marks them old', async () => {
    cache.clearOperationalCache(); calls.length = 0;
    signIn('u-1', 'ACCOUNTANT');
    await Promise.all([cache.operationalFetch(acct('/tasks'), undefined, 30_000), cache.operationalFetch(acct('/flow'), undefined, 30_000), cache.operationalFetch(LEAVES, undefined, 30_000)]);
    calls.length = 0;
    cache.refreshKept('/api/v1/accounting/', 20);
    cache.refreshKept('/api/v1/accounting/', 20);
    assert.equal(calls.length, 0, 'waits to take a burst of messages as one');
    await wait(70);
    assert.deepEqual([...calls].sort(), [`GET ${acct('/flow')}`, `GET ${acct('/tasks')}`], 'the leave list keeps its copy');
    calls.length = 0;
    await cache.operationalFetch(acct('/tasks'), undefined, 30_000);
    assert.equal(calls.length, 0, 'opening Kế toán now asks nothing');
    Object.assign(globalThis, { document: { visibilityState: 'hidden' } });
    cache.refreshKept('/api/v1/accounting/', 5);
    await wait(40);
    assert.equal(calls.length, 0, 'hidden tab: no request');
    await cache.operationalFetch(acct('/tasks'), undefined, 30_000);
    assert.deepEqual(calls, [`GET ${acct('/tasks')}`], 'read again on the next visit');
    delete (globalThis as { document?: unknown }).document;
  });

  await test('14: a read on its way when the message comes is not kept; the read started after it is', async () => {
    calls.length = 0;
    delay = (url) => (url.endsWith('/flow') ? 80 : 5);
    const early = cache.operationalFetch(acct('/flow'), undefined, 0);
    cache.refreshKept('/api/v1/accounting/flow', 5);
    await early;
    await wait(130);
    assert.equal(calls.length, 2);
    assert.equal(cache.peekOperationalCache<{ n: number }>(acct('/flow'))?.n, 2, 'the later answer');
    delay = () => 5;
  });

  await test('14: the web listens to the messages the API sends', () => {
    const sp = src('components/providers/SocketProvider.tsx');
    assert.ok(sp.includes("socketInstance.on('accounting_activity', () => refreshKept('/api/v1/accounting/'));"));
    assert.ok(sp.includes("socketInstance.on('new_activity', operationsChanged);") && sp.includes("socketInstance.on('new_checkin', operationsChanged);"));
    assert.ok(sp.includes('refreshKept(pattern, 15_000)'), 'attendance messages come often: one pass per 15 s');
    const api = (p: string) => readFileSync(join(__dirname, '../../api-server/src', p), 'utf8');
    assert.ok(api('services/accounting/notify.ts').includes('io.to(rooms).emit("accounting_activity", payload);'));
    assert.ok(api('controllers/attendance.ts').includes("'new_activity',") && api('controllers/checkins.ts').includes("'new_checkin',"));
  });

  console.log(`\n${passed} passed (B255 instant answers: kept across reloads, early reads, decisions at once, socket refresh)`);
})().catch((e) => { console.error('❌ FAIL', e); process.exit(1); });
