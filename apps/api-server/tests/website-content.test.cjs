// Website admin, phase 2 (blog posts and the market-price list) on a schema built from the real migration files (PGlite via
// accounting-fixture.cjs). Calls the two routers over HTTP the way the site (public, with a site key) and the owner (admin,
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

  const logged = [];
  const realLog = console.log, realError = console.error;
  console.log = (...a) => { logged.push(a.join(' ')); };
  console.error = (...a) => { logged.push(a.join(' ')); };

  const adm = (p, who, method = 'GET', body) => fetch(base + '/website' + p, { method, headers: { 'Content-Type': 'application/json', 'X-Fixture-Actor': who }, body: body === undefined ? undefined : JSON.stringify(body) });
  const content = (key, headers = {}) => fetch(base + '/public/site/content', { headers: { ...(key ? { 'X-Site-Key': key } : {}), ...headers } });
  const rowsOf = async (sql, params = []) => (await db.query(sql, params)).rows;
  const post = (over = {}) => ({ id: randomUUID(), slug: 'huong-dan-tieu-huy-tai-lieu', title: 'Hướng dẫn tiêu hủy tài liệu (mẫu)', description: 'Mô tả ngắn.', content: '## Mở đầu\n\nNội dung bài viết mẫu có **chữ đậm**.', image: '/blogs/mau.jpg', author: 'Bảo Long Scrap', tags: ['tiêu hủy', 'tài liệu'], ...over });

  let failed = 0;
  const check = async (name, fn) => { try { await fn(); realLog('PASS: ' + name); } catch (error) { failed++; realLog('FAIL: ' + name + '\n  ' + String(error.message).split('\n').join('\n  ')); } };

  // a site for each organisation, made the way the owner makes it
  const siteA = await (await adm('/sites', 'checker', 'POST', { name: 'baolongscrap.vn' })).json();
  const siteB = await (await adm('/sites', 'outsiderOwner', 'POST', { name: 'baolongscrap.vn' })).json();
  const keyA = siteA.key, keyB = siteB.key;

  await check('posts and prices are for the SUPER_ADMIN only (403 OWNER_ONLY); the public side needs a key (401)', async () => {
    for (const who of ['maker', 'it', 'admin', 'manager', 'user', 'outsider']) {
      for (const [method, p, body] of [['GET', '/posts'], ['GET', '/posts/' + randomUUID()], ['POST', '/posts', post()], ['PATCH', '/posts/' + randomUUID(), { version: 1, title: 'x' }], ['GET', '/prices'], ['POST', '/prices', { category: 'a', material: 'b', priceMin: 1, priceMax: 2 }], ['PATCH', '/prices/' + randomUUID(), { version: 1, trend: 'up' }]]) {
        const res = await adm(p, who, method, body);
        assert.equal(res.status, 403, who + ' ' + method + ' ' + p); assert.equal((await res.json()).code, 'OWNER_ONLY');
      }
    }
    assert.equal((await content(null)).status, 401);
    assert.equal((await content('bls_' + 'a'.repeat(48))).status, 401);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost"`))[0].n, 0, 'the refused calls wrote nothing');
  });

  const first = post();
  await check('a post is created once: a double press and a concurrent burst make one row; the address is unique per organisation', async () => {
    const res = await adm('/posts', 'checker', 'POST', first);
    assert.equal(res.status, 201); assert.deepEqual(await res.json(), { id: first.id });
    const row = (await rowsOf(`SELECT * FROM "WebsitePost" WHERE id=$1`, [first.id]))[0];
    assert.equal(row.status, 'DRAFT'); assert.equal(row.publishedAt, null); assert.equal(row.version, 1); assert.equal(row.organizationId, 'org-a');
    assert.equal(row.createdBy, 'checker'); assert.deepEqual(row.tags, ['tiêu hủy', 'tài liệu']); assert.equal(row.title, first.title);
    const again = await adm('/posts', 'checker', 'POST', first);
    assert.equal(again.status, 200); assert.deepEqual(await again.json(), { id: first.id, duplicate: true });
    const burst = post({ slug: 'bai-gui-dong-thoi' });
    const results = await Promise.all(Array.from({ length: 6 }, () => adm('/posts', 'checker', 'POST', burst)));
    const statuses = results.map((r) => r.status).sort();
    assert.ok(statuses.filter((s) => s === 201).length === 1 && statuses.every((s) => s === 201 || s === 200 || s === 409), 'one creation, the rest answer as a resend (or a clash the screen can retry): ' + statuses);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost" WHERE id=$1`, [burst.id]))[0].n, 1);
    const taken = await adm('/posts', 'checker', 'POST', post({ slug: first.slug }));
    assert.equal(taken.status, 409); assert.equal((await taken.json()).code, 'SLUG_TAKEN');
    const fromOther = await adm('/posts', 'outsiderOwner', 'POST', { ...post(), id: first.id });
    assert.equal(fromOther.status, 409, 'another organisation cannot take over an id'); assert.equal((await fromOther.json()).code, 'ID_REUSED');
    const sameSlugOther = await adm('/posts', 'outsiderOwner', 'POST', post({ slug: first.slug }));
    assert.equal(sameSlugOther.status, 201, 'the same address is fine in another organisation');
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "resourceId"=$1 AND action='WEBSITE_POST_CREATE'`, [first.id]))[0].n, 1, 'the resend left no second audit row');
  });

  await check('bad input is 400 naming the field only, nothing stored: address, title, content, image, tags, author, status', async () => {
    const before = (await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost"`))[0].n;
    const cases = [
      [post({ slug: 'Co-Chu-Hoa' }), 'slug'], [post({ slug: 'co khoang trang' }), 'slug'], [post({ slug: '-bat-dau-bang-gach' }), 'slug'], [post({ slug: 'a'.repeat(121) }), 'slug'], [(({ slug, ...r }) => r)(post()), 'slug'],
      [post({ slug: 'a1', title: '   ' }), 'title'], [post({ slug: 'a2', title: 'x'.repeat(201) }), 'title'],
      [post({ slug: 'a3', content: '' }), 'content'], [post({ slug: 'a4', content: 'x'.repeat(100001) }), 'content'],
      [post({ slug: 'a5', image: 'javascript:alert(1)' }), 'image'], [post({ slug: 'a6', image: '//evil.example/x.png' }), 'image'], [post({ slug: 'a7', image: 'http://insecure.example/x.png' }), 'image'], [post({ slug: 'a8', image: 'data:text/html;base64,AAAA' }), 'image'],
      [post({ slug: 'a9', tags: Array.from({ length: 13 }, (_, i) => 't' + i) }), 'tags'], [post({ slug: 'b1', tags: 'khong-phai-mang' }), 'tags'], [post({ slug: 'b2', tags: ['x'.repeat(41)] }), 'tags'],
      [post({ slug: 'b3', author: '' }), 'author'], [post({ slug: 'b4', description: 'd'.repeat(601) }), 'description'],
      [post({ slug: 'b5', status: 'ARCHIVED' }), 'status'], [post({ slug: 'b6', status: 'LIVE' }), 'status'],
      [post({ slug: 'b7', id: 'not-a-uuid' }), null],
    ];
    for (const [body, fieldName] of cases) {
      const res = await adm('/posts', 'checker', 'POST', body);
      assert.equal(res.status, 400, JSON.stringify(body).slice(0, 90));
      const out = await res.json();
      if (fieldName) { assert.equal(out.code, 'INVALID'); assert.ok(out.fields.includes(fieldName), 'names the field: ' + fieldName); }
      assert.ok(!JSON.stringify(out).includes('Nội dung bài viết mẫu'), 'the answer does not echo the content');
    }
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost"`))[0].n, before, 'nothing was stored');
    // the database refuses the same things even if the application were bypassed
    await assert.rejects(() => db.query(`INSERT INTO "WebsitePost" (id,"organizationId",slug,title,content,author,status) VALUES ($1,'org-a','x-1','t','c','a','PUBLISHED')`, [randomUUID()]), 'published without a date');
    await assert.rejects(() => db.query(`INSERT INTO "WebsitePost" (id,"organizationId",slug,title,content,author) VALUES ($1,'org-a','Bad Slug','t','c','a')`, [randomUUID()]), 'bad slug');
    await assert.rejects(() => db.query(`INSERT INTO "WebsitePost" (id,"organizationId",slug,title,content,author,status) VALUES ($1,'org-a','x-2','t','c','a','LIVE')`, [randomUUID()]), 'unknown status');
  });

  await check('the owner lists and reads posts of its own organisation only; the list has no body, the detail has it', async () => {
    const list = await (await adm('/posts', 'checker')).json();
    assert.ok(list.rows.length >= 2 && list.rows.length <= 50); assert.ok(list.counts.DRAFT >= 2);
    assert.ok(list.rows.every((r) => r.content === undefined), 'the list does not carry the article body');
    assert.ok(!list.rows.some((r) => r.slug === first.slug && r.id !== first.id), 'another organisation\'s post with the same address is not here');
    const one = await (await adm('/posts/' + first.id, 'checker')).json();
    assert.equal(one.post.content, first.content); assert.equal(one.post.version, 1);
    assert.equal((await adm('/posts/' + first.id, 'outsiderOwner')).status, 404);
    assert.equal((await adm('/posts?status=NOPE', 'checker')).status, 400);
    assert.equal((await adm('/posts?page=-1', 'checker')).status, 400);
    assert.equal((await adm('/posts/not-a-uuid', 'checker')).status, 400);
    assert.equal((await (await adm('/posts?status=PUBLISHED', 'checker')).json()).rows.length, 0);
    const other = await (await adm('/posts', 'outsiderOwner')).json();
    assert.ok(other.rows.length >= 1 && other.rows.every((r) => r.id !== first.id));
  });

  await check('publishing sets the date once; archiving hides; publishing again keeps the date; the address is locked once it was live', async () => {
    const pub = await adm('/posts/' + first.id, 'checker', 'PATCH', { version: 1, status: 'PUBLISHED' });
    assert.equal(pub.status, 200); assert.deepEqual(await pub.json(), { id: first.id, version: 2 });
    const row = (await rowsOf(`SELECT status,"publishedAt","updatedBy",version FROM "WebsitePost" WHERE id=$1`, [first.id]))[0];
    assert.equal(row.status, 'PUBLISHED'); assert.ok(row.publishedAt); assert.equal(row.updatedBy, 'checker'); assert.equal(row.version, 2);
    const firstDate = row.publishedAt.toISOString();
    assert.equal((await adm('/posts/' + first.id, 'checker', 'PATCH', { version: 2, status: 'ARCHIVED' })).status, 200);
    assert.equal((await adm('/posts/' + first.id, 'checker', 'PATCH', { version: 3, status: 'PUBLISHED' })).status, 200);
    assert.equal((await rowsOf(`SELECT "publishedAt" FROM "WebsitePost" WHERE id=$1`, [first.id]))[0].publishedAt.toISOString(), firstDate, 'the original publish date survives');
    const locked = await adm('/posts/' + first.id, 'checker', 'PATCH', { version: 4, slug: 'dia-chi-moi' });
    assert.equal(locked.status, 409); assert.equal((await locked.json()).code, 'SLUG_LOCKED');
    // a draft that never went live may change its address, but not to one that is taken
    const draft = post({ slug: 'ban-nhap-doi-dia-chi' }); assert.equal((await adm('/posts', 'checker', 'POST', draft)).status, 201);
    assert.equal((await adm('/posts/' + draft.id, 'checker', 'PATCH', { version: 1, slug: first.slug })).status, 409);
    assert.equal((await adm('/posts/' + draft.id, 'checker', 'PATCH', { version: 1, slug: 'dia-chi-moi-cho-ban-nhap' })).status, 200);
    const audits = await rowsOf(`SELECT metadata FROM "AuditLog" WHERE "resourceId"=$1 AND action='WEBSITE_POST_UPDATE'`, [first.id]);
    assert.equal(audits.length, 3, 'publish, archive, publish again; the refused address change wrote nothing'); assert.ok(audits.every((a) => !String(a.metadata).includes('Nội dung bài viết mẫu')), 'the audit row names fields, never the text');
  });

  await check('an edit needs the version seen: a stale one, a double press, no change, a bad field or another organisation write nothing', async () => {
    const id = first.id;
    const v = (await rowsOf(`SELECT version FROM "WebsitePost" WHERE id=$1`, [id]))[0].version;
    const ok = await adm('/posts/' + id, 'checker', 'PATCH', { version: v, title: 'Tiêu đề mới', tags: ['một', 'MỘT', 'hai'], image: '', description: 'Đổi mô tả' });
    assert.equal(ok.status, 200);
    const row = (await rowsOf(`SELECT title,tags,image,description,version FROM "WebsitePost" WHERE id=$1`, [id]))[0];
    assert.deepEqual({ title: row.title, tags: row.tags, image: row.image, description: row.description, version: row.version }, { title: 'Tiêu đề mới', tags: ['một', 'hai'], image: null, description: 'Đổi mô tả', version: v + 1 });
    const stale = await adm('/posts/' + id, 'checker', 'PATCH', { version: v, title: 'Bản cũ ghi đè' });
    assert.equal(stale.status, 409); const sb = await stale.json(); assert.equal(sb.code, 'STALE_VERSION'); assert.equal(sb.currentVersion, v + 1);
    assert.equal((await rowsOf(`SELECT title FROM "WebsitePost" WHERE id=$1`, [id]))[0].title, 'Tiêu đề mới', 'the stale press changed nothing');
    assert.equal((await adm('/posts/' + id, 'checker', 'PATCH', { version: v + 1, title: 'Tiêu đề mới' })).status, 400, 'nothing to change');
    assert.equal((await adm('/posts/' + id, 'checker', 'PATCH', { title: 'x' })).status, 400, 'version is required');
    assert.equal((await adm('/posts/' + id, 'checker', 'PATCH', { version: v + 1, title: '' })).status, 400);
    assert.equal((await adm('/posts/' + id, 'checker', 'PATCH', { version: v + 1, image: 'javascript:alert(1)' })).status, 400);
    assert.equal((await adm('/posts/' + id, 'outsiderOwner', 'PATCH', { version: v + 1, title: 'x' })).status, 404, 'another organisation');
    const burst = await Promise.all(Array.from({ length: 5 }, () => adm('/posts/' + id, 'checker', 'PATCH', { version: v + 1, title: 'Cùng một lúc' })));
    assert.equal(burst.filter((r) => r.status === 200).length, 1, 'only one of five identical presses lands'); assert.ok(burst.every((r) => r.status === 200 || r.status === 409));
    assert.equal((await rowsOf(`SELECT version FROM "WebsitePost" WHERE id=$1`, [id]))[0].version, v + 2);
  });

  await check('public content: only PUBLISHED posts of the key\'s own organisation, no internal columns, ETag and 304', async () => {
    const other = (await rowsOf(`SELECT id FROM "WebsitePost" WHERE "organizationId"='org-b'`))[0].id;
    assert.equal((await adm('/posts/' + other, 'outsiderOwner', 'PATCH', { version: 1, status: 'PUBLISHED' })).status, 200);
    const res = await content(keyA);
    assert.equal(res.status, 200); const etag = res.headers.get('etag'); assert.match(etag, /^"[0-9a-f]{32}"$/);
    assert.match(res.headers.get('cache-control'), /must-revalidate/);
    const body = await res.json();
    assert.equal(body.posts.length, 1, 'org-a has one published post (a draft and an archived one are not shown)');
    const p = body.posts[0];
    assert.equal(p.id, first.id); assert.equal(p.slug, first.slug); assert.ok(p.content && p.title && p.publishedAt && p.createdAt && p.updatedAt);
    for (const hidden of ['status', 'version', 'createdBy', 'updatedBy', 'organizationId']) assert.equal(p[hidden], undefined, hidden + ' is not public');
    assert.ok(!JSON.stringify(body).includes(other), 'another organisation\'s post is not in the answer');
    const bodyB = await (await content(keyB)).json();
    assert.deepEqual(bodyB.posts.map((x) => x.id), [other], 'the other key sees only its own');
    const notModified = await content(keyA, { 'If-None-Match': etag });
    assert.equal(notModified.status, 304); assert.equal((await notModified.text()), '');
    assert.equal((await content(keyA, { 'If-None-Match': '"something-else"' })).status, 200);
    // archiving removes it from the site at once; the ETag changes
    const v = (await rowsOf(`SELECT version FROM "WebsitePost" WHERE id=$1`, [first.id]))[0].version;
    assert.equal((await adm('/posts/' + first.id, 'checker', 'PATCH', { version: v, status: 'ARCHIVED' })).status, 200);
    const after = await content(keyA, { 'If-None-Match': etag });
    assert.equal(after.status, 200); assert.deepEqual((await after.json()).posts, []); assert.notEqual(after.headers.get('etag'), etag);
    assert.equal((await adm('/posts/' + first.id, 'checker', 'PATCH', { version: v + 1, status: 'PUBLISHED' })).status, 200);
  });

  let priceId;
  await check('a price line: created once, numbers checked, the same category and material twice refused', async () => {
    const mine = { id: randomUUID(), category: 'Kim loại', material: 'Sắt vụn', priceMin: 6000, priceMax: '7500', unit: 'vnđ/kg', trend: 'up' };
    const res = await adm('/prices', 'checker', 'POST', mine); assert.equal(res.status, 201); priceId = mine.id;
    const row = (await rowsOf(`SELECT * FROM "WebsitePrice" WHERE id=$1`, [priceId]))[0];
    assert.deepEqual({ min: row.priceMin, max: row.priceMax, trend: row.trend, active: row.isActive, version: row.version, org: row.organizationId }, { min: 6000, max: 7500, trend: 'up', active: true, version: 1, org: 'org-a' });
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePriceHistory" WHERE "priceId"=$1 AND action='CREATED'`, [priceId]))[0].n, 1);
    const again = await adm('/prices', 'checker', 'POST', mine); assert.equal(again.status, 200); assert.deepEqual(await again.json(), { id: priceId, duplicate: true });
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePrice" WHERE "organizationId"='org-a'`))[0].n, 1);
    const twice = await adm('/prices', 'checker', 'POST', { ...mine, id: randomUUID() }); assert.equal(twice.status, 409); assert.equal((await twice.json()).code, 'PRICE_EXISTS');
    const bad = [{ priceMin: 9000, priceMax: 100 }, { priceMin: -1, priceMax: 5 }, { priceMin: 1.5, priceMax: 5 }, { priceMin: 'abc', priceMax: 5 }, { priceMin: 1, priceMax: 3000000000 }, { priceMin: 1, priceMax: 2, trend: 'sideways' }, { priceMin: 1, priceMax: 2, isActive: 'yes' }, { priceMin: 1, priceMax: 2, material: '' }, { priceMin: 1, priceMax: 2, category: 'x'.repeat(81) }];
    for (const over of bad) { const r = await adm('/prices', 'checker', 'POST', { category: 'Giấy', material: 'Giấy báo', priceMin: 1, priceMax: 2, ...over }); assert.equal(r.status, 400, JSON.stringify(over)); assert.equal((await r.json()).code, 'INVALID'); }
    assert.equal((await adm('/prices', 'outsiderOwner', 'POST', { category: 'Kim loại', material: 'Sắt vụn', priceMin: 1, priceMax: 2 })).status, 201, 'the same line is fine in another organisation');
    await assert.rejects(() => db.query(`INSERT INTO "WebsitePrice" (id,"organizationId",category,material,"priceMin","priceMax") VALUES ($1,'org-a','c','m',10,5)`, [randomUUID()]), 'the database refuses max below min');
  });

  await check('a price edit: needs the version, leaves a history row per change, the owner sees the numbers and another organisation sees nothing', async () => {
    const ok = await adm('/prices/' + priceId, 'checker', 'PATCH', { version: 1, priceMin: 6500, priceMax: 8000, trend: 'down', isActive: false });
    assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { id: priceId, version: 2 });
    const hist = await rowsOf(`SELECT action,detail,"actorId" FROM "WebsitePriceHistory" WHERE "priceId"=$1 ORDER BY action`, [priceId]);
    assert.deepEqual(hist.map((h) => h.action).sort(), ['ACTIVE', 'CREATED', 'PRICE', 'TREND']);
    assert.deepEqual(hist.find((h) => h.action === 'PRICE').detail, { from: { priceMin: 6000, priceMax: 7500 }, to: { priceMin: 6500, priceMax: 8000 } });
    assert.ok(hist.filter((h) => h.action !== 'CREATED').every((h) => h.actorId === 'checker'));
    const stale = await adm('/prices/' + priceId, 'checker', 'PATCH', { version: 1, trend: 'up' }); assert.equal(stale.status, 409); assert.equal((await stale.json()).code, 'STALE_VERSION');
    assert.equal((await adm('/prices/' + priceId, 'checker', 'PATCH', { version: 2 })).status, 400, 'nothing to change');
    assert.equal((await adm('/prices/' + priceId, 'checker', 'PATCH', { version: 2, priceMax: 100 })).status, 400, 'max below the stored min');
    assert.equal((await adm('/prices/' + priceId, 'outsiderOwner', 'PATCH', { version: 2, trend: 'up' })).status, 404);
    assert.equal((await adm('/prices/' + priceId, 'checker', 'PATCH', { version: 2, material: 'Sắt vụn loại 1' })).status, 200);
    const detail = await (await adm('/prices/' + priceId, 'checker')).json();
    assert.equal(detail.price.priceMin, 6500); assert.equal(detail.price.material, 'Sắt vụn loại 1'); assert.ok(detail.history.length >= 5);
    const list = await (await adm('/prices', 'checker')).json(); assert.equal(list.rows.length, 1); assert.equal(list.rows[0].priceMax, 8000);
    assert.equal((await adm('/prices/' + priceId, 'outsiderOwner')).status, 404);
    assert.equal((await (await adm('/prices', 'outsiderOwner')).json()).rows.every((r) => r.id !== priceId), true);
  });

  await check('public content carries the price lines WITHOUT the numbers, and only the active ones', async () => {
    const off = await (await content(keyA)).json();
    assert.deepEqual(off.prices, [], 'the only line is switched off');
    const v = (await rowsOf(`SELECT version FROM "WebsitePrice" WHERE id=$1`, [priceId]))[0].version;
    assert.equal((await adm('/prices/' + priceId, 'checker', 'PATCH', { version: v, isActive: true })).status, 200);
    const on = await (await content(keyA)).json();
    assert.equal(on.prices.length, 1);
    assert.deepEqual(Object.keys(on.prices[0]).sort(), ['category', 'id', 'material', 'trend', 'unit']);
    assert.ok(!JSON.stringify(on).includes('6500') && !JSON.stringify(on).includes('8000'), 'the numbers are not in the public answer');
    assert.equal((await (await content(keyB)).json()).prices.length, 1, 'the other organisation sees its own line only');
  });

  await check('rls is on for the three tables, and the migration can run again without error or change', async () => {
    const rls = await rowsOf(`SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('WebsitePost','WebsitePrice','WebsitePriceHistory') ORDER BY relname`);
    assert.equal(rls.length, 3); assert.ok(rls.every((r) => r.relrowsecurity === true));
    const before = (await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost"`))[0].n;
    await db.exec(fs.readFileSync(path.join(root, 'prisma/migrations/20261124090000_website_content/migration.sql'), 'utf8'));
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost"`))[0].n, before);
  });

  await check('no server log line carries an article, a title, a price or a key', async () => {
    const text = logged.join('\n');
    for (const secret of ['Nội dung bài viết mẫu', 'Hướng dẫn tiêu hủy', 'Tiêu đề mới', '6500', '8000', keyA, keyB]) assert.ok(!text.includes(secret), 'log leaks: ' + String(secret).slice(0, 14));
    assert.ok(logged.some((l) => l.includes('/content')), 'access lines were written (route pattern only)');
  });

  console.log = realLog; console.error = realError;
  await new Promise((resolve) => server.close(resolve));
  await db.close();
  if (failed) { realLog(failed + ' check(s) failed'); process.exit(1); }
  realLog('all checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
