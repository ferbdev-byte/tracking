// Website admin, phase 1 (requests for advice) on a schema built from the real migration files (PGlite via accounting-fixture.cjs).
// Calls the two routers over HTTP the way the site (public, with a site key) and the owner (admin, logged in) will.
// ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite installation; no real database is touched.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const express = require('express');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const { db, load, actors } = fx;
  const root = path.resolve(__dirname, '..');
  await db.exec(`CREATE TABLE IF NOT EXISTS "AuditLog" (id TEXT PRIMARY KEY,"organizationId" TEXT,"actorUserId" TEXT,action TEXT,"resourceType" TEXT,"resourceId" TEXT,metadata TEXT)`);

  const publicRouter = load(path.join(root, 'src/routes/publicSite.ts')).default;
  const adminRouter = load(path.join(root, 'src/routes/website.ts')).default;
  const app = express();
  app.use('/api/v1/public/site', publicRouter); // before the global parser, exactly as in src/index.ts
  app.use(express.json({ limit: '10mb' }));
  app.use((req, _res, next) => { req.authUser = actors[req.headers['x-fixture-actor']] || actors.user; next(); });
  app.use('/api/v1/website', adminRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';

  // every console line the server writes while the tests run: none may carry a customer's data
  const logged = [];
  const realLog = console.log, realError = console.error;
  console.log = (...a) => { logged.push(a.join(' ')); };
  console.error = (...a) => { logged.push(a.join(' ')); };

  const pub = (p, key, body, extra = {}) => fetch(base + '/public/site' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Site-Key': key } : {}) }, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)), ...extra });
  const adm = (p, who, method = 'GET', body) => fetch(base + '/website' + p, { method, headers: { 'Content-Type': 'application/json', 'X-Fixture-Actor': who }, body: body === undefined ? undefined : JSON.stringify(body) });
  const lead = (over = {}) => ({ id: randomUUID(), name: 'Nguyễn Văn Mẫu', phone: '0901 234 567', email: 'Mau@Example.com', company: 'Công ty mẫu', service: 'Thu mua phế liệu', message: 'Cần báo giá thu mua giấy, sắt (mẫu).', consent: true, ...over });
  const rowsOf = async (sql, params = []) => (await db.query(sql, params)).rows;

  let failed = 0;
  const check = async (name, fn) => { try { await fn(); realLog('PASS: ' + name); } catch (error) { failed++; realLog('FAIL: ' + name + '\n  ' + String(error.message).split('\n').join('\n  ')); } };
  let keyA, siteA, keyB;

  await check('owner creates a site and gets the key once; only its hash is stored; same name twice is refused', async () => {
    const res = await adm('/sites', 'checker', 'POST', { name: 'baolongscrap.vn' });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.match(body.key, /^bls_[0-9a-f]{48}$/); assert.equal(body.keyPrefix, body.key.slice(0, 12));
    keyA = body.key; siteA = body.id;
    const stored = (await rowsOf(`SELECT * FROM "WebsiteSite" WHERE id=$1`, [siteA]))[0];
    assert.equal(stored.keyHash.length, 64); assert.notEqual(stored.keyHash, keyA);
    assert.ok(!JSON.stringify(stored).includes(keyA), 'the key itself is nowhere in the row');
    const list = await (await adm('/sites', 'checker')).json();
    assert.equal(list.data.length, 1); assert.ok(!JSON.stringify(list).includes(keyA), 'listing never returns a key');
    const again = await adm('/sites', 'checker', 'POST', { name: 'baolongscrap.vn' });
    assert.equal(again.status, 409); assert.equal((await again.json()).code, 'SITE_EXISTS');
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsiteSite"`))[0].n, 1, 'a second press made no second key');
  });

  await check('admin side: only SUPER_ADMIN (403 OWNER_ONLY), and another organisation sees none of it', async () => {
    for (const who of ['maker', 'it', 'admin', 'manager', 'user', 'outsider']) {
      for (const [method, p, body] of [['GET', '/leads'], ['GET', '/sites'], ['POST', '/sites', { name: 'x' }]]) {
        const res = await adm(p, who, method, body);
        assert.equal(res.status, 403, who + ' ' + method + ' ' + p); assert.equal((await res.json()).code, 'OWNER_ONLY');
      }
    }
    const other = await (await adm('/sites', 'outsiderOwner')).json();
    assert.equal(other.data.length, 0, 'org-b owner does not see org-a sites');
    assert.equal((await adm('/sites/' + siteA + '/rotate', 'outsiderOwner', 'POST')).status, 404, 'cannot rotate another organisation\'s site');
    const own = await adm('/sites', 'outsiderOwner', 'POST', { name: 'baolongscrap.vn' });
    assert.equal(own.status, 201, 'the same name is fine in another organisation');
    keyB = (await own.json()).key;
  });

  await check('public side: no key, malformed key and unknown key are all 401; a valid key can ping', async () => {
    assert.equal((await pub('/ping')).status, 401);
    assert.equal((await pub('/ping', 'nonsense')).status, 401);
    assert.equal((await pub('/ping', 'bls_' + 'a'.repeat(48))).status, 401);
    assert.equal((await pub('/leads', null, lead())).status, 401);
    const wrong = await pub('/ping', 'bls_' + 'b'.repeat(48));
    assert.equal((await wrong.json()).code, 'SITE_KEY_INVALID');
    const ok = await pub('/ping', keyA); assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { ok: true });
    assert.equal((await rowsOf(`SELECT "lastUsedAt" FROM "WebsiteSite" WHERE id=$1`, [siteA]))[0].lastUsedAt !== undefined, true);
  });

  const first = lead({ clientIp: '203.0.113.9' });
  await check('a valid request is stored once, normalised, with a history row; a resend and a concurrent burst change nothing', async () => {
    const res = await pub('/leads', keyA, first);
    assert.equal(res.status, 201); assert.deepEqual(await res.json(), { id: first.id });
    const row = (await rowsOf(`SELECT * FROM "WebsiteLead" WHERE id=$1`, [first.id]))[0];
    assert.equal(row.phone, '0901234567'); assert.equal(row.email, 'mau@example.com'); assert.equal(row.status, 'NEW'); assert.equal(row.organizationId, 'org-a'); assert.equal(row.siteId, siteA); assert.equal(row.version, 1);
    assert.ok(row.consentAt, 'the consent time is recorded');
    assert.ok(row.ipHash && row.ipHash.length === 64 && row.ipHash !== '203.0.113.9' && !JSON.stringify(row).includes('203.0.113.9'), 'the address is stored only as a keyed hash');
    const history = await rowsOf(`SELECT * FROM "WebsiteLeadHistory" WHERE "leadId"=$1`, [first.id]);
    assert.equal(history.length, 1); assert.equal(history[0].action, 'CREATED'); assert.equal(history[0].actorId, null);
    const again = await pub('/leads', keyA, first);
    assert.equal(again.status, 200); assert.deepEqual(await again.json(), { id: first.id, duplicate: true });
    const burst = lead(); const results = await Promise.all(Array.from({ length: 6 }, () => pub('/leads', keyA, burst)));
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 201]);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsiteLead" WHERE id=$1`, [burst.id]))[0].n, 1);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsiteLeadHistory" WHERE "leadId"=$1`, [burst.id]))[0].n, 1, 'one history row, not six');
    const clash = await pub('/leads', keyA, { ...first, message: 'khác hẳn' });
    assert.equal(clash.status, 409); assert.equal((await clash.json()).code, 'ID_REUSED');
    const crossOrg = await pub('/leads', keyB, first);
    assert.equal(crossOrg.status, 409, 'another site cannot take over an id');
    assert.equal((await rowsOf(`SELECT "organizationId" FROM "WebsiteLead" WHERE id=$1`, [first.id]))[0].organizationId, 'org-a');
  });

  await check('bad input is 400 with field names only, nothing stored: consent, extra field, phone, e-mail, name, size, not JSON, too large', async () => {
    const before = (await rowsOf(`SELECT count(*)::int AS n FROM "WebsiteLead"`))[0].n;
    const cases = [
      [{ ...lead(), consent: false }, 'consent'], [(({ consent, ...r }) => r)(lead()), 'consent'], [{ ...lead(), hack: 1 }, null],
      [lead({ phone: '12345' }), 'phone'], [lead({ phone: 'abc' }), 'phone'], [lead({ email: 'not-an-email' }), 'email'],
      [lead({ phone: '', email: '' }), 'email'], [(({ phone, email, ...r }) => r)(lead()), 'phone'],
      [lead({ name: '   ' }), 'name'], [lead({ message: 'x'.repeat(1001) }), 'message'], [lead({ id: 'not-a-uuid' }), 'id'], [{}, null],
    ];
    for (const [body, field] of cases) {
      const res = await pub('/leads', keyA, body);
      assert.equal(res.status, 400, JSON.stringify(body).slice(0, 80));
      const out = await res.json(); assert.equal(out.code, 'INVALID');
      if (field) assert.ok(out.fields.includes(field), 'names the field: ' + field);
      assert.ok(!JSON.stringify(out).includes('Nguyễn'), 'the answer does not echo what was sent');
    }
    assert.equal((await pub('/leads', keyA, '{not json')).status, 400);
    assert.equal((await pub('/leads', keyA, JSON.stringify(lead({ message: 'y'.repeat(9000) })))).status, 413);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsiteLead"`))[0].n, before, 'nothing was stored');
  });

  await check('a visitor with only an e-mail, or only a phone, is accepted (the site\'s forms allow either)', async () => {
    const mailOnly = lead({ phone: undefined, email: 'chi.email@example.com' }); delete mailOnly.phone;
    assert.equal((await pub('/leads', keyA, mailOnly)).status, 201);
    const phoneOnly = lead({ phone: '0987 654 321' }); delete phoneOnly.email;
    assert.equal((await pub('/leads', keyA, phoneOnly)).status, 201);
    const rows = await rowsOf(`SELECT id, phone, email FROM "WebsiteLead" WHERE id = ANY($1)`, [[mailOnly.id, phoneOnly.id]]);
    assert.equal(rows.find((r) => r.id === mailOnly.id).phone, null); assert.equal(rows.find((r) => r.id === mailOnly.id).email, 'chi.email@example.com');
    assert.equal(rows.find((r) => r.id === phoneOnly.id).email, null); assert.equal(rows.find((r) => r.id === phoneOnly.id).phone, '0987654321');
    assert.equal((await pub('/leads', keyA, mailOnly)).status, 200, 'a resend of an e-mail-only request is still a resend');
    const list = await (await adm('/leads', 'checker')).json();
    assert.ok(list.rows.some((r) => r.id === mailOnly.id && r.phone === null), 'the screen gets a null phone, not an empty string');
    // the database refuses a row with neither, even if the application were bypassed
    await assert.rejects(() => db.query(`INSERT INTO "WebsiteLead" (id,"organizationId","siteId",name,"requestHash","consentAt") VALUES ($1,'org-a',$2,'x',$3,NOW())`, [randomUUID(), siteA, 'f'.repeat(64)]));
  });

  await check('a script is told "accepted" but nothing is stored: honeypot filled, or sent faster than a person', async () => {
    const before = (await rowsOf(`SELECT count(*)::int AS n FROM "WebsiteLead"`))[0].n;
    for (const extra of [{ hp: 'http://spam.example' }, { elapsedMs: 200 }]) {
      const res = await pub('/leads', keyA, lead(extra)); assert.equal(res.status, 202); assert.deepEqual(await res.json(), { accepted: true });
    }
    assert.equal((await pub('/leads', keyA, lead({ elapsedMs: 4000 }))).status, 201, 'a person who took 4 seconds is fine');
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsiteLead"`))[0].n, before + 1);
  });

  await check('abuse brakes: the sixth request from one phone in a day and the eleventh from one address in an hour are 429', async () => {
    const phone = '0912000111';
    for (let i = 0; i < 5; i++) assert.equal((await pub('/leads', keyA, lead({ phone }))).status, 201);
    const sixth = await pub('/leads', keyA, lead({ phone })); assert.equal(sixth.status, 429); assert.equal((await sixth.json()).code, 'TOO_MANY');
    const resend = lead({ phone: '0912000222' }); assert.equal((await pub('/leads', keyA, resend)).status, 201);
    assert.equal((await pub('/leads', keyA, resend)).status, 200, 'a resend is not blocked by its own earlier row');
    const ip = '198.51.100.7';
    for (let i = 0; i < 10; i++) assert.equal((await pub('/leads', keyA, lead({ phone: '09130' + String(10000 + i), clientIp: ip }))).status, 201);
    assert.equal((await pub('/leads', keyA, lead({ phone: '0913099999', clientIp: ip }))).status, 429);
  });

  let leadId;
  await check('owner lists and reads requests of its own organisation only; another organisation gets 404 and an empty list', async () => {
    const list = await (await adm('/leads', 'checker')).json();
    assert.ok(list.rows.length >= 1 && list.rows.length <= 50); assert.ok(list.counts.NEW >= 1);
    assert.ok(!JSON.stringify(list).includes('requestHash') && !JSON.stringify(list).includes('ipHash'), 'internal columns are not sent');
    leadId = first.id;
    const one = await (await adm('/leads/' + leadId, 'checker')).json();
    assert.equal(one.lead.name, 'Nguyễn Văn Mẫu'); assert.equal(one.history[0].action, 'CREATED');
    assert.equal((await adm('/leads/' + leadId, 'outsiderOwner')).status, 404);
    assert.equal((await (await adm('/leads', 'outsiderOwner')).json()).rows.length, 0);
    assert.equal((await adm('/leads?status=NOPE', 'checker')).status, 400);
    assert.equal((await adm('/leads?page=-1', 'checker')).status, 400);
    assert.equal((await adm('/leads/not-a-uuid', 'checker')).status, 400);
    const onlyNew = await (await adm('/leads?status=WON', 'checker')).json(); assert.equal(onlyNew.rows.length, 0);
  });

  await check('owner updates status, assignee and note: needs the version seen, a stale one or a double press writes nothing', async () => {
    const ok = await adm('/leads/' + leadId, 'checker', 'PATCH', { version: 1, status: 'CONTACTED', assignedTo: 'maker', note: 'Đã gọi, hẹn thứ Hai.' });
    assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { id: leadId, version: 2 });
    const row = (await rowsOf(`SELECT status,"assignedTo",note,version FROM "WebsiteLead" WHERE id=$1`, [leadId]))[0];
    assert.deepEqual(row, { status: 'CONTACTED', assignedTo: 'maker', note: 'Đã gọi, hẹn thứ Hai.', version: 2 });
    const hist = await rowsOf(`SELECT action,"actorId" FROM "WebsiteLeadHistory" WHERE "leadId"=$1 ORDER BY action`, [leadId]);
    assert.deepEqual(hist.map((h) => h.action).sort(), ['ASSIGN', 'CREATED', 'NOTE', 'STATUS']);
    assert.equal(hist.filter((h) => h.action !== 'CREATED').every((h) => h.actorId === 'checker'), true);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "resourceId"=$1`, [leadId]))[0].n, 1);
    const stale = await adm('/leads/' + leadId, 'checker', 'PATCH', { version: 1, status: 'WON' });
    assert.equal(stale.status, 409); const staleBody = await stale.json(); assert.equal(staleBody.code, 'STALE_VERSION'); assert.equal(staleBody.currentVersion, 2);
    assert.equal((await rowsOf(`SELECT status FROM "WebsiteLead" WHERE id=$1`, [leadId]))[0].status, 'CONTACTED', 'the stale press changed nothing');
    assert.equal((await adm('/leads/' + leadId, 'checker', 'PATCH', { version: 2 })).status, 400, 'nothing to change');
    assert.equal((await adm('/leads/' + leadId, 'checker', 'PATCH', { status: 'WON' })).status, 400, 'version is required');
    assert.equal((await adm('/leads/' + leadId, 'checker', 'PATCH', { version: 2, status: 'BOGUS' })).status, 400);
    assert.equal((await adm('/leads/' + leadId, 'checker', 'PATCH', { version: 2, assignedTo: randomUUID() })).status, 400, 'unknown person');
    assert.equal((await adm('/leads/' + leadId, 'checker', 'PATCH', { version: 2, assignedTo: 'outsider' })).status, 400, 'a person of another organisation');
    assert.equal((await adm('/leads/' + leadId, 'outsiderOwner', 'PATCH', { version: 2, status: 'WON' })).status, 404, 'another organisation');
    assert.equal((await adm('/leads/' + leadId, 'maker', 'PATCH', { version: 2, status: 'WON' })).status, 403, 'an accountant');
    const again = await adm('/leads/' + leadId, 'checker', 'PATCH', { version: 2, assignedTo: null, status: 'QUOTED' });
    assert.equal(again.status, 200); assert.equal((await rowsOf(`SELECT "assignedTo" FROM "WebsiteLead" WHERE id=$1`, [leadId]))[0].assignedTo, null);
    const mine = await adm('/leads/' + leadId, 'checker', 'PATCH', { version: 3, assignedTo: 'me' });
    assert.equal(mine.status, 200); assert.equal((await rowsOf(`SELECT "assignedTo" FROM "WebsiteLead" WHERE id=$1`, [leadId]))[0].assignedTo, 'checker', '"me" is the caller');
    const counts = (await (await adm('/leads', 'checker')).json()).counts; assert.ok(counts.QUOTED >= 1);
  });

  await check('a site is switched off and its key rotated: the old key stops at once, the new one works', async () => {
    assert.equal((await adm('/sites/' + siteA + '/active', 'checker', 'POST', { active: 'yes' })).status, 400);
    assert.equal((await adm('/sites/' + siteA + '/active', 'checker', 'POST', { active: false })).status, 200);
    assert.equal((await pub('/ping', keyA)).status, 401, 'switched off');
    const rotated = await adm('/sites/' + siteA + '/rotate', 'checker', 'POST'); assert.equal(rotated.status, 200);
    const next = (await rotated.json()).key; assert.notEqual(next, keyA);
    assert.equal((await pub('/ping', keyA)).status, 401, 'the old key is dead');
    assert.equal((await pub('/ping', next)).status, 200, 'rotating also switches the site back on');
    keyA = next;
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "resourceType"='WEBSITE_SITE'`))[0].n >= 4, true, 'every key change leaves an audit row');
  });

  await check('rls is on for the three tables, and the migration can run again without error', async () => {
    const rls = await rowsOf(`SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('WebsiteSite','WebsiteLead','WebsiteLeadHistory') ORDER BY relname`);
    assert.equal(rls.length, 3); assert.ok(rls.every((r) => r.relrowsecurity === true));
    for (const m of ['20261123090000_website_leads', '20261123100000_website_lead_phone_optional']) await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations', m, 'migration.sql'), 'utf8'));
  });

  await check('no server log line carries a customer\'s name, phone, e-mail, address or message, and no key', async () => {
    const text = logged.join('\n');
    for (const secret of ['Nguyễn Văn Mẫu', '0901234567', '0901 234 567', 'mau@example.com', 'Mau@Example.com', '203.0.113.9', 'Cần báo giá', keyA, keyB]) assert.ok(!text.includes(secret), 'log leaks: ' + String(secret).slice(0, 12));
    assert.ok(logged.some((l) => l.includes('/api/v1/public/site') || l.includes('/leads')), 'access lines were written (route pattern only)');
  });

  console.log = realLog; console.error = realError;
  await new Promise((resolve) => server.close(resolve));
  await db.close();
  if (failed) { realLog(failed + ' check(s) failed'); process.exit(1); }
  realLog('all checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
