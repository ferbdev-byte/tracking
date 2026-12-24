/**
 * Every route that takes files (B225): a rejected upload (a file over 5 MB, too many files, a wrong type) is a 400 with
 * its reason in Vietnamese, and nothing is saved. Before, multer's errors reached Express's default handler: 500 with an
 * HTML stack, which the phone's check-in queue retried without end and the apps showed as a server fault.
 * Accounting's two upload routes (/accounting/files, /accounting/entries/:id/documents) answer their own 400.
 *
 * SAFETY: only runs against a LOCAL database whose name contains "p0test".
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/upload-errors-http.test.ts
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
process.env.TEST_MODE_MOCK_STORAGE = 'true';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const base = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `P0-${randomUUID().slice(0, 12)}`;
const BIG = Buffer.alloc(6 * 1024 * 1024, 0xff); // over every 5 MB limit
const SMALL = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]);
const TOO_BIG = 'Mỗi tệp tối đa 5 MB.';
const TOO_MANY = 'Gửi quá số tệp cho phép.';

const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.error(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}

type Part = [field: string, bytes: Buffer, type: string, name: string];
const part = (field: string, bytes = SMALL, type = 'image/jpeg', name = 'a.jpg'): Part => [field, bytes, type, name];
let token = '';
async function send(path: string, parts: Part[]) {
  const form = new FormData();
  for (const [field, bytes, type, name] of parts) form.append(field, new Blob([bytes], { type }), name);
  const res = await fetch(base() + path, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* Express's HTML error page */ }
  return { status: res.status, json, text };
}
const refused = (r: { status: number; json: any; text: string }, reason: string) =>
  assert.deepEqual([r.status, r.json?.error], [400, reason], `${r.status} ${r.text.slice(0, 120)}`);

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const org = await db.organization.create({ data: { name: `upload-${tag}` } });
  const hash = await bcrypt.hash(PASSWORD, 10);
  const sa = await db.user.create({ data: { username: `up_sa_${tag}`, password: hash, organizationId: org.id, role: 'SUPER_ADMIN', fullName: 'SA', employeeCode: `UPSA${tag}`.toUpperCase() } });
  const emp = await db.user.create({ data: { username: `up_emp_${tag}`, password: hash, organizationId: org.id, role: 'USER', fullName: 'Chi', employeeCode: `UPNV${tag}`.toUpperCase() } });
  const login = await fetch(base() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: sa.username, password: PASSWORD }) });
  assert.equal(login.status, 200, 'login');
  token = (await login.json()).token;
  const task = await db.task.create({ data: { name: `Chụp kệ ${tag}`, assignedTo: sa.id, createdById: sa.id, requirePhoto: true, organizationId: org.id } });

  const period = randomUUID(), slip = randomUUID(); // multer answers before the period or the slip is looked up
  const cases: Array<[string, string, Part[], string]> = [
    ['báo xong việc, a photo over 5 MB', `/tasks/${task.id}/complete`, [part('photos', BIG)], TOO_BIG],
    ['báo xong việc, 4 photos (max 3)', `/tasks/${task.id}/complete`, Array.from({ length: 4 }, () => part('photos')), TOO_MANY],
    ['check-in, a photo over 5 MB', '/checkins', [part('photo', BIG)], TOO_BIG],
    ['check-in, two photos', '/checkins', [part('photo'), part('photo')], TOO_MANY],
    ['ảnh đại diện của tôi, over 5 MB', '/auth/me/avatar', [part('avatar', BIG)], TOO_BIG],
    ['ảnh đại diện của tôi, not an image', '/auth/me/avatar', [part('avatar', Buffer.from('chữ'), 'text/plain', 'a.txt')], 'Ảnh đại diện phải là tệp ảnh.'],
    ['admin đặt ảnh đại diện, over 5 MB', `/admin/accounts/${emp.id}/avatar`, [part('avatar', BIG)], TOO_BIG],
    ['admin đặt ảnh đại diện, a GIF', `/admin/accounts/${emp.id}/avatar`, [part('avatar', Buffer.from('GIF89a'), 'image/gif', 'a.gif')], 'Ảnh đại diện phải là JPG, PNG hoặc WEBP.'],
    ['phiếu lương, a file over 5 MB', `/admin/payroll/periods/${period}/salary-files`, [part('files', BIG, 'application/pdf', 'a.pdf')], TOO_BIG],
    ['phiếu lương, 101 files (max 100)', `/admin/payroll/periods/${period}/salary-files`, Array.from({ length: 101 }, () => part('files', SMALL, 'application/pdf', 'a.pdf')), TOO_MANY],
    ['thay tệp một phiếu lương, over 5 MB', `/admin/payroll/slips/${slip}/salary-file`, [part('file', BIG, 'application/pdf', 'a.pdf')], TOO_BIG],
  ];
  for (const [name, path, parts, reason] of cases) await test(`${name} -> 400 "${reason}"`, async () => refused(await send(path, parts), reason));

  await test('nothing was saved: the task, the check-ins and both avatars are as before', async () => {
    const row = await db.task.findUnique({ where: { id: task.id } });
    assert.deepEqual([row.status, row.completionPhotos], ['PENDING', []]);
    assert.equal(await db.checkin.count({ where: { userId: sa.id } }), 0);
    assert.deepEqual((await db.user.findMany({ where: { id: { in: [sa.id, emp.id] } }, select: { avatarUrl: true } })).map((u: any) => u.avatarUrl), [null, null]);
  });

  server.close();
  await db.$disconnect();
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch(err => { console.error(err); process.exit(1); });
