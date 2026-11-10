// Website admin, phase 3 (document-destruction jobs and the public lookup by code) on a schema built from the real migration files
// (PGlite via accounting-fixture.cjs). Calls the two routers over HTTP the way the site (public, with a site key) and the owner (admin,
// logged in) will. ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite installation; no real database is touched.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const express = require('express');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const { db, load, actors } = fx;
  const root = path.resolve(__dirname, '..');
  await db.exec(`CREATE TABLE IF NOT EXISTS "AuditLog" (id TEXT PRIMARY KEY,"organizationId" TEXT,"actorUserId" TEXT,action TEXT,"resourceType" TEXT,"resourceId" TEXT,metadata TEXT)`);

  const service = load(path.join(root, 'src/services/website/destruction.ts'));
  const publicRouter = load(path.join(root, 'src/routes/publicSite.ts')).default;
  const adminRouter = load(path.join(root, 'src/routes/website.ts')).default;
  const app = express();
  app.use('/api/v1/public/site', publicRouter);
  app.use(express.json({ limit: '10mb' }));
  app.use((req, _res, next) => { req.authUser = actors[req.headers['x-fixture-actor']] || actors.user; next(); });
  app.use('/api/v1/website', adminRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';

  const logged = [];
  const realLog = console.log, realError = console.error;
  console.log = (...a) => { logged.push(a.join(' ')); };
  console.error = (...a) => { logged.push(a.join(' ')); };

  const adm = (p, who, method = 'GET', body) => fetch(base + '/website' + p, { method, headers: { 'Content-Type': 'application/json', 'X-Fixture-Actor': who }, body: body === undefined ? undefined : JSON.stringify(body) });
  const look = (code, key) => fetch(base + '/public/site/destruction/' + encodeURIComponent(code), { headers: key ? { 'X-Site-Key': key } : {} });
  const rowsOf = async (sql, params = []) => (await db.query(sql, params)).rows;
  const CODE = /^BL-[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/;
  const CERT = 'https://drive.example.com/certificate/abc';

  let failed = 0;
  const check = async (name, fn) => { try { await fn(); realLog('PASS: ' + name); } catch (error) { failed++; realLog('FAIL: ' + name + '\n  ' + String(error.message).split('\n').join('\n  ')); } };

  const siteA = await (await adm('/sites', 'checker', 'POST', { name: 'baolongscrap.vn' })).json();
  const siteB = await (await adm('/sites', 'outsiderOwner', 'POST', { name: 'baolongscrap.vn' })).json();
  const keyA = siteA.key, keyB = siteB.key;

  await check('codes are 10 characters from a 32-letter alphabet with no I, O, 0 or 1, and 2000 of them never repeat; a typed code is read leniently', async () => {
    const seen = new Set();
    for (let i = 0; i < 2000; i++) { const c = service.newCode(); assert.match(c, CODE); seen.add(c); }
    assert.equal(seen.size, 2000);
    assert.equal(service.normalizeCode(' bl-ab2cd-ef3gh '), 'BL-AB2CD-EF3GH'.replace('G', 'G'), 'case and spaces are forgiven');
    for (const bad of ['', 'BL-ABCDE', 'BL-ABCDE-FGHIJ0', 'BL-0OI1A-BCDEF', 'XX-ABCDE-FGHJK', 'BL-ABCDE-FGHJK-', null, undefined, 42, 'x'.repeat(100)]) assert.equal(service.normalizeCode(bad), null, String(bad));
  });

  await check('jobs are for the SUPER_ADMIN only (403 OWNER_ONLY); the public lookup needs a site key (401)', async () => {
    for (const who of ['maker', 'it', 'admin', 'manager', 'user', 'outsider']) {
      for (const [method, p, body] of [['GET', '/destruction'], ['GET', '/destruction/' + randomUUID()], ['POST', '/destruction', { clientName: 'x', serviceType: 'y' }], ['PATCH', '/destruction/' + randomUUID(), { version: 1, status: 'PROCESSING' }]]) {
        const res = await adm(p, who, method, body);
        assert.equal(res.status, 403, who + ' ' + method + ' ' + p); assert.equal((await res.json()).code, 'OWNER_ONLY');
      }
    }
    assert.equal((await look('BL-ABCDE-FGHJK', null)).status, 401);
    assert.equal((await look('BL-ABCDE-FGHJK', 'bls_' + 'a'.repeat(48))).status, 401);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "DestructionJob"`))[0].n, 0, 'the refused calls wrote nothing');
  });

  const first = { id: randomUUID(), clientName: 'Bệnh viện Đa khoa mẫu', serviceType: 'Tiêu hủy giấy' };
  let code1;
  await check('a job is created once with a server-made code: a double press and a concurrent burst make one row and one code', async () => {
    const res = await adm('/destruction', 'checker', 'POST', first);
    assert.equal(res.status, 201); const body = await res.json(); assert.equal(body.id, first.id); assert.match(body.code, CODE); code1 = body.code;
    const row = (await rowsOf(`SELECT * FROM "DestructionJob" WHERE id=$1`, [first.id]))[0];
    assert.deepEqual({ status: row.status, v: row.version, org: row.organizationId, by: row.createdBy, video: row.videoUrl, cert: row.certificateUrl, code: row.code }, { status: 'RECEIVED', v: 1, org: 'org-a', by: 'checker', video: null, cert: null, code: code1 });
    const again = await adm('/destruction', 'checker', 'POST', first);
    assert.equal(again.status, 200); assert.deepEqual(await again.json(), { id: first.id, code: code1, duplicate: true });
    const burst = { id: randomUUID(), clientName: 'Công ty gửi dồn dập', serviceType: 'Xử lý chất thải nguy hại' };
    const results = await Promise.all(Array.from({ length: 6 }, () => adm('/destruction', 'checker', 'POST', burst)));
    const bodies = await Promise.all(results.map((r) => r.json()));
    assert.equal(results.filter((r) => r.status === 201).length, 1); assert.ok(results.every((r) => r.status === 201 || r.status === 200));
    assert.equal(new Set(bodies.map((b) => b.code)).size, 1, 'every answer carries the same code');
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "DestructionJob" WHERE id=$1`, [burst.id]))[0].n, 1);
    const other = await adm('/destruction', 'checker', 'POST', { clientName: 'Khách khác', serviceType: 'Tiêu hủy giấy' });
    assert.equal(other.status, 201); assert.notEqual((await other.json()).code, code1);
    const fromOther = await adm('/destruction', 'outsiderOwner', 'POST', { ...first });
    assert.equal(fromOther.status, 409); assert.equal((await fromOther.json()).code, 'ID_REUSED');
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "resourceId"=$1 AND action='DESTRUCTION_JOB_CREATE'`, [first.id]))[0].n, 1, 'the resend left no second audit row');
    assert.equal((await adm('/destruction', 'checker', 'POST', { clientName: 'Mặc định loại', status: 'RECEIVED' })).status, 201, 'a new job may say it is received');
  });

  await check('bad input is 400 naming the field only, nothing stored', async () => {
    const before = (await rowsOf(`SELECT count(*)::int AS n FROM "DestructionJob"`))[0].n;
    const cases = [
      [{ serviceType: 'a' }, 'clientName'], [{ clientName: '   ', serviceType: 'a' }, 'clientName'], [{ clientName: 'x'.repeat(161), serviceType: 'a' }, 'clientName'], [{ clientName: 7, serviceType: 'a' }, 'clientName'],
      [{ clientName: 'a', serviceType: 'x'.repeat(81) }, 'serviceType'], [{ clientName: 'a', serviceType: '' }, 'serviceType'],
      [{ clientName: 'a', serviceType: 'b', status: 'COMPLETED' }, 'status'], [{ clientName: 'a', serviceType: 'b', status: 'DONE' }, 'status'],
      [{ clientName: 'a', serviceType: 'b', id: 'not-a-uuid' }, null],
    ];
    for (const [body, fieldName] of cases) {
      const res = await adm('/destruction', 'checker', 'POST', body); assert.equal(res.status, 400, JSON.stringify(body));
      const out = await res.json(); if (fieldName) { assert.equal(out.code, 'INVALID'); assert.ok(out.fields.includes(fieldName), 'names the field: ' + fieldName); }
    }
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "DestructionJob"`))[0].n, before);
    await assert.rejects(() => db.query(`INSERT INTO "DestructionJob" (id,"organizationId",code,"clientName","serviceType") VALUES ($1,'org-a','BL-abcde-fghjk','c','s')`, [randomUUID()]), 'the database refuses a code that is not in the alphabet');
    await assert.rejects(() => db.query(`INSERT INTO "DestructionJob" (id,"organizationId",code,"clientName","serviceType",status) VALUES ($1,'org-a','BL-ABCDE-FGHJK','c','s','COMPLETED')`, [randomUUID()]), 'completed without a certificate');
    await assert.rejects(() => db.query(`INSERT INTO "DestructionJob" (id,"organizationId",code,"clientName","serviceType","videoUrl") VALUES ($1,'org-a','BL-ABCDE-FGHJK','c','s','http://x.example/v')`, [randomUUID()]), 'a link that is not https');
    await assert.rejects(() => db.query(`INSERT INTO "DestructionJob" (id,"organizationId",code,"clientName","serviceType",status) VALUES ($1,'org-a','BL-ABCDE-FGHJK','c','s','BOGUS')`, [randomUUID()]), 'unknown status');
  });

  await check('the owner lists, searches and reads jobs of its own organisation only', async () => {
    const list = await (await adm('/destruction', 'checker')).json();
    assert.ok(list.rows.length >= 3); assert.ok(list.counts.RECEIVED >= 3); assert.ok(list.rows.every((r) => r.code && r.clientName));
    assert.ok(!JSON.stringify(list).includes('organizationId'), 'internal columns are not sent');
    assert.equal((await (await adm('/destruction?q=' + encodeURIComponent('đa khoa'), 'checker')).json()).rows.length, 1, 'search by name (any letter case)');
    assert.equal((await (await adm('/destruction?q=' + encodeURIComponent(code1.slice(3, 8)), 'checker')).json()).rows.length, 1, 'search by part of the code');
    assert.equal((await (await adm('/destruction?q=' + encodeURIComponent('%'), 'checker')).json()).rows.length, 0, '% is a letter, not a wildcard');
    assert.equal((await (await adm('/destruction?status=COMPLETED', 'checker')).json()).rows.length, 0);
    const one = await (await adm('/destruction/' + first.id, 'checker')).json(); assert.equal(one.job.code, code1); assert.equal(one.job.clientName, first.clientName);
    assert.equal((await adm('/destruction/' + first.id, 'outsiderOwner')).status, 404);
    assert.equal((await (await adm('/destruction', 'outsiderOwner')).json()).rows.length, 0);
    assert.equal((await adm('/destruction?status=NOPE', 'checker')).status, 400); assert.equal((await adm('/destruction?page=-1', 'checker')).status, 400); assert.equal((await adm('/destruction/not-a-uuid', 'checker')).status, 400);
  });

  await check('an edit needs the version seen; completed needs the certificate; links must be https; a stale press or another organisation writes nothing', async () => {
    const id = first.id;
    const ok = await adm('/destruction/' + id, 'checker', 'PATCH', { version: 1, status: 'PROCESSING', videoUrl: 'https://drive.example.com/video/1' });
    assert.equal(ok.status, 200, 'first edit: ' + JSON.stringify(ok.status === 200 ? '' : await ok.clone().json())); assert.deepEqual(await ok.json(), { id, version: 2 });
    const stale = await adm('/destruction/' + id, 'checker', 'PATCH', { version: 1, status: 'DESTROYED' });
    assert.equal(stale.status, 409); const sb = await stale.json(); assert.equal(sb.code, 'STALE_VERSION'); assert.equal(sb.currentVersion, 2);
    assert.equal((await rowsOf(`SELECT status FROM "DestructionJob" WHERE id=$1`, [id]))[0].status, 'PROCESSING');
    const noCert = await adm('/destruction/' + id, 'checker', 'PATCH', { version: 2, status: 'COMPLETED' });
    assert.equal(noCert.status, 400); assert.ok((await noCert.json()).fields.includes('certificateUrl'));
    for (const bad of ['http://insecure.example/c', 'javascript:alert(1)', '//evil.example/c', 'https://with space.example/c', 'not a link', 'https://' + 'a'.repeat(600) + '.example']) {
      const r = await adm('/destruction/' + id, 'checker', 'PATCH', { version: 2, certificateUrl: bad }); assert.equal(r.status, 400, bad.slice(0, 30)); assert.ok((await r.json()).fields.includes('certificateUrl'));
    }
    assert.equal((await adm('/destruction/' + id, 'checker', 'PATCH', { version: 2 })).status, 400, 'nothing to change');
    assert.equal((await adm('/destruction/' + id, 'checker', 'PATCH', { status: 'DESTROYED' })).status, 400, 'version is required');
    assert.equal((await adm('/destruction/' + id, 'outsiderOwner', 'PATCH', { version: 2, status: 'DESTROYED' })).status, 404);
    assert.equal((await adm('/destruction/' + id, 'maker', 'PATCH', { version: 2, status: 'DESTROYED' })).status, 403);
    const done = await adm('/destruction/' + id, 'checker', 'PATCH', { version: 2, status: 'COMPLETED', certificateUrl: CERT });
    assert.equal(done.status, 200, 'complete: ' + (done.status === 200 ? '' : JSON.stringify(await done.clone().json())));
    const row = (await rowsOf(`SELECT status,"certificateUrl","videoUrl",version,"updatedBy" FROM "DestructionJob" WHERE id=$1`, [id]))[0];
    assert.deepEqual(row, { status: 'COMPLETED', certificateUrl: CERT, videoUrl: 'https://drive.example.com/video/1', version: 3, updatedBy: 'checker' });
    const clear = await adm('/destruction/' + id, 'checker', 'PATCH', { version: 3, certificateUrl: null });
    assert.equal(clear.status, 400, 'taking the certificate away from a completed job is refused');
    const back = await adm('/destruction/' + id, 'checker', 'PATCH', { version: 3, status: 'DESTROYED', certificateUrl: null, videoUrl: '' }); assert.equal(back.status, 200, 'back to destroyed, both links cleared: ' + (back.status === 200 ? '' : JSON.stringify(await back.clone().json())));
    assert.deepEqual((await rowsOf(`SELECT "certificateUrl","videoUrl" FROM "DestructionJob" WHERE id=$1`, [id]))[0], { certificateUrl: null, videoUrl: null });
    const burst = await Promise.all(Array.from({ length: 5 }, () => adm('/destruction/' + id, 'checker', 'PATCH', { version: 4, clientName: 'Cùng một lúc' })));
    assert.equal(burst.filter((r) => r.status === 200).length, 1, 'only one of five identical presses lands'); assert.ok(burst.every((r) => r.status === 200 || r.status === 409));
    const audits = await rowsOf(`SELECT metadata FROM "AuditLog" WHERE "resourceId"=$1 AND action='DESTRUCTION_JOB_UPDATE'`, [id]);
    assert.ok(audits.length >= 4); assert.ok(audits.every((a) => !String(a.metadata).includes('drive.example.com') && !String(a.metadata).includes('Cùng một lúc')), 'the audit row names fields, never the values');
    assert.ok(audits.some((a) => String(a.metadata).includes('"from":"PROCESSING"') && String(a.metadata).includes('"to":"COMPLETED"')));
    await adm('/destruction/' + id, 'checker', 'PATCH', { version: 5, status: 'COMPLETED', certificateUrl: CERT, videoUrl: 'https://drive.example.com/video/1' });
  });

  await check('public lookup: the right code gives the customer-safe fields only; case and spaces are forgiven; the job moves on as the owner moves it', async () => {
    const res = await look(code1, keyA);
    assert.equal(res.status, 200); const body = await res.json();
    assert.equal(body.found, true);
    assert.deepEqual(Object.keys(body.job).sort(), ['certificateUrl', 'code', 'createdAt', 'serviceType', 'status', 'updatedAt', 'videoUrl']);
    assert.equal(body.job.code, code1); assert.equal(body.job.status, 'COMPLETED'); assert.equal(body.job.certificateUrl, CERT); assert.equal(body.job.serviceType, 'Tiêu hủy giấy');
    assert.ok(!JSON.stringify(body).includes('Bệnh viện') && !JSON.stringify(body).includes('Cùng một lúc'), 'the client name never leaves tracking');
    assert.ok(!JSON.stringify(body).includes(first.id) && !JSON.stringify(body).includes('org-a') && !JSON.stringify(body).includes('version'), 'no internal id, organisation or version');
    assert.equal((await (await look(' ' + code1.toLowerCase() + ' ', keyA)).json()).found, true);
    const other = (await rowsOf(`SELECT code FROM "DestructionJob" WHERE id<>$1 AND "organizationId"='org-a' LIMIT 1`, [first.id]))[0].code;
    assert.equal((await (await look(other, keyA)).json()).job.status, 'RECEIVED');
  });

  await check('a wrong, malformed or another organisation\'s code all give the very same answer (200 found:false), never an error', async () => {
    const inOrgB = await (await adm('/destruction', 'outsiderOwner', 'POST', { clientName: 'Khách của tổ chức B', serviceType: 'Tiêu hủy giấy' })).json();
    const answers = [];
    for (const [c, key] of [['BL-ABCDE-FGHJK', keyA], ['bl-abcde-fghjk', keyA], ['garbage', keyA], ['BL-0OI1A-BCDEF', keyA], ['x'.repeat(200), keyA], [inOrgB.code, keyA], [code1, keyB]]) {
      const r = await look(c, key); assert.equal(r.status, 200, String(c).slice(0, 20)); answers.push(JSON.stringify(await r.json()));
    }
    assert.ok(answers.every((a) => a === '{"found":false}'), 'identical bodies: ' + [...new Set(answers)].join(' | '));
    assert.equal((await (await look(inOrgB.code, keyB)).json()).found, true, 'the other organisation finds its own');
  });

  await check('guessing cannot use up the failed-attempt allowance: 110 wrong codes are all 200, then the lookup\'s own limit stops (429) while the site\'s other calls still work', async () => {
    for (let i = 0; i < 110; i++) assert.equal((await look(service.newCode(), keyB)).status, 200);
    let limited = 0;
    for (let i = 0; i < 20; i++) if ((await look(service.newCode(), keyB)).status === 429) limited++;
    assert.ok(limited >= 1, 'the lookup allowance ran out');
    const ping = await fetch(base + '/public/site/ping', { headers: { 'X-Site-Key': keyB } });
    assert.equal(ping.status, 200, 'the site can still send requests for advice and read content');
    assert.equal((await fetch(base + '/public/site/content', { headers: { 'X-Site-Key': keyB } })).status, 200);
  });

  await check('rls is on, and the migration can run again without error or change', async () => {
    const rls = await rowsOf(`SELECT relrowsecurity FROM pg_class WHERE relname='DestructionJob'`); assert.equal(rls[0].relrowsecurity, true);
    const before = (await rowsOf(`SELECT count(*)::int AS n FROM "DestructionJob"`))[0].n;
    await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261125090000_website_destruction_jobs/migration.sql'), 'utf8'));
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "DestructionJob"`))[0].n, before);
  });

  await check('no server log line carries a code, a client name, a link or a key', async () => {
    const text = logged.join('\n');
    for (const secret of [code1, code1.toLowerCase(), 'Bệnh viện', 'Cùng một lúc', 'drive.example.com', keyA, keyB]) assert.ok(!text.includes(secret), 'log leaks: ' + String(secret).slice(0, 14));
    assert.ok(logged.some((l) => l.includes('/destruction')), 'access lines were written (route pattern only)');
  });

  console.log = realLog; console.error = realError;
  await new Promise((resolve) => server.close(resolve));
  await db.close();
  if (failed) { realLog(failed + ' check(s) failed'); process.exit(1); }
  realLog('all checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
