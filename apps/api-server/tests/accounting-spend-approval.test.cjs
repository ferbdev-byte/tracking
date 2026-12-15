// B116 GĐ1, duyệt chi: spending above the owner's limit goes through "Xin chi" and only the SUPER_ADMIN decides it; the limit is the
// owner's (SystemSetting, default 5.000.000 đ); a large ACB line out with no owner-approved record is red on the owner's list and told.
// Real routes on a schema built from the migrations (PGlite via accounting-fixture.cjs). Synthetic data only; no real database.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

(async () => {
  const f = await require('./accounting-fixture.cjs')(false);
  const { db } = f;
  // stand-ins with the real columns (schema.prisma): both tables are older than the accounting migrations the fixture replays
  await db.exec('CREATE TABLE IF NOT EXISTS "AuditLog" (id TEXT PRIMARY KEY,"organizationId" TEXT,"actorUserId" TEXT,action TEXT,"resourceType" TEXT,"resourceId" TEXT,metadata TEXT,"ipAddress" TEXT,"timestamp" TIMESTAMPTZ NOT NULL DEFAULT NOW())');
  // a second accountant: approving other people's ordinary records stays theirs, the large ones never
  f.actors.maker2 = { id: 'maker2', organizationId: 'org-a', role: 'ACCOUNTANT' };
  await db.query('INSERT INTO "User" VALUES ($1,$2,$3,$4,$5)', ['maker2', 'org-a', 'Kế toán 2 (mẫu)', 'maker2', 'NV-DEMO']);
  const server = f.app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/v1/accounting`;
  const call = async (who, path, body, method) => {
    const r = await fetch(base + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'x-fixture-actor': who, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };
  const act = async (who, id, action, note = '') => call(who, `/entries/${id}/transition`, { action, version: (await f.get(id)).version, note });
  const groupOf = async (who, id) => (await call(who, '/tasks')).body.groups.find((g) => g.id === id);
  const audit = async (action) => (await db.query(`SELECT "actorUserId",metadata FROM "AuditLog" WHERE action=$1`, [action])).rows;
  try {
    // the default until the owner saves one (no SystemSetting table at all here)
    assert.equal((await call('maker', '/spend-limit')).body.amount, '5000000');
    assert.equal((await call('maker', '/context')).body.spendLimit, '5000000');
    await db.exec('CREATE TABLE "SystemSetting" (id TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL,key TEXT NOT NULL,value JSONB NOT NULL,"updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),UNIQUE("organizationId",key))');
    assert.equal((await call('checker', '/spend-limit')).body.amount, '5000000', 'table without the key: still the default');

    // only the owner sets it; a typed amount with dots is read as đồng; zero or text is refused
    assert.equal((await call('maker', '/spend-limit', { amount: '1000000' }, 'PUT')).status, 403);
    assert.equal((await call('user', '/spend-limit', { amount: '1000000' }, 'PUT')).status, 403);
    assert.equal((await call('checker', '/spend-limit', { amount: '0' }, 'PUT')).status, 400);
    assert.equal((await call('checker', '/spend-limit', { amount: 'năm triệu' }, 'PUT')).status, 400);
    const saved = await call('checker', '/spend-limit', { amount: '4.000.000' }, 'PUT');
    assert.equal(saved.status, 200); assert.equal(saved.body.amount, '4000000');
    assert.equal((await call('maker', '/spend-limit')).body.amount, '4000000');
    assert.equal((await call('outsider', '/spend-limit')).body.amount, '5000000', 'another organisation keeps its own limit');
    const changed = await audit('ACCOUNTING_SPEND_LIMIT');
    assert.equal(changed.length, 1); assert.equal(changed[0].actorUserId, 'checker'); assert.deepEqual([JSON.parse(changed[0].metadata).before, JSON.parse(changed[0].metadata).after], ['5000000', '4000000']);

    // at or under the limit: recorded directly as before
    const small = await f.entry('EXPENSE', 'Mua dầu (mẫu)', '4000000');
    assert.equal((await act('maker', small, 'POST')).status, 200);

    // above it: no direct record, "Xin chi" instead; the person who asks never decides, nor does another accountant
    const big = await f.entry('EXPENSE', 'Sửa xe tải (mẫu)', '4500000', false, { date: '2026-12-16' });
    const refused = await act('maker', big, 'POST');
    assert.equal(refused.status, 403); assert.equal(refused.body.code, 'NEEDS_OWNER_APPROVAL'); assert.match(refused.body.error, /Xin chi/);
    assert.equal((await f.get(big)).status, 'DRAFT');
    assert.equal((await act('maker', big, 'SUBMIT')).status, 200);
    assert.equal((await act('maker', big, 'APPROVE')).status, 403);
    const other = await act('maker2', big, 'APPROVE');
    assert.equal(other.status, 403); assert.equal(other.body.code, 'OWNER_APPROVES');
    assert.equal((await act('maker2', big, 'REJECT', 'không rõ')).status, 403);
    // the accountant sees their request waiting, the other accountant has nothing to decide, the owner has it in Chờ duyệt
    assert.deepEqual((await groupOf('maker', 'SPEND_ASKED')).items.map((i) => i.id), [big]);
    assert.equal(await groupOf('maker2', 'REVIEW'), undefined);
    assert.deepEqual((await groupOf('checker', 'REVIEW')).items.map((i) => i.id), [big]);
    assert.equal(await groupOf('checker', 'SPEND_ASKED'), undefined);
    assert.equal((await act('checker', big, 'APPROVE')).status, 200);
    assert.equal((await f.get(big)).status, 'APPROVED');
    const approved = (await db.query(`SELECT detail FROM "AccountingHistory" WHERE "entryId"=$1 AND action='APPROVE'`, [big])).rows[0].detail;
    assert.equal(approved.byOwner, true);

    // a refusal needs a reason and sends the request back to its author
    const refusedAsk = await f.entry('PAYABLE', 'Nợ vật tư lớn (mẫu)', '9000000', false, { dueDate: '2026-12-30' });
    assert.equal((await act('maker', refusedAsk, 'SUBMIT')).status, 200);
    assert.equal((await act('checker', refusedAsk, 'REJECT')).status, 400);
    assert.equal((await act('checker', refusedAsk, 'REJECT', 'Chưa cần mua đợt này')).status, 200);
    assert.equal((await f.get(refusedAsk)).status, 'REJECTED');

    // an ordinary record sent for approval is still decided by another accountant (the old rule)
    const ordinary = await f.entry('EXPENSE', 'Văn phòng phẩm (mẫu)', '300000');
    assert.equal((await act('maker', ordinary, 'SUBMIT')).status, 200);
    assert.equal((await act('maker2', ordinary, 'APPROVE')).status, 200);
    // income is not spending under this rule
    const income = await f.entry('INCOME', 'Bán phế liệu (mẫu)', '20000000');
    assert.equal((await act('maker', income, 'POST')).status, 200);
    // the owner's own large spending is recorded directly (and counts as approved)
    const ownerSpend = randomUUID();
    await f.run(f.service.create, f.actors.checker, { id: ownerSpend, kind: 'EXPENSE', title: 'Chủ mua máy (mẫu)', party: 'Đơn vị minh họa', amount: '12000000', date: '2026-12-16', category: 'Chi phí hoạt động', missingDocumentReason: 'Chứng từ minh họa', note: '' });
    assert.equal((await act('checker', ownerSpend, 'POST')).status, 200);

    // large ACB lines out: only the ones no owner-approved record explains are red, for the owner only
    const line = async (amount, date, extra = {}) => {
      const id = randomUUID();
      await db.query(`INSERT INTO "AccountingBankTransaction" (id,"organizationId",account,reference,date,direction,amount,description,"importedBy",classification) VALUES ($1,'org-a','ACB-DEMO',$2,$3,$4,$5,$6,'checker',$7)`,
        [id, 'REF-' + id.slice(0, 8), date, extra.direction || 'OUT', amount, extra.description || 'CK mau', extra.classification || 'UNCLASSIFIED']);
      return id;
    };
    await line(4500000, '2026-12-17');                                  // the approved Xin chi of the same amount, a day later
    await line(12000000, '2026-12-18');                                 // the owner's own direct record
    const red = await line(6000000, '2026-12-17', { description: 'CK lon khong ro (mau)' });
    await line(3000000, '2026-12-17');                                  // under the limit
    await line(7000000, '2026-12-17', { classification: 'PERSONAL' });  // the holder's own money
    await line(8000000, '2026-12-01');                                  // before the rule existed
    await line(9000000, '2026-12-17', { direction: 'IN' });             // money in
    const late = await line(4500000, '2026-12-25');                     // same amount but 9 days after the approved record: not explained
    const flagged = await groupOf('checker', 'BIG_SPEND');
    assert.deepEqual(flagged.items.map((i) => i.id).sort(), [red, late].sort());
    assert.ok(flagged.items.every((i) => i.overdue === true && i.direction === 'OUT'));
    assert.equal(await groupOf('maker', 'BIG_SPEND'), undefined, 'the bank lines are the owner\'s');
    const panel = await call('checker', '/bank/big-spends');
    assert.equal(panel.status, 200); assert.equal(panel.body.limit, '4000000'); assert.equal(panel.body.total, 2);
    assert.deepEqual(panel.body.items.map((i) => i.amount).sort(), ['4500000', '6000000']);
    assert.equal((await call('maker', '/bank/big-spends')).status, 403);

    // the owner approves a line after the fact; the accountant cannot
    assert.equal((await call('maker', `/bank/${red}/spend-ok`, { note: 'Đã hỏi' })).status, 403);
    assert.equal((await call('checker', `/bank/${red}/spend-ok`, { note: 'Tôi đã đồng ý trước' })).status, 200);
    assert.deepEqual((await groupOf('checker', 'BIG_SPEND')).items.map((i) => i.id), [late]);
    assert.equal((await audit('ACCOUNTING_BIG_SPEND_OK')).length, 1);

    // told after an import: the large lines of that import only, to every SUPER_ADMIN of the organisation except the person who imported
    await db.exec(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS role TEXT; ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "roleId" TEXT; CREATE TABLE IF NOT EXISTS "Role" (id TEXT PRIMARY KEY,name TEXT)`);
    await db.query(`UPDATE "User" SET role='SUPER_ADMIN' WHERE id IN ('checker','outsiderOwner')`);
    const acc = (await db.query(`SELECT id FROM "AccountingAccount" WHERE "organizationId"='org-a' LIMIT 1`)).rows[0].id;
    const importId = randomUUID();
    await db.query(`INSERT INTO "AccountingBankImport" (id,"organizationId","accountId","fileName","rowCount",imported,duplicate,"importedBy") VALUES ($1,'org-a',$2,'mau.xlsx',1,1,0,'maker')`, [importId, acc]);
    const imported = await line(15000000, '2026-12-19');
    await db.query(`UPDATE "AccountingBankTransaction" SET "importId"=$1 WHERE id=$2`, [importId, imported]);
    const sent = [];
    const notify = f.load(require('node:path').join(__dirname, '../src/services/accounting/notify.ts'));
    await notify.afterImport(f.prisma, f.actors.maker, importId, { push: async (userId, title, body) => { sent.push({ userId, title, body }); }, emit: () => {} });
    assert.equal(sent.length, 1); assert.equal(sent[0].userId, 'checker');
    assert.match(sent[0].title, /Chi lớn chưa duyệt: 1 khoản/); assert.match(sent[0].body, /15\.000\.000/);
    sent.length = 0;
    const quiet = randomUUID();
    await db.query(`INSERT INTO "AccountingBankImport" (id,"organizationId","accountId","fileName","rowCount",imported,duplicate,"importedBy") VALUES ($1,'org-a',$2,'mau2.xlsx',0,0,0,'maker')`, [quiet, acc]);
    await notify.afterImport(f.prisma, f.actors.maker, quiet, { push: async (...a) => { sent.push(a); }, emit: () => {} });
    assert.equal(sent.length, 0, 'an import with no large unapproved line tells nobody');
    console.log('PASS: spending above the limit needs the owner (Xin chi), the limit is the owner\'s, large unapproved ACB lines are red and told');
  } finally {
    server.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
