// B117: the imported blog posts lose their unfounded price promises (migration 20261216120000). Built on the real migration files
// (PGlite via accounting-fixture.cjs): the 40 posts are imported, then the wording fix runs. Sample data only.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

(async () => {
  const { db } = await require('./accounting-fixture.cjs')(false);
  const dir = path.resolve(__dirname, '../prisma/migrations');
  // the database gets the files as git stores them (\n); a Windows checkout may hold \r\n
  const read = (name) => fs.readFileSync(path.join(dir, name, 'migration.sql'), 'utf8').replace(/\r\n/g, '\n');
  const importSql = read('20261124100000_website_posts_import'), fixSql = read('20261216120000_website_posts_neutral_wording');
  const pairs = [...fixSql.matchAll(/\('([0-9a-f-]{36})', '(content|description)', \$fx\$(.*?)\$fx\$, \$fx\$(.*?)\$fx\$\)/g)].map((m) => ({ id: m[1], field: m[2], old: m[3], new: m[4] }));
  const all = async () => new Map((await db.query(`SELECT * FROM "WebsitePost"`)).rows.map((r) => [r.id, r]));
  let failed = 0;
  const check = async (name, fn) => { try { await fn(); console.log('PASS: ' + name); } catch (error) { failed++; console.log('FAIL: ' + name + '\n  ' + String(error.message).split('\n').join('\n  ')); } };

  await check('on a database without the site connection it changes nothing and does not fail', async () => {
    await db.exec(fixSql);
    assert.equal((await db.query(`SELECT count(*)::int AS n FROM "WebsitePost"`)).rows[0].n, 0);
  });

  await db.query(`INSERT INTO "WebsiteSite" (id,"organizationId",name,"keyHash","keyPrefix","createdBy") VALUES ('site-a','org-a','baolongscrap.vn',$1,'bls_test0000','checker'), ('site-b','org-b','khac.example',$2,'bls_test0001','outsiderOwner')`, ['a'.repeat(64), 'b'.repeat(64)]);
  await db.exec(importSql);
  // another organisation's own post with the same sentence: never touched
  await db.query(`INSERT INTO "WebsitePost" (id,"organizationId",slug,title,description,content,author,tags,status,"publishedAt","createdBy","updatedBy") VALUES ('00000000-0000-4000-8000-000000000001','org-b','bai-khac','Bài khác','',$1,'x',ARRAY[]::text[],'PUBLISHED',NOW(),'outsiderOwner','outsiderOwner')`, ['Cam kết **Thu mua giá cao hơn thị trường 10-30%**: Mang lại lợi nhuận vượt trội cho bạn.']);
  const before = await all();
  const fixedIds = new Set(pairs.map((p) => p.id));

  await check('the fix lists 25 sentences in 9 posts, each found once in the imported text', async () => {
    assert.equal(pairs.length, 25); assert.equal(fixedIds.size, 9);
    for (const p of pairs) assert.equal(before.get(p.id)[p.field].split(p.old).length - 1, 1, p.old.slice(0, 60));
  });

  await db.exec(fixSql);
  const after = await all();

  await check('every listed sentence is replaced by its plain version', async () => {
    for (const p of pairs) { const text = after.get(p.id)[p.field]; assert.ok(!text.includes(p.old), p.old.slice(0, 60)); assert.ok(text.includes(p.new), p.new.slice(0, 60)); }
  });

  await check('no imported post still promises a price above the market, the highest price, or ten years', async () => {
    const promise = /(cao hơn thị trường|trả cao)[^.\n]{0,30}\d+\s*%|cao nhất (thị trường|khu vực|hiện nay)|(cam kết|đảm bảo)[^.\n]{0,40}giá[^.\n]{0,20}(cao nhất|tốt nhất)|hơn 10 năm|VNĐ\/kg\*\*/i;
    for (const [, r] of after) if (r.organizationId === 'org-a') for (const f of ['title', 'description', 'content']) assert.ok(!promise.test(r[f]), `${r.slug} ${f}: ${String(r[f].match(promise))}`);
  });

  await check('only those posts change: one version step and a new edit time; every other field and post stays as it was', async () => {
    for (const [id, r] of after) {
      const b = before.get(id);
      if (fixedIds.has(id)) { assert.equal(r.version, b.version + 1); assert.ok(r.updatedAt > b.updatedAt); }
      else assert.deepEqual(r, b, id);
      for (const f of ['slug', 'title', 'image', 'author', 'status', 'publishedAt', 'createdAt', 'createdBy', 'updatedBy']) assert.deepEqual(r[f], b[f], `${id} ${f}`);
    }
    assert.equal(after.get('00000000-0000-4000-8000-000000000001').content, before.get('00000000-0000-4000-8000-000000000001').content, 'other organisation untouched');
  });

  await check('running it again changes nothing', async () => {
    await db.exec(fixSql);
    assert.deepEqual(await all(), after);
  });

  await check('a sentence the owner already rewrote stays as the owner wrote it; the rest of that post is still fixed', async () => {
    const fresh = await require('./accounting-fixture.cjs')(false);
    await fresh.db.query(`INSERT INTO "WebsiteSite" (id,"organizationId",name,"keyHash","keyPrefix","createdBy") VALUES ('site-a','org-a','baolongscrap.vn',$1,'bls_test0000','checker')`, ['a'.repeat(64)]);
    await fresh.db.exec(importSql);
    const [first, second] = pairs.filter((p) => p.id === 'ff8d9712-e7d7-4b33-8c69-a3f05190b269');
    await fresh.db.query(`UPDATE "WebsitePost" SET content = replace(content, $1, 'Câu chủ tự viết.'), version = 5 WHERE id = $2`, [first.old, first.id]);
    await fresh.db.exec(fixSql);
    const row = (await fresh.db.query(`SELECT content, version FROM "WebsitePost" WHERE id = $1`, [first.id])).rows[0];
    assert.ok(row.content.includes('Câu chủ tự viết.')); assert.ok(!row.content.includes(first.new));
    assert.ok(row.content.includes(second.new)); assert.equal(row.version, 6);
  });

  if (failed) { console.log(failed + ' check(s) failed'); process.exitCode = 1; }
})().catch((e) => { console.error(e); process.exitCode = 1; });
