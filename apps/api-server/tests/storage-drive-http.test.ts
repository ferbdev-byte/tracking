/**
 * Lưu chứng từ trên Google Drive của công ty (owner 09/11/2026), end to end on the real Express app, real PostgreSQL and a
 * local fake Google (GOOGLE_API_TEST_BASE): only the SUPER_ADMIN connects (accountant, IT, employee → 403); the public
 * callback trusts only a fresh signed state of an active SUPER_ADMIN of that company; the refresh token is kept encrypted;
 * after connecting, new files and record documents go to Drive (the row keeps only the Drive id) in <gốc>/<năm>/<tháng> and
 * open, link and bundle with the same bytes; the same bytes are never uploaded twice (also at the same moment); Drive down →
 * the file is kept in the database and the error is shown; moving old files is once per file (also two clicks at once);
 * disconnecting revokes at Google and new files stay in the database; one company never sees another's connection or files.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/storage-drive-http.test.ts
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';

const url = process.env.P0_REALDB_URL || '';
(() => {
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  if (!(parsed && ['localhost', '127.0.0.1'].includes(parsed.hostname) && /p0test/.test(parsed.pathname))) {
    console.error('Refusing to run: set P0_REALDB_URL to a LOCAL database whose name contains "p0test".');
    process.exit(2);
  }
})();

// ── A fake Google: OAuth token/revoke/userinfo and the few Drive calls Tracking makes. Like drive.file, each Google account
// sees only the files and folders created with its own permission; uploads answer Google's MD5 and size.
type FakeFile = { id: string; name: string; mime: string; parents: string[]; bytes: Buffer; owner: string };
const fake = {
  down: false,
  badChecksum: false, // Google answers an MD5 that does not match what was sent
  files: new Map<string, FakeFile>(),
  revoked: new Set<string>(),
  codes: new Map<string, string>(), // one-time code → refresh token
  access: new Map<string, string>(), // access token → refresh token
  owner: new Map<string, string>(), // refresh token → Google account
  n: 0,
};
const readBody = (req: http.IncomingMessage) => new Promise<Buffer>((ok) => { const c: Buffer[] = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); });
const send = (res: http.ServerResponse, status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const google = http.createServer(async (req, res) => {
  const u = new URL(req.url || '/', 'http://x');
  const body = await readBody(req);
  if (u.pathname === '/token') {
    const f = new URLSearchParams(body.toString());
    if (f.get('client_secret') !== 'test-client-secret') return send(res, 401, { error: 'invalid_client' });
    if (f.get('grant_type') === 'authorization_code') {
      const rt = fake.codes.get(f.get('code') || '');
      if (!rt) return send(res, 400, { error: 'invalid_grant' });
      fake.codes.delete(f.get('code') || '');
      const at = `at-${++fake.n}`; fake.access.set(at, rt);
      return send(res, 200, { access_token: at, refresh_token: rt, expires_in: 3599 });
    }
    const rt = f.get('refresh_token') || '';
    if (!rt.startsWith('rt-') || fake.revoked.has(rt)) return send(res, 400, { error: 'invalid_grant' });
    const at = `at-${++fake.n}`; fake.access.set(at, rt);
    return send(res, 200, { access_token: at, expires_in: 3599 });
  }
  if (u.pathname === '/revoke') { fake.revoked.add(new URLSearchParams(body.toString()).get('token') || ''); return send(res, 200, {}); }
  const at = String(req.headers.authorization || '').replace(/^Bearer /, '');
  const rt = fake.access.get(at);
  if (!rt || fake.revoked.has(rt)) return send(res, 401, { error: 'invalid_token' });
  const me = fake.owner.get(rt)!;
  const mine = (id: string) => { const f = fake.files.get(id); return f && f.owner === me ? f : undefined; };
  if (u.pathname === '/userinfo') return send(res, 200, { email: me });
  if (fake.down) return send(res, 503, { error: 'backendError' });
  if (u.pathname === '/drive/v3/files' && req.method === 'POST') {
    const m = JSON.parse(body.toString());
    const id = `fld-${++fake.n}`;
    fake.files.set(id, { id, name: m.name, mime: m.mimeType, parents: m.parents || ['root'], bytes: Buffer.alloc(0), owner: me });
    return send(res, 200, { id });
  }
  if (u.pathname === '/drive/v3/files' && req.method === 'GET') {
    const q = u.searchParams.get('q') || '';
    const name = /name='([^']*)'/.exec(q)?.[1], parent = /'([^']*)' in parents/.exec(q)?.[1];
    const hit = [...fake.files.values()].find((f) => f.owner === me && f.mime === 'application/vnd.google-apps.folder' && f.name === name && f.parents.includes(parent || ''));
    return send(res, 200, { files: hit ? [{ id: hit.id }] : [] });
  }
  if (u.pathname === '/upload/drive/v3/files' && req.method === 'POST') {
    const boundary = /boundary=([^;]+)/.exec(String(req.headers['content-type']))?.[1] || '';
    const parts = body.toString('latin1').split(`--${boundary}`);
    const metaPart = parts[1], filePart = parts[2];
    const meta = JSON.parse(Buffer.from(metaPart.slice(metaPart.indexOf('\r\n\r\n') + 4).replace(/\r\n$/, ''), 'latin1').toString('utf8'));
    const mime = /content-type: ([^\r\n]+)/i.exec(filePart)?.[1] || '';
    const bytes = Buffer.from(filePart.slice(filePart.indexOf('\r\n\r\n') + 4).replace(/\r\n$/, ''), 'latin1');
    const id = `file-${++fake.n}`;
    fake.files.set(id, { id, name: meta.name, mime, parents: meta.parents, bytes, owner: me });
    const md5 = createHash('md5').update(fake.badChecksum ? Buffer.from('x') : bytes).digest('hex');
    return send(res, 200, { id, md5Checksum: md5, size: String(bytes.length) });
  }
  const one = /^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname);
  if (one && req.method === 'GET' && u.searchParams.get('alt') === 'media') {
    const f = mine(decodeURIComponent(one[1]));
    if (!f) return send(res, 404, { error: 'notFound' });
    res.writeHead(200, { 'content-type': f.mime }); return res.end(f.bytes);
  }
  if (one && req.method === 'DELETE') { if (mine(decodeURIComponent(one[1]))) fake.files.delete(decodeURIComponent(one[1])); res.writeHead(204); return res.end(); }
  return send(res, 404, { error: 'unknown fake route' });
});

process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-http-test-secret-0123456789-abcdefghij';
process.env.NODE_ENV = 'development';
process.env.RATE_LIMIT_API = '100000';
process.env.RATE_LIMIT_LOGIN = process.env.RATE_LIMIT_LOGIN || '100000';
process.env.BANK_SECRETS_KEY = randomBytes(32).toString('base64');
process.env.BANK_POLLING_ENABLED = 'false';
process.env.CORS_ORIGIN = 'http://localhost:3011,https://web.congty.test';
process.env.GOOGLE_OAUTH_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_OAUTH_REDIRECT_URI = 'http://127.0.0.1/api/v1/storage/google/callback';
delete process.env.BANK_LIVE_ENABLED;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { signState } = require('../src/services/storage/googleDrive');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { resetCaches, ROOT_FOLDER, finish } = require('../src/services/storage/fileStore');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `SD-${randomUUID().slice(0, 12)}`;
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
async function call(token: string, method: string, path: string, body?: unknown) {
  const r = await fetch(root() + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
async function upload(token: string, bytes: Buffer, name: string) {
  const form = new FormData();
  form.append('file', new Blob([bytes]), name);
  const r = await fetch(root() + '/accounting/files', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ }
  return { status: r.status, json, text };
}
const bytesOf = async (token: string, path: string) => {
  const r = await fetch(root() + path, { headers: { authorization: `Bearer ${token}` } });
  return { status: r.status, bytes: Buffer.from(await r.arrayBuffer()) };
};
/** The browser coming back from Google: the API answers with a redirect to the web page. */
async function callback(qs: Record<string, string>) {
  const r = await fetch(root() + `/storage/google/callback?${new URLSearchParams(qs)}`, { redirect: 'manual' });
  assert.equal(r.status, 302);
  return r.headers.get('location') || '';
}
/** A Google sign-in that ends with a one-time code for a new refresh token. */
const grant = (account = 'luutru@congty.test') => { const code = `code-${randomUUID()}`; const rt = `rt-${randomUUID()}`; fake.codes.set(code, rt); fake.owner.set(rt, account); return { code, rt }; };
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const today = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10);
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(1500), Buffer.from([0xff, 0xd9])]);
const driveUploads = () => [...fake.files.values()].filter((f) => f.mime !== 'application/vnd.google-apps.folder');

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  await new Promise((r) => google.listen(0, '127.0.0.1', () => r(null)));
  process.env.GOOGLE_API_TEST_BASE = `http://127.0.0.1:${(google.address() as any).port}`;
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const roles = { e: await systemRole('EMPLOYEE'), acc: await systemRole('ACCOUNTANT'), it: await systemRole('IT'), sa: await systemRole('SUPER_ADMIN') };
  const orgA = (await db.organization.create({ data: { name: `sd-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `sd-b-${tag}` } })).id as string;
  const mk = (key: string, org: string, role: string, roleId: string | null) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const sa = await mk('sa', orgA, 'SUPER_ADMIN', roles.sa.id);
  const kt = await mk('kt', orgA, 'ACCOUNTANT', roles.acc.id);
  // uploads are limited to 10 a minute per person: spread them over several accountants of the same company
  const kt2 = await mk('kt2', orgA, 'ACCOUNTANT', roles.acc.id);
  const kt3 = await mk('kt3', orgA, 'ACCOUNTANT', roles.acc.id);
  const kt4 = await mk('kt4', orgA, 'ACCOUNTANT', roles.acc.id);
  const it = await mk('it', orgA, 'IT', roles.it.id);
  const e1 = await mk('e1', orgA, 'USER', roles.e.id);
  const saB = await mk('sab', orgB, 'SUPER_ADMIN', roles.sa.id);
  const ktB = await mk('ktb', orgB, 'ACCOUNTANT', roles.acc.id);
  const [tSA, tKT, tKT2, tKT3, tKT4, tIT, tE1, tSAB, tKTB] = await Promise.all([sa, kt, kt2, kt3, kt4, it, e1, saB, ktB].map((u) => login(u.username)));
  const conns = (org: string) => db.$queryRawUnsafe(`SELECT * FROM "StorageConnection" WHERE "organizationId"=$1 ORDER BY "connectedAt"`, org) as Promise<any[]>;
  const fileRow = async (id: string) => ((await db.$queryRawUnsafe(`SELECT "storage","externalId","byteSize",octet_length("content") AS "inDb" FROM "AccountingFile" WHERE "id"=$1`, id)) as any[])[0];
  const entry = async (title: string) => {
    const id = randomUUID();
    const r = await call(tKT, 'POST', '/accounting/entries', { id, kind: 'EXPENSE', title, party: 'Nhà cung cấp Test', amount: '180000', date: today() });
    assert.equal(r.status, 201, r.text);
    return id;
  };
  const view = (id: string) => call(tKT, 'GET', `/accounting/entries/${id}`);

  await test('not set up on the server: the status says so and "Kết nối" answers 503 DRIVE_NOT_CONFIGURED', async () => {
    const keep = process.env.GOOGLE_OAUTH_CLIENT_ID;
    delete process.env.GOOGLE_OAUTH_CLIENT_ID;
    try {
      const s = await call(tSA, 'GET', '/accounting/storage');
      assert.equal(s.status, 200, s.text);
      assert.equal(s.json.configured, false);
      assert.deepEqual(s.json.missing, ['GOOGLE_OAUTH_CLIENT_ID'], 'only the names of what is missing, never a value');
      assert.equal(s.json.connection, null);
      const r = await call(tSA, 'POST', '/accounting/storage/google/start');
      assert.equal(r.status, 503, r.text);
      assert.equal(r.json.code, 'DRIVE_NOT_CONFIGURED');
    } finally { process.env.GOOGLE_OAUTH_CLIENT_ID = keep; }
  });

  await test('only the SUPER_ADMIN: accountant → 403 OWNER_ONLY, IT and employee → 403, nothing is created', async () => {
    for (const [path, method] of [['/accounting/storage', 'GET'], ['/accounting/storage/google/start', 'POST'], ['/accounting/storage/google/disconnect', 'POST'], ['/accounting/storage/migrate', 'POST']]) {
      const r = await call(tKT, method, path);
      assert.equal(r.status, 403, `${path}: ${r.text}`);
      assert.equal(r.json.code, 'OWNER_ONLY');
      for (const t of [tIT, tE1]) assert.equal((await call(t, method, path)).status, 403, path);
    }
    assert.equal((await conns(orgA)).length, 0);
  });

  let oldFile = '';
  const oldBytes = jpeg();
  await test('before connecting, a file is kept in the database exactly as today', async () => {
    const r = await upload(tKT, oldBytes, 'truoc-khi-noi.jpg');
    assert.equal(r.status, 201, r.text);
    oldFile = r.json.id;
    const row = await fileRow(oldFile);
    assert.equal(row.storage, 'DB');
    assert.equal(Number(row.inDb), oldBytes.length);
  });

  await test('"Kết nối Google Drive": a Google sign-in address with the narrow drive.file scope, offline access and a signed state', async () => {
    const r = await call(tSA, 'POST', '/accounting/storage/google/start');
    assert.equal(r.status, 200, r.text);
    const u = new URL(r.json.url);
    assert.equal(u.origin + u.pathname, `${process.env.GOOGLE_API_TEST_BASE}/auth`);
    assert.equal(u.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file openid email');
    assert.equal(u.searchParams.get('access_type'), 'offline');
    assert.equal(u.searchParams.get('prompt'), 'consent');
    assert.equal(u.searchParams.get('client_id'), 'test-client-id');
    assert.ok((u.searchParams.get('state') || '').includes('.'), 'signed state');
  });

  await test('the public callback refuses: forged, expired, accountant, other company, denied, missing code — nothing connected, no code in the address', async () => {
    const good = signState(orgA, sa.id);
    const cases: Array<[Record<string, string>, string]> = [
      [{ state: 'abc.def', code: grant().code }, 'DRIVE_STATE'],
      // a changed first MAC character (6 whole bits): the old `good.slice(0, -2) + 'xx'` decoded to the true MAC about 1 in 1000 runs
      [{ state: good.replace(/\.(.)/, (_, c) => '.' + (c === 'A' ? 'B' : 'A')), code: grant().code }, 'DRIVE_STATE'],
      [{ state: signState(orgA, sa.id, -1000), code: grant().code }, 'DRIVE_STATE'],
      [{ state: signState(orgA, kt.id), code: grant().code }, 'OWNER_ONLY'],
      [{ state: signState(orgB, sa.id), code: grant().code }, 'OWNER_ONLY'],
      [{ state: good, error: 'access_denied' }, 'DRIVE_DENIED'],
      [{ state: good }, 'DRIVE_STATE'],
      [{ state: good, code: 'not-a-google-code' }, 'DRIVE_UNAVAILABLE'],
    ];
    for (const [qs, code] of cases) {
      const to = await callback(qs);
      assert.equal(to, `https://web.congty.test/accounting/accounts?drive=error&code=${code}#luu-tru`, JSON.stringify(qs));
    }
    assert.equal((await conns(orgA)).length, 0);
    assert.equal((await conns(orgB)).length, 0);
  });

  let rt1 = '';
  await test('connect: back on the web with drive=ok; one ACTIVE connection, refresh token only encrypted, root folder made, audited', async () => {
    const start = await call(tSA, 'POST', '/accounting/storage/google/start');
    const g = grant(); rt1 = g.rt;
    const to = await callback({ state: new URL(start.json.url).searchParams.get('state')!, code: g.code });
    assert.equal(to, 'https://web.congty.test/accounting/accounts?drive=ok#luu-tru');
    const c = await conns(orgA);
    assert.equal(c.length, 1);
    assert.equal(c[0].status, 'ACTIVE');
    assert.equal(c[0].accountEmail, 'luutru@congty.test');
    assert.equal(c[0].connectedBy, sa.id);
    assert.ok(c[0].secret && !c[0].secret.includes(g.rt), 'the refresh token is never stored in plain text');
    assert.equal(fake.files.get(c[0].rootFolderId)?.name, ROOT_FOLDER);
    const audit: any[] = await db.$queryRawUnsafe(`SELECT "metadata" FROM "AuditLog" WHERE "organizationId"=$1 AND "action"='STORAGE_CONNECTED'`, orgA);
    assert.equal(audit.length, 1);
    assert.ok(!audit[0].metadata.includes(g.rt));
    const s = await call(tSA, 'GET', '/accounting/storage');
    assert.equal(s.json.configured, true);
    assert.deepEqual(s.json.missing, []);
    assert.equal(s.json.connection.status, 'ACTIVE');
    assert.equal(s.json.connection.accountEmail, 'luutru@congty.test');
    assert.equal(s.json.connection.connectedByName, 'Người dùng SA');
    assert.equal(s.json.connection.secret, undefined, 'the secret never leaves the server');
    assert.deepEqual(s.json.counts, { drive: 0, database: 1 });
    // the same state is used once: replayed (even with another valid code) it connects nothing
    const replay = await callback({ state: new URL(start.json.url).searchParams.get('state')!, code: grant().code });
    assert.equal(replay, 'https://web.congty.test/accounting/accounts?drive=error&code=DRIVE_STATE#luu-tru');
    assert.equal((await conns(orgA)).length, 1);
  });

  let driveFile = '';
  const driveBytes = jpeg();
  await test('after connecting: a new file goes to Drive in <gốc>/<năm>/<tháng>, the row keeps only the id, it opens with the same bytes', async () => {
    resetCaches(); // as after a server restart: the token is fetched again from the stored (encrypted) refresh token
    const r = await upload(tKT, driveBytes, 'Hóa đơn xăng.jpg');
    assert.equal(r.status, 201, r.text);
    driveFile = r.json.id;
    const row = await fileRow(driveFile);
    assert.equal(row.storage, 'GOOGLE_DRIVE');
    assert.equal(row.inDb, null, 'no bytes in the database');
    assert.equal(row.byteSize, driveBytes.length);
    const f = fake.files.get(row.externalId)!;
    assert.ok(f.bytes.equals(driveBytes));
    assert.equal(f.name, 'Hóa đơn xăng.jpg');
    const month = fake.files.get(f.parents[0])!, year = fake.files.get(month.parents[0])!;
    assert.deepEqual([year.name, month.name], [today().slice(0, 4), today().slice(5, 7)]);
    assert.equal(year.parents[0], (await conns(orgA))[0].rootFolderId);
    const open = await bytesOf(tKT, `/accounting/files/${driveFile}`);
    assert.equal(open.status, 200);
    assert.ok(open.bytes.equals(driveBytes));
    const lib = await call(tKT, 'GET', '/accounting/library');
    assert.equal(lib.json.data.find((x: any) => x.id === driveFile).size, driveBytes.length);
  });

  await test('the same bytes again (also two at the same moment): the stored file, nothing uploaded a second time', async () => {
    const before = driveUploads().length;
    const again = await upload(tKT, driveBytes, 'gui-lai.jpg');
    assert.equal(again.status, 200, again.text);
    assert.equal(again.json.id, driveFile);
    assert.equal(driveUploads().length, before);
    const twin = jpeg();
    const [a, b] = await Promise.all([upload(tKT3, twin, 'cung-luc-1.jpg'), upload(tKT4, twin, 'cung-luc-2.jpg')]);
    assert.deepEqual([a.status, b.status].sort(), [200, 201], `${a.text} ${b.text}`);
    assert.equal(a.json.id, b.json.id);
    assert.equal(driveUploads().filter((f) => f.bytes.equals(twin)).length, 1, 'the extra Drive copy is removed');
  });

  await test('a record: its own document goes to Drive too; a linked Drive file and the bundle open with the same bytes', async () => {
    const id = await entry('Mua dầu nhớt');
    const doc = jpeg();
    const form = new FormData();
    form.append('version', String((await view(id)).json.entry.version));
    form.append('file', new Blob([doc]), 'Phiếu dầu.jpg');
    const r = await fetch(root() + `/accounting/entries/${id}/documents`, { method: 'POST', headers: { authorization: `Bearer ${tKT2}` }, body: form });
    assert.equal(r.status, 201, await r.text());
    const own: any[] = await db.$queryRawUnsafe(`SELECT "id","storage","externalId","content","byteSize" FROM "AccountingDocument" WHERE "entryId"=$1`, id);
    assert.equal(own[0].storage, 'GOOGLE_DRIVE');
    assert.equal(own[0].content, null);
    assert.equal(own[0].byteSize, doc.length);
    assert.ok((await bytesOf(tKT, `/accounting/documents/${own[0].id}`)).bytes.equals(doc));
    const v = await view(id);
    const link = await call(tKT, 'POST', `/accounting/files/${driveFile}/link`, { entryId: id, version: v.json.entry.version });
    assert.equal(link.status, 200, link.text);
    assert.ok((await bytesOf(tKT, `/accounting/documents/${link.json.documentId}`)).bytes.equals(driveBytes));
    const zip = await bytesOf(tKT, `/accounting/library/bundle?entryId=${id}`);
    assert.equal(zip.status, 200);
    assert.ok(zip.bytes.includes(doc) && zip.bytes.includes(driveBytes), 'the bundle carries the Drive bytes');
  });

  await test('Drive down: the file is kept in the database (never lost), the error is shown, opening a Drive file → 502; back up → cleared', async () => {
    fake.down = true;
    try {
      const b = jpeg();
      const r = await upload(tKT2, b, 'luc-drive-loi.jpg');
      assert.equal(r.status, 201, r.text);
      const row = await fileRow(r.json.id);
      assert.equal(row.storage, 'DB');
      assert.equal(Number(row.inDb), b.length);
      const s = await call(tSA, 'GET', '/accounting/storage');
      assert.match(s.json.connection.lastError, /Google Drive lỗi, tệp đã giữ trong database/);
      const open = await call(tKT, 'GET', `/accounting/files/${driveFile}`);
      assert.equal(open.status, 502, open.text);
      assert.equal(open.json.code, 'DRIVE_UNAVAILABLE');
      assert.ok((await bytesOf(tKT, `/accounting/files/${r.json.id}`)).bytes.equals(b));
    } finally { fake.down = false; }
    assert.equal((await upload(tKT2, jpeg(), 'drive-tro-lai.jpg')).status, 201);
    assert.equal((await call(tSA, 'GET', '/accounting/storage')).json.connection.lastError, null);
  });

  await test('Google keeps a copy that does not match (MD5): it is never used — a new file stays in the database, an old one is not moved', async () => {
    const dbRows = async () => ((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "AccountingFile" WHERE "organizationId"=$1 AND "storage"='DB'`, orgA)) as any[])[0].n;
    fake.badChecksum = true;
    try {
      const b = jpeg();
      const r = await upload(tKT4, b, 'md5-khong-khop.jpg');
      assert.equal(r.status, 201, r.text);
      const row = await fileRow(r.json.id);
      assert.equal(row.storage, 'DB');
      assert.equal(Number(row.inDb), b.length);
      const before = await dbRows();
      const m = await call(tSA, 'POST', '/accounting/storage/migrate');
      assert.equal(m.status, 200, m.text);
      assert.equal(m.json.moved, 0);
      assert.equal(await dbRows(), before, 'no database copy emptied');
      assert.match((await call(tSA, 'GET', '/accounting/storage')).json.connection.lastError, /không khớp/);
      assert.equal(driveUploads().filter((f) => f.bytes.equals(b)).length, 0, 'the bad Drive copies were deleted');
    } finally { fake.badChecksum = false; }
  });

  await test('"Chuyển tệp cũ lên Drive": each old file moved once (two clicks at once too), same bytes after, then nothing left', async () => {
    const dbRows = async () => ((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "AccountingFile" WHERE "organizationId"=$1 AND "storage"='DB'`, orgA)) as any[])[0].n;
    const left = await dbRows();
    assert.ok(left >= 2, 'the file from before connecting and the one from when Drive was down');
    const before = driveUploads().length;
    const [a, b] = await Promise.all([call(tSA, 'POST', '/accounting/storage/migrate'), call(tSA, 'POST', '/accounting/storage/migrate')]);
    assert.equal(a.status, 200, a.text);
    assert.equal(b.status, 200, b.text);
    assert.equal(a.json.moved + b.json.moved, left, 'every file moved exactly once');
    assert.equal(await dbRows(), 0);
    assert.equal(driveUploads().length, before + left, 'no second Drive copy left behind');
    const row = await fileRow(oldFile);
    assert.equal(row.storage, 'GOOGLE_DRIVE');
    assert.equal(row.inDb, null);
    assert.ok((await bytesOf(tKT, `/accounting/files/${oldFile}`)).bytes.equals(oldBytes));
    const again = await call(tSA, 'POST', '/accounting/storage/migrate');
    assert.deepEqual(again.json, { moved: 0, left: 0 });
    assert.equal((await call(tSA, 'GET', '/accounting/storage')).json.connection.lastError, null, 'a move that worked clears the earlier error');
    const audit: any[] = await db.$queryRawUnsafe(`SELECT 1 FROM "AuditLog" WHERE "organizationId"=$1 AND "action"='STORAGE_MIGRATED'`, orgA);
    assert.ok(audit.length >= 1);
  });

  await test('companies are separate: B has no connection, keeps its files in the database, never opens A\'s files', async () => {
    const s = await call(tSAB, 'GET', '/accounting/storage');
    assert.equal(s.json.connection, null);
    assert.deepEqual(s.json.counts, { drive: 0, database: 0 });
    const r = await upload(tKTB, jpeg(), 'cong-ty-b.jpg');
    assert.equal(r.status, 201, r.text);
    assert.equal((await fileRow(r.json.id)).storage, 'DB');
    assert.equal((await call(tKTB, 'GET', `/accounting/files/${driveFile}`)).status, 404);
    assert.equal((await call(tSAB, 'POST', '/accounting/storage/migrate')).json.code, 'DRIVE_NOT_CONNECTED');
    assert.equal((await call(tSAB, 'POST', '/accounting/storage/google/disconnect')).json.already, true);
    assert.equal((await conns(orgA))[0].status, 'ACTIVE', "B's disconnect never touches A");
  });

  await test('"Ngắt kết nối": revoked at Google, secret deleted, audited; new files stay in the database; Drive files say reconnect (409)', async () => {
    const r = await call(tSA, 'POST', '/accounting/storage/google/disconnect');
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.already, false);
    assert.ok(fake.revoked.has(rt1), 'Google was asked to drop the permission');
    const c = await conns(orgA);
    assert.equal(c[0].status, 'REVOKED');
    assert.equal(c[0].secret, null);
    assert.equal(c[0].revokedBy, sa.id);
    assert.equal((await call(tSA, 'POST', '/accounting/storage/google/disconnect')).json.already, true, 'a second click changes nothing');
    const audit: any[] = await db.$queryRawUnsafe(`SELECT 1 FROM "AuditLog" WHERE "organizationId"=$1 AND "action"='STORAGE_DISCONNECTED'`, orgA);
    assert.equal(audit.length, 1);
    const n = await upload(tKT3, jpeg(), 'sau-khi-ngat.jpg');
    assert.equal(n.status, 201, n.text);
    assert.equal((await fileRow(n.json.id)).storage, 'DB');
    const open = await call(tKT, 'GET', `/accounting/files/${driveFile}`);
    assert.equal(open.status, 409, open.text);
    assert.equal(open.json.code, 'DRIVE_DISCONNECTED');
  });

  await test('another Google account while documents are on Drive: refused (DRIVE_OTHER_ACCOUNT), its permission revoked, nothing connected', async () => {
    const s = await call(tSA, 'POST', '/accounting/storage/google/start');
    const other = grant('ca-nhan@gmail.test');
    const to = await callback({ state: new URL(s.json.url).searchParams.get('state')!, code: other.code });
    assert.equal(to, 'https://web.congty.test/accounting/accounts?drive=error&code=DRIVE_OTHER_ACCOUNT#luu-tru');
    assert.ok(fake.revoked.has(other.rt), 'the permission just granted is dropped at Google');
    assert.equal((await conns(orgA)).filter((c) => c.status === 'ACTIVE').length, 0);
    assert.equal(((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "StorageConnection" WHERE "organizationId"=$1 AND "accountEmail"='ca-nhan@gmail.test'`, orgA)) as any[])[0].n, 0);
  });

  await test('reconnect (two Google returns at once): exactly one ACTIVE connection, the same root folder, Drive files open again', async () => {
    const firstRoot = (await conns(orgA))[0].rootFolderId;
    const s1 = await call(tSA, 'POST', '/accounting/storage/google/start');
    const s2 = await call(tSA, 'POST', '/accounting/storage/google/start');
    const [g1, g2] = [grant(), grant()];
    const tos = await Promise.all([
      callback({ state: new URL(s1.json.url).searchParams.get('state')!, code: g1.code }),
      callback({ state: new URL(s2.json.url).searchParams.get('state')!, code: g2.code }),
    ]);
    assert.ok(tos.some((t) => t.includes('drive=ok')), tos.join(' '));
    const active = (await conns(orgA)).filter((c) => c.status === 'ACTIVE');
    assert.equal(active.length, 1);
    assert.equal(active[0].rootFolderId, firstRoot, 'no second root folder in the company Drive');
    assert.equal([...fake.files.values()].filter((f) => f.name === ROOT_FOLDER).length, 1);
    assert.ok((await bytesOf(tKT, `/accounting/files/${driveFile}`)).bytes.equals(driveBytes));
    // connecting again while connected: the replaced permission is dropped at Google too (and the loser's above)
    const s3 = await call(tSA, 'POST', '/accounting/storage/google/start');
    const g3 = grant();
    assert.match(await callback({ state: new URL(s3.json.url).searchParams.get('state')!, code: g3.code }), /drive=ok/);
    assert.ok(fake.revoked.has(g1.rt) && fake.revoked.has(g2.rt), 'earlier permissions revoked');
    assert.ok(!fake.revoked.has(g3.rt));
  });

  await test('a file changed on Drive is refused (409 DRIVE_FILE_CHANGED), never served as the original', async () => {
    const f = fake.files.get((await fileRow(driveFile)).externalId)!;
    const original = f.bytes;
    f.bytes = Buffer.concat([original.subarray(0, 100), Buffer.from('sua'), original.subarray(103)]);
    try {
      const r = await call(tKT, 'GET', `/accounting/files/${driveFile}`);
      assert.equal(r.status, 409, r.text);
      assert.equal(r.json.code, 'DRIVE_FILE_CHANGED');
    } finally { f.bytes = original; }
    assert.ok((await bytesOf(tKT, `/accounting/files/${driveFile}`)).bytes.equals(driveBytes));
  });

  await test('a file deleted by hand on Drive: opening it says so (410 DRIVE_FILE_MISSING), not "try later"', async () => {
    const row = await fileRow(driveFile);
    const kept = fake.files.get(row.externalId)!;
    fake.files.delete(row.externalId);
    try {
      const r = await call(tKT, 'GET', `/accounting/files/${driveFile}`);
      assert.equal(r.status, 410, r.text);
      assert.equal(r.json.code, 'DRIVE_FILE_MISSING');
    } finally { fake.files.set(kept.id, kept); }
  });

  await test('two Google returns where B reads before A commits and writes after: no permission stays granted at Google unseen', async () => {
    // The order the reconnect race above can take (B225: its one red run in test:all), forced through finish()'s db handle:
    // B's SELECT … FOR UPDATE sees nothing, then A's transaction commits, then B goes on (its UPDATE takes a new snapshot).
    assert.equal((await call(tSA, 'POST', '/accounting/storage/google/disconnect')).status, 200);
    let bRead = () => {}, aCommitted = () => {};
    const bReadDone = new Promise<void>((r) => { bRead = r; }), aDone = new Promise<void>((r) => { aCommitted = r; });
    const plain = { $queryRaw: db.$queryRaw.bind(db), $executeRaw: db.$executeRaw.bind(db) };
    const dbA = { ...plain, $transaction: async (fn: any) => { await bReadDone; const out = await db.$transaction(fn); aCommitted(); return out; } };
    const pauseAfterLock = (tx: any) => new Proxy(tx, {
      get: (t, k) => k === '$queryRaw'
        ? async (q: TemplateStringsArray, ...v: unknown[]) => { const rows = await t.$queryRaw(q, ...v); if (q.join('').includes('FOR UPDATE')) { bRead(); await aDone; } return rows; }
        : typeof t[k] === 'function' ? t[k].bind(t) : t[k],
    });
    const dbB = { ...plain, $transaction: (fn: any) => db.$transaction((tx: any) => fn(pauseAfterLock(tx))) };
    const [gA, gB] = [grant(), grant()];
    const out = await Promise.allSettled([finish(dbA, { state: signState(orgA, sa.id), code: gA.code }), finish(dbB, { state: signState(orgA, sa.id), code: gB.code })]);
    const active = (await conns(orgA)).filter((c) => c.status === 'ACTIVE');
    assert.equal(active.length, 1, out.map((o) => o.status).join(' '));
    assert.equal([gA.rt, gB.rt].filter((rt) => fake.revoked.has(rt)).length, 1, 'the permission of the connection that is not ACTIVE is dropped at Google, the ACTIVE one kept');
  });
}

main()
  .catch((e) => { console.error(e); results.push(['setup', false]); })
  .finally(async () => {
    server.close();
    google.close();
    await db.$disconnect();
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed (Google Drive storage; real PostgreSQL, fake Google)`);
    process.exit(failed ? 1 : 0);
  });
