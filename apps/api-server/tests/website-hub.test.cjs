// Hub write gate for blog posts (routes/hubWebsite.ts) over HTTP, on a schema built from the real migration files (PGlite via
// accounting-fixture.cjs). Off without a key, 401 on a wrong key, create / edit own post / hide / show, never delete, never edit a
// post the owner wrote, never another organisation, an audit row marked via HUB for every write, and no key or article in a log line.
// ACCOUNTING_TEST_PGLITE points to an isolated @electric-sql/pglite installation; no real database is touched.
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const express = require('express');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const { db, load, actors, prisma } = fx;
  const root = path.resolve(__dirname, '..');
  await db.exec(`CREATE TABLE IF NOT EXISTS "AuditLog" (id TEXT PRIMARY KEY,"organizationId" TEXT,"actorUserId" TEXT,action TEXT,"resourceType" TEXT,"resourceId" TEXT,metadata TEXT,"timestamp" TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  delete process.env.HUB_WRITE_TOKEN;
  delete process.env.HUB_ORG_ID;

  const hubRouter = load(path.join(root, 'src/routes/hubWebsite.ts')).default;
  const posts = load(path.join(root, 'src/services/website/posts.ts'));
  const sites = load(path.join(root, 'src/services/website/sites.ts'));
  const app = express();
  app.use('/api/v1/hub/website', hubRouter); // before the global parser, exactly as in src/index.ts
  app.use(express.json({ limit: '10mb' }));
  app.use((_req, res) => res.status(418).json({ fellThrough: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/hub/website';

  const logged = [];
  const realLog = console.log, realError = console.error;
  console.log = (...a) => { logged.push(a.join(' ')); };
  console.error = (...a) => { logged.push(a.join(' ')); };

  const KEY = 'hub-write-' + randomUUID() + randomUUID();
  const ARTICLE = 'Bai-viet-bi-mat-' + randomUUID();
  const hub = async (p, { key = KEY, method = 'GET', body } = {}) => {
    const r = await fetch(base + p, { method, headers: { ...(key ? { authorization: 'Bearer ' + key } : {}), 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    let json = null;
    try { json = await r.json(); } catch { /* empty */ }
    return { status: r.status, json, cache: r.headers.get('cache-control') || '' };
  };
  const rowsOf = async (sql, params = []) => (await db.query(sql, params)).rows;
  const post = (over = {}) => ({ id: randomUUID(), slug: 'thu-mua-phe-lieu-rach-gia-' + randomUUID().slice(0, 8), title: 'Thu mua phế liệu Rạch Giá (mẫu)', description: 'Mô tả ngắn.', content: '## Mở đầu\n\n' + ARTICLE, image: '/blogs/mau.jpg', author: 'Công ty (mẫu)', tags: ['phế liệu'], status: 'PUBLISHED', ...over });

  let failed = 0;
  const check = async (name, fn) => { try { await fn(); realLog('PASS: ' + name); } catch (error) { failed++; realLog('FAIL: ' + name + '\n  ' + String(error.stack || error.message).split('\n').join('\n  ')); } };

  await check('off: no HUB_WRITE_TOKEN, or one shorter than 32 characters, answers 404 to every call', async () => {
    assert.equal((await hub('/posts')).status, 404);
    assert.equal((await hub('/posts', { method: 'POST', body: post() })).status, 404);
    process.env.HUB_WRITE_TOKEN = 'x'.repeat(31);
    assert.equal((await hub('/posts', { key: 'x'.repeat(31) })).status, 404);
    assert.equal((await rowsOf('SELECT COUNT(*)::int AS n FROM "WebsitePost"'))[0].n, 0);
  });

  process.env.HUB_WRITE_TOKEN = KEY;
  await check('a wrong or missing key is 401, no-store, and nothing falls through to the API behind', async () => {
    const r = await hub('/posts', { key: KEY + 'x' });
    assert.equal(r.status, 401);
    assert.equal(r.json.code, 'HUB_KEY_INVALID');
    assert.match(r.cache, /no-store/);
    assert.equal((await hub('/posts', { key: null })).status, 401);
    assert.equal((await hub('/khac', { key: KEY + 'x' })).status, 401);
  });

  await check('no active site connection: 404 (the hub does not know whose blog it is)', async () => {
    assert.equal((await hub('/posts')).status, 404);
  });

  await prisma.$transaction((tx) => sites.create(tx, actors.checker, { name: 'baolongscrap.vn' }));
  await prisma.$transaction((tx) => sites.create(tx, actors.outsiderOwner, { name: 'khac.vn' }));
  await check('two organisations with a site and no HUB_ORG_ID: 404, never a guess', async () => {
    assert.equal((await hub('/posts')).status, 404);
  });
  process.env.HUB_ORG_ID = 'org-a';

  const mine = post();
  await check('create: 201, published at once, written in the name of the person who connected the site, audit marked via HUB', async () => {
    const r = await hub('/posts', { method: 'POST', body: mine });
    assert.equal(r.status, 201);
    assert.deepEqual(r.json, { id: mine.id, created: true });
    const [row] = await rowsOf('SELECT * FROM "WebsitePost" WHERE id=$1', [mine.id]);
    assert.equal(row.organizationId, 'org-a');
    assert.equal(row.status, 'PUBLISHED');
    assert.ok(row.publishedAt);
    assert.equal(row.createdBy, 'checker');
    const audit = await rowsOf(`SELECT * FROM "AuditLog" WHERE "resourceId"=$1`, [mine.id]);
    assert.equal(audit.length, 1);
    assert.equal(audit[0].action, 'WEBSITE_POST_CREATE');
    assert.equal(audit[0].actorUserId, 'checker');
    assert.deepEqual(JSON.parse(audit[0].metadata), { status: 'PUBLISHED', via: 'HUB' });
    assert.ok(audit[0].timestamp);
    assert.equal((await posts.published(prisma, 'org-a')).filter((p) => p.id === mine.id).length, 1, 'the public site reads it');
  });

  await check('the same id again (a resend after a lost answer) makes no second post', async () => {
    const r = await hub('/posts', { method: 'POST', body: mine });
    assert.equal(r.status, 200);
    assert.equal(r.json.created, false);
    assert.equal((await rowsOf('SELECT COUNT(*)::int AS n FROM "WebsitePost"'))[0].n, 1);
  });

  await check('a hidden test post: DRAFT is accepted and never reaches the public site; ARCHIVED cannot be created', async () => {
    const draft = post({ status: 'DRAFT' });
    assert.equal((await hub('/posts', { method: 'POST', body: draft })).status, 201);
    assert.equal((await posts.published(prisma, 'org-a')).some((p) => p.id === draft.id), false);
    assert.equal((await hub('/posts', { method: 'POST', body: post({ status: 'ARCHIVED' }) })).status, 400);
  });

  await check('the same checks as the admin screen: a bad address or an empty article is 400, a taken address 409', async () => {
    assert.equal((await hub('/posts', { method: 'POST', body: post({ slug: 'Không Hợp Lệ' }) })).status, 400);
    assert.equal((await hub('/posts', { method: 'POST', body: post({ content: '' }) })).status, 400);
    const r = await hub('/posts', { method: 'POST', body: post({ slug: mine.slug }) });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, 'SLUG_TAKEN');
  });

  const owners = post({ slug: 'bai-cua-chu' });
  await prisma.$transaction((tx) => posts.create(tx, actors.checker, owners));
  const ownersDraft = post({ slug: 'nhap-cua-chu', status: 'DRAFT' });
  await prisma.$transaction((tx) => posts.create(tx, actors.checker, ownersDraft));
  const other = post({ slug: 'bai-to-chuc-khac' });
  await prisma.$transaction((tx) => posts.create(tx, actors.outsiderOwner, other));

  await check('list: every post of the organisation, without content, hub marks only the posts the hub created', async () => {
    const r = await hub('/posts');
    assert.equal(r.status, 200);
    const by = Object.fromEntries(r.json.posts.map((p) => [p.id, p]));
    assert.equal(by[mine.id].hub, true);
    assert.equal(by[owners.id].hub, false);
    assert.equal(by[other.id], undefined, 'never another organisation');
    assert.equal(JSON.stringify(r.json).includes(ARTICLE), false, 'no article text in the list');
    assert.deepEqual(Object.keys(by[mine.id]).sort(), ['hub', 'id', 'publishedAt', 'slug', 'status', 'title', 'version']);
  });

  await check('edit: the hub edits its own post with the version it saw; a stale version is 409', async () => {
    const r = await hub('/posts/' + mine.id, { method: 'PATCH', body: { version: 1, title: 'Thu mua phế liệu Rạch Giá, bản sửa (mẫu)' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.version, 2);
    assert.equal((await hub('/posts/' + mine.id, { method: 'PATCH', body: { version: 1, title: 'Lần nữa (mẫu)' } })).status, 409);
    const audit = await rowsOf(`SELECT metadata FROM "AuditLog" WHERE "resourceId"=$1 AND action='WEBSITE_POST_UPDATE'`, [mine.id]);
    assert.deepEqual(JSON.parse(audit[0].metadata), { fields: ['title'], via: 'HUB' });
  });

  await check('edit refuses: a post the owner wrote (403), the status or an unknown field (400), another organisation (403)', async () => {
    const a = await hub('/posts/' + owners.id, { method: 'PATCH', body: { version: 1, title: 'Đổi bài của chủ' } });
    assert.equal(a.status, 403);
    assert.equal(a.json.code, 'NOT_HUB_POST');
    assert.equal((await hub('/posts/' + mine.id, { method: 'PATCH', body: { version: 2, status: 'ARCHIVED' } })).status, 400);
    assert.equal((await hub('/posts/' + mine.id, { method: 'PATCH', body: { version: 2, createdBy: 'x' } })).status, 400);
    assert.equal((await hub('/posts/' + other.id, { method: 'PATCH', body: { version: 1, title: 'x (mẫu)' } })).status, 403);
    assert.equal((await rowsOf('SELECT title FROM "WebsitePost" WHERE id=$1', [owners.id]))[0].title, owners.title);
  });

  await check('hide and show: any post of the organisation that was ever published; audit marked via HUB', async () => {
    const h = await hub('/posts/' + owners.id + '/status', { method: 'POST', body: { version: 1, status: 'ARCHIVED' } });
    assert.equal(h.status, 200);
    assert.equal((await posts.published(prisma, 'org-a')).some((p) => p.id === owners.id), false, 'gone from the public site');
    const s = await hub('/posts/' + owners.id + '/status', { method: 'POST', body: { version: 2, status: 'PUBLISHED' } });
    assert.equal(s.status, 200);
    assert.equal((await posts.published(prisma, 'org-a')).some((p) => p.id === owners.id), true, 'back on the site');
    const audit = await rowsOf(`SELECT metadata FROM "AuditLog" WHERE "resourceId"=$1 AND action='WEBSITE_POST_UPDATE' ORDER BY "timestamp"`, [owners.id]);
    assert.deepEqual(audit.map((a) => JSON.parse(a.metadata)), [{ fields: ['status'], from: 'PUBLISHED', to: 'ARCHIVED', via: 'HUB' }, { fields: ['status'], from: 'ARCHIVED', to: 'PUBLISHED', via: 'HUB' }]);
  });

  await check('status refuses: the owner\'s never-published draft (403), DRAFT or anything else (400), another organisation (404)', async () => {
    assert.equal((await hub('/posts/' + ownersDraft.id + '/status', { method: 'POST', body: { version: 1, status: 'PUBLISHED' } })).status, 403);
    assert.equal((await hub('/posts/' + mine.id + '/status', { method: 'POST', body: { version: 2, status: 'DRAFT' } })).status, 400);
    assert.equal((await hub('/posts/' + other.id + '/status', { method: 'POST', body: { version: 1, status: 'ARCHIVED' } })).status, 404);
    assert.equal((await rowsOf('SELECT status FROM "WebsitePost" WHERE id=$1', [other.id]))[0].status, 'PUBLISHED');
  });

  await check('leads: the requests of the organisation, newest first, never spam or another organisation, filtered by ?since=', async () => {
    const leads = load(path.join(root, 'src/services/website/leads.ts'));
    const siteOf = async (org) => (await rowsOf('SELECT "id","organizationId" FROM "WebsiteSite" WHERE "organizationId"=$1', [org]))[0];
    const send = async (org, name) => {
      const id = randomUUID();
      const site = await siteOf(org);
      await prisma.$transaction((tx) => leads.submit(tx, site, { id, name, phone: '0900000001', service: 'Chất thải y tế', message: 'Địa chỉ: x. Khối lượng: 5 kg/tháng.', consent: true, source: 'FORM' }));
      return id;
    };
    const a = await send('org-a', 'Phòng khám A');
    const spam = await send('org-a', 'Rác');
    await db.query(`UPDATE "WebsiteLead" SET status='SPAM' WHERE id=$1`, [spam]);
    await send('org-b', 'Cơ sở khác');
    const r = await hub('/leads');
    assert.equal(r.status, 200);
    assert.ok(r.cache.includes('no-store'));
    assert.deepEqual(r.json.leads.map((l) => l.name), ['Phòng khám A']);
    assert.deepEqual(Object.keys(r.json.leads[0]).sort(), ['company', 'createdAt', 'email', 'id', 'message', 'name', 'phone', 'service', 'source', 'status']);
    assert.equal(r.json.leads[0].id, a);
    assert.equal((await hub('/leads?since=' + encodeURIComponent(new Date(Date.now() + 60000).toISOString()))).json.leads.length, 0);
    assert.equal((await hub('/leads?since=khong-phai-ngay')).json.leads.length, 1);
    assert.equal((await hub('/leads', { key: KEY + 'x' })).status, 401);
    assert.equal((await hub('/leads', { method: 'POST', body: {} })).status, 404, 'read only');
  });

  await check('nothing is ever deleted: DELETE and unknown routes are 404, every post is still there', async () => {
    assert.equal((await hub('/posts/' + mine.id, { method: 'DELETE' })).status, 404);
    assert.equal((await hub('/posts/' + mine.id + '/xoa', { method: 'POST', body: {} })).status, 404);
    assert.equal((await rowsOf('SELECT COUNT(*)::int AS n FROM "WebsitePost" WHERE id=ANY($1)', [[mine.id, owners.id, ownersDraft.id, other.id]]))[0].n, 4);
  });

  await check('wrong keys are slowed down: after 100 failures in 15 minutes the gate answers 429, even to the right key', async () => {
    let last = 0;
    for (let i = 0; i < 101; i++) last = (await hub('/posts', { key: 'sai-' + i })).status;
    assert.equal(last, 429);
    assert.equal((await hub('/posts')).status, 429);
  });

  await check('no server log line carries the key or an article', async () => {
    const all = logged.join('\n');
    assert.ok(logged.length > 0);
    assert.equal(all.includes(KEY), false);
    assert.equal(all.includes(ARTICLE), false);
  });

  console.log = realLog;
  console.error = realError;
  server.close();
  if (failed) { console.error(failed + ' check(s) failed'); process.exit(1); }
  console.log('all checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
