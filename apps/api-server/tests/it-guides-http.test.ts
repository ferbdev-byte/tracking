/**
 * Hướng dẫn kỹ thuật cho IT (video "Nối ACB của kế toán vào SePay"), end to end on the real Express app and real PostgreSQL:
 * only the IT role reads the content, the video and its poster; SUPER_ADMIN, ACCOUNTANT, an employee and an anonymous caller
 * do not; nothing outside the lessons listed in guides.json can be fetched through the route.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/it-guides-http.test.ts
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const url = process.env.P0_REALDB_URL || '';
(() => {
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  if (!(parsed && ['localhost', '127.0.0.1'].includes(parsed.hostname) && /p0test/.test(parsed.pathname))) {
    console.error('Refusing to run: set P0_REALDB_URL to a LOCAL database whose name contains "p0test".');
    process.exit(2);
  }
})();
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-http-test-secret-0123456789-abcdefghij';
process.env.NODE_ENV = 'development';
process.env.RATE_LIMIT_API = '100000';
process.env.RATE_LIMIT_LOGIN = process.env.RATE_LIMIT_LOGIN || '100000';
process.env.BANK_POLLING_ENABLED = 'false';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `IG-${randomUUID().slice(0, 12)}`;
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.log(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
async function login(username: string) {
  const r = await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) });
  const j: any = await r.json().catch(() => null);
  assert.equal(r.status, 200, `login ${username}: ${JSON.stringify(j)}`);
  return j.token as string;
}
const get = (token: string | null, path: string) => fetch(root() + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const org = (await db.organization.create({ data: { name: `ig-${tag}` } })).id as string;
  const mk = async (key: string, role: string) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId: (await systemRole(role)).id, fullName: `Người dùng ${key}` } });
  const users = { it: await mk('it', 'IT'), sa: await mk('sa', 'SUPER_ADMIN'), kt: await mk('kt', 'ACCOUNTANT'), nv: await mk('nv', 'USER') };
  const t = Object.fromEntries(await Promise.all(Object.entries(users).map(async ([k, u]) => [k, await login(u.username)]))) as Record<keyof typeof users, string>;

  let lessonId = '';
  await test('IT reads the lessons: title, steps with times, notes and sources; nothing is cached', async () => {
    const r = await get(t.it, '/it-guides');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'private, no-store');
    const j: any = await r.json();
    const l = j.lessons.find((x: any) => x.id === 'noi-acb-sepay');
    assert.ok(l, 'lesson noi-acb-sepay listed');
    assert.ok(l.steps.length >= 10 && l.steps.every((s: any) => typeof s.text === 'string' && typeof s.at === 'number'));
    assert.ok(l.sources.some((s: any) => s.href === 'https://docs.sepay.vn/ket-noi-acb.html'));
    lessonId = l.id;
  });

  await test('IT gets the video (WebM) and its poster (JPEG) through the API', async () => {
    const v = await get(t.it, `/it-guides/${lessonId}/video`);
    assert.equal(v.status, 200);
    assert.match(v.headers.get('content-type') || '', /^video\/webm/);
    assert.equal(v.headers.get('cache-control'), 'private, no-store');
    const bytes = Buffer.from(await v.arrayBuffer());
    assert.ok(bytes.length > 100_000, `video size ${bytes.length}`);
    assert.equal(bytes.subarray(0, 4).toString('hex'), '1a45dfa3', 'EBML header');
    const p = await get(t.it, `/it-guides/${lessonId}/poster`);
    assert.equal(p.status, 200);
    assert.match(p.headers.get('content-type') || '', /^image\/jpeg/);
    assert.equal(Buffer.from(await p.arrayBuffer()).subarray(0, 2).toString('hex'), 'ffd8');
  });

  await test('SUPER_ADMIN, ACCOUNTANT and an employee are refused (403 IT_ONLY) on the list, the video and the poster', async () => {
    for (const who of ['sa', 'kt', 'nv'] as const) {
      for (const p of ['/it-guides', `/it-guides/${lessonId}/video`, `/it-guides/${lessonId}/poster`]) {
        const r = await get(t[who], p);
        assert.equal(r.status, 403, `${who} ${p}`);
        assert.equal(((await r.json()) as any).code, 'IT_ONLY');
      }
    }
  });

  await test('no token → 401', async () => {
    assert.equal((await get(null, '/it-guides')).status, 401);
    assert.equal((await get(null, `/it-guides/${lessonId}/video`)).status, 401);
  });

  await test('only listed lessons and the two kinds: unknown id, other kind, a path in the id → 404', async () => {
    for (const p of ['/it-guides/khong-co/video', `/it-guides/${lessonId}/guides`, `/it-guides/${lessonId}/json`, '/it-guides/..%2F..%2Fpackage.json/video', '/it-guides/..%2Fguides/video', `/it-guides/${lessonId}%2F..%2Fguides/video`]) {
      assert.equal((await get(t.it, p)).status, 404, p);
    }
  });

  await db.user.deleteMany({ where: { organizationId: org } }).catch(() => {});
  await db.organization.delete({ where: { id: org } }).catch(() => {});
}

main()
  .catch((e) => { console.error(e); results.push(['main', false]); })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  });
