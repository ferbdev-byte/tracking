// Website admin, phase 2: the one-time import of the site's blog posts (migration 20261124100000), on a schema built from the real
// migration files (PGlite via accounting-fixture.cjs). Optional: SITE_POSTS_JSON=<file read from the site> compares every post word for word.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const { db } = fx;
  const root = path.resolve(__dirname, '..');
  const sql = fs.readFileSync(path.join(root, 'prisma/migrations/20261124100000_website_posts_import/migration.sql'), 'utf8').replace(/\r\n/g, '\n'); // git stores LF (what Render runs); a Windows autocrlf checkout adds CR
  const expected = [...sql.matchAll(/^ {2}\('([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', '([a-z0-9-]+)'/gm)].map((m) => ({ id: m[1], slug: m[2] }));
  const rowsOf = async (q, p = []) => (await db.query(q, p)).rows;
  let failed = 0;
  const check = async (name, fn) => { try { await fn(); console.log('PASS: ' + name); } catch (error) { failed++; console.log('FAIL: ' + name + '\n  ' + String(error.message).split('\n').join('\n  ')); } };

  await check('the migration holds the posts it says, with distinct ids and addresses', async () => {
    assert.ok(expected.length >= 1);
    assert.equal(new Set(expected.map((e) => e.id)).size, expected.length); assert.equal(new Set(expected.map((e) => e.slug)).size, expected.length);
  });

  await check('on a database with no connection named baolongscrap.vn it inserts nothing (a new or test database stays clean)', async () => {
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost"`))[0].n, 0, 'the fixture replayed the migration with no site: no posts');
    await db.exec(sql);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost"`))[0].n, 0);
  });

  await check('with the connection made, every post lands once, published, in the connection\'s organisation, and a rerun changes nothing', async () => {
    await db.query(`INSERT INTO "WebsiteSite" (id,"organizationId",name,"keyHash","keyPrefix","createdBy") VALUES ('site-a','org-a','baolongscrap.vn',$1,'bls_test0000','checker'), ('site-b','org-b','khac.example',$2,'bls_test0001','outsiderOwner')`, ['a'.repeat(64), 'b'.repeat(64)]);
    await db.exec(sql);
    const rows = await rowsOf(`SELECT * FROM "WebsitePost" ORDER BY "createdAt" DESC, id`);
    assert.equal(rows.length, expected.length);
    assert.deepEqual(rows.map((r) => r.id).sort(), expected.map((e) => e.id).sort());
    for (const r of rows) {
      assert.equal(r.organizationId, 'org-a'); assert.equal(r.status, 'PUBLISHED'); assert.ok(r.publishedAt); assert.equal(r.createdBy, 'checker'); assert.equal(r.version, 1);
      assert.ok(r.title && r.content && r.author && Array.isArray(r.tags));
      assert.ok(!r.content.includes('\r'), 'line endings are plain \\n');
    }
    await db.exec(sql);
    assert.equal((await rowsOf(`SELECT count(*)::int AS n FROM "WebsitePost"`))[0].n, expected.length, 'a rerun inserted nothing');
  });

  await check('a post the owner already edited or hid is not touched by a rerun', async () => {
    const id = expected[0].id;
    await db.query(`UPDATE "WebsitePost" SET title='Đã sửa trong tracking', status='ARCHIVED', version=7 WHERE id=$1`, [id]);
    await db.exec(sql);
    const row = (await rowsOf(`SELECT title,status,version FROM "WebsitePost" WHERE id=$1`, [id]))[0];
    assert.deepEqual(row, { title: 'Đã sửa trong tracking', status: 'ARCHIVED', version: 7 });
  });

  if (process.env.SITE_POSTS_JSON) {
    await check('every post equals what the site had: address, title, description, text, image, author, tags and the three dates', async () => {
      const source = JSON.parse(fs.readFileSync(process.env.SITE_POSTS_JSON, 'utf8'));
      const fresh = await require('./accounting-fixture.cjs')(false);
      await fresh.db.query(`INSERT INTO "WebsiteSite" (id,"organizationId",name,"keyHash","keyPrefix","createdBy") VALUES ('site-a','org-a','baolongscrap.vn',$1,'bls_test0000','checker')`, ['a'.repeat(64)]);
      await fresh.db.exec(sql);
      const got = new Map((await fresh.db.query(`SELECT * FROM "WebsitePost"`)).rows.map((r) => [r.id, r]));
      assert.equal(got.size, source.length);
      for (const s of source) {
        const r = got.get(s.id); assert.ok(r, 'missing ' + s.slug);
        assert.equal(r.slug, s.slug); assert.equal(r.title, s.title); assert.equal(r.description, s.description || '');
        assert.equal(r.content, s.content.replace(/\r\n?/g, '\n'), 'text of ' + s.slug); assert.equal(r.image, s.image || null); assert.equal(r.author, s.author);
        assert.deepEqual(r.tags, s.tags || []);
        assert.equal(r.publishedAt.toISOString(), new Date(s.published_at).toISOString()); assert.equal(r.createdAt.toISOString(), new Date(s.created_at).toISOString()); assert.equal(r.updatedAt.toISOString(), new Date(s.updated_at).toISOString());
      }
      await fresh.db.close();
    });
  }

  await db.close();
  if (failed) { console.log(failed + ' check(s) failed'); process.exit(1); }
  console.log('all checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
