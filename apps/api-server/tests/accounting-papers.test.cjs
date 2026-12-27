// B252b (Chụp giấy tờ, máy tự đọc): the phone sends the pages of one paper to /api/v1/papers; every page goes into the document
// inbox first, the machine reads all pages at once (kind, date, number, party, amount, content, how sure per field), and a person
// confirms. Văn phòng only sends and never sees an ACB line; a paper that may carry money always waits for kế toán; kế toán saves
// one at a time (pairing the ACB line it saw) or "Đúng hết" for the papers with no yellow field.
// Schema built from the real migration files (PGlite via accounting-fixture.cjs). The reading service is a fake fetch: synthetic
// images and answers only, no real paper, no network.
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const { randomUUID, randomBytes } = require('node:crypto');

(async () => {
  const fx = await require('./accounting-fixture.cjs')(false);
  const { db, prisma, actors, load } = fx;
  const root = path.resolve(__dirname, '..');
  const scan = load(path.join(root, 'src/services/accounting/receiptScan.ts'));
  const papers = load(path.join(root, 'src/services/accounting/papers.ts'));
  const files = load(path.join(root, 'src/services/accounting/files.ts'));
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const dmy = (d) => d.split('-').reverse().join('/');
  const d = shift(today, -3);
  const sure = { date: 0.97, number: 0.95, party: 0.93, amount: 0.96, content: 0.9 };
  const answer = (o) => ({ kind: 'OTHER', direction: null, date: d, number: null, party: null, amount: null, content: null, ...o, confidence: { ...sure, ...(o.confidence || {}) } });

  // 1. what the machine read, checked again: every kind, how sure per field, wrong values dropped and yellow (never fixed up)
  const SAMPLES = {
    INVOICE: answer({ kind: 'INVOICE', direction: 'OUT', number: '0000123', party: 'Cửa hàng vật tư (mẫu)', amount: '1250000', content: 'Bao bì (mẫu)' }),
    RECEIPT: answer({ kind: 'RECEIPT', direction: 'IN', number: 'PT-01', party: 'Khách hàng (mẫu)', amount: '3000000', content: 'Thu tiền hàng (mẫu)' }),
    PAYMENT: answer({ kind: 'PAYMENT', direction: 'OUT', number: 'PC-01', party: 'Người nhận (mẫu)', amount: '1250000', content: 'Tạm ứng mua vật tư (mẫu)', confidence: { party: 0.5, amount: 0.6 } }),
    BANK_SLIP: answer({ kind: 'BANK_SLIP', direction: 'OUT', number: 'UNC-01', party: 'Đơn vị nhận (mẫu)', amount: '-5000000', content: 'Thanh toán (mẫu)' }),
    CONTRACT: answer({ kind: 'CONTRACT', number: 'HD-01/2026', party: 'Công ty đối tác (mẫu)', content: 'Hợp đồng dịch vụ (mẫu)', confidence: { amount: 1 } }),
    MINUTES: answer({ kind: 'MINUTES', party: 'Bên giao (mẫu)', content: 'Giao nhận bao bì (mẫu)', confidence: { number: 0, amount: 1 } }),
    OTHER: answer({ kind: 'OTHER', date: null, confidence: { date: 1, number: 1, party: 1, amount: 1, content: 1 } }),
  };
  // what the loaded modules return lives in the fixture's vm context: compare plain copies (strict deepEqual checks prototypes)
  const plain = (x) => JSON.parse(JSON.stringify(x));
  const parse = (raw) => plain(scan.parsePaper(raw, today));
  const KINDS = plain(scan.PAPER_KINDS), FIELDS = plain(scan.PAPER_FIELDS);
  const read = Object.fromEntries(Object.entries(SAMPLES).map(([k, v]) => [k, parse(v)]));
  assert.deepEqual(Object.values(read).map((r) => r.kind), KINDS, 'each of the seven kinds is recognised');
  assert.deepEqual(read.INVOICE, { kind: 'INVOICE', direction: 'OUT', values: { date: d, number: '0000123', party: 'Cửa hàng vật tư (mẫu)', amount: '1250000', content: 'Bao bì (mẫu)' }, unsure: [] });
  assert.equal(read.RECEIPT.direction, 'IN');
  assert.deepEqual(read.PAYMENT.unsure, ['party', 'amount'], 'handwriting read below 0.8 is yellow');
  assert.equal(read.BANK_SLIP.values.amount, '5000000', 'the minus of money out is dropped');
  assert.deepEqual([read.CONTRACT.values.amount, read.CONTRACT.unsure], [null, []], 'no amount on the paper, sure of it: not yellow');
  assert.deepEqual(read.MINUTES.unsure, ['number'], 'a number there but unreadable: yellow');
  assert.deepEqual([read.OTHER.values, read.OTHER.unsure], [{ date: null, number: null, party: null, amount: null, content: null }, []]);
  const bad = parse(answer({ kind: 'HACK', direction: '+', date: shift(today, 1), number: 'x'.repeat(101), amount: '1.250.000' }));
  assert.deepEqual([bad.kind, bad.direction, bad.values.date, bad.values.number, bad.values.amount], ['OTHER', null, null, null, null]);
  assert.deepEqual(bad.unsure, ['date', 'number', 'amount'], 'a value that fails its check is dropped and yellow');
  assert.deepEqual(parse(answer({ date: '2026-02-30' })).unsure, ['date']);
  assert.deepEqual(parse('rác').unsure, FIELDS, 'no answer: every field yellow');
  assert.deepEqual(parse(answer({ party: 'Ai đó', confidence: { party: 'cao' } })).unsure, ['party'], 'no number for how sure: yellow');
  console.log('PASS: every kind of paper, how sure per field, wrong values dropped and yellow');

  // 2. the reading service: all pages in one request, no key = 503, a failure = 502 (fake fetch, nothing leaves the machine)
  const realFetch = globalThis.fetch;
  const calls = [];
  let reply = SAMPLES.INVOICE;
  globalThis.fetch = async (input, init) => {
    const u = String(input && input.url ? input.url : input);
    if (new URL(u).hostname !== 'generativelanguage.googleapis.com') return realFetch(input, init);
    calls.push({ url: u, body: JSON.parse(init.body) });
    if (reply === 'down') return new Response(JSON.stringify({ error: { code: 429, message: 'quota (giả lập)', status: 'RESOURCE_EXHAUSTED' } }), { status: 429, headers: { 'content-type': 'application/json' } });
    const text = typeof reply === 'string' ? reply : JSON.stringify(reply);
    return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(64)]);
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(scan.readPaper([{ content: jpeg(), mime: 'image/jpeg' }], today), (e) => e.status === 503);
  assert.equal(calls.length, 0, 'no key: nothing is sent');
  process.env.GEMINI_API_KEY = 'khoa-gia-lap-cho-bai-kiem';
  const two = await scan.readPaper([{ content: jpeg(), mime: 'image/jpeg' }, { content: jpeg(), mime: 'image/jpeg' }], today);
  assert.equal(two.kind, 'INVOICE');
  assert.equal(calls.length, 1, 'one request for the whole paper');
  assert.match(calls[0].url, /gemini-3\.5-flash:generateContent/);
  assert.equal(calls[0].body.contents[0].parts.filter((p) => p.inlineData).length, 2, 'both pages, in order, in the same request');
  reply = 'không phải JSON';
  assert.deepEqual(plain(await scan.readPaper([{ content: jpeg(), mime: 'image/jpeg' }], today)).unsure, FIELDS, 'an answer that is not JSON: all yellow');
  reply = 'down';
  await assert.rejects(scan.readPaper([{ content: jpeg(), mime: 'image/jpeg' }], today), (e) => e.status === 502 && /chưa đọc được/.test(e.message));
  console.log('PASS: the reading service gets every page in one request; no key 503, a failure 502');

  // 3. the routes, as the phone and the web call them
  actors.office = { id: 'office', organizationId: 'org-a', role: 'OFFICE' };
  actors.office2 = { id: 'office2', organizationId: 'org-a', role: 'OFFICE' };
  actors.office3 = { id: 'office3', organizationId: 'org-a', role: 'OFFICE' }; // sending is 10 papers a minute per person
  for (const a of [actors.office, actors.office2, actors.office3]) await db.query('INSERT INTO "User" VALUES ($1,$2,$3,$4,$5)', [a.id, a.organizationId, a.id + ' (mẫu)', a.id, 'NV-DEMO']);
  fx.app.use('/api/v1/papers', load(path.join(root, 'src/routes/papers.ts')).default);
  const server = http.createServer(fx.app).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const url = (p) => `http://127.0.0.1:${server.address().port}/api/v1${p}`;
  const send = (who, id, pages) => {
    const form = new FormData();
    if (id) form.append('id', id);
    pages.forEach((b, i) => form.append('pages', new Blob([b], { type: 'image/jpeg' }), `trang-${i + 1}.jpg`));
    return fetch(url('/papers'), { method: 'POST', body: form, headers: { 'X-Fixture-Actor': who } });
  };
  const post = (p, who, body) => fetch(url(p), { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Fixture-Actor': who } });
  const get = (p, who) => fetch(url(p), { headers: { 'X-Fixture-Actor': who } });
  const count = async (sql, args = []) => (await db.query(sql, args)).rows[0].n;

  // the company account is kept by the accountant "maker"; one ACB line of 1.250.000 money out near the paper's date
  const account = (await db.query(`UPDATE "AccountingAccount" SET "keeperUserId"='maker' WHERE "organizationId"='org-a' RETURNING "id"`)).rows[0].id;
  const line = async (o) => {
    const id = randomUUID();
    await db.query(`INSERT INTO "AccountingBankTransaction" ("id","organizationId","account","reference","date","direction","amount","description","importedBy","accountId","classification","verification","isSandbox","source")
      VALUES ($1,'org-a','ID:acb',$2,$3,$4,$5,'CK mua vat tu (mau)','checker',$6,'UNCLASSIFIED','MANUAL',FALSE,'MANUAL')`, [id, 'REF-' + id.slice(0, 8), o.date, o.direction || 'OUT', o.amount, account]);
    return id;
  };
  const acb = await line({ date: d, amount: '1250000' });
  await line({ date: d, amount: '1250000', direction: 'IN' });

  // 3a. văn phòng sends a two-page handwritten phiếu chi: both pages are in the inbox, the machine read it, no ACB line for văn phòng
  reply = SAMPLES.PAYMENT;
  calls.length = 0;
  const pc = randomUUID(), pcPages = [jpeg(), jpeg()];
  let r = await send('office', pc, pcPages);
  assert.equal(r.status, 201);
  let paper = await r.json();
  assert.deepEqual({ ...paper, pages: paper.pages.length }, {
    id: pc, status: 'READ', kind: 'PAYMENT', pages: 2,
    fields: { date: dmy(d), number: 'PC-01', party: 'Người nhận (mẫu)', amount: '1.250.000 đ', content: 'Tạm ứng mua vật tư (mẫu)' },
    unsure: ['party', 'amount'], match: null, sentBy: 'office (mẫu)',
  });
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(calls.length, 1, 'read once');
  const pcFiles = (await db.query(`SELECT "fileIds" FROM "AccountingPaper" WHERE "id"=$1`, [pc])).rows[0].fileIds;
  const inbox = await files.list(prisma, actors.maker, 'waiting');
  assert.deepEqual(pcFiles.map((f) => inbox.some((x) => x.id === f)), [true, true], 'every page is in the old inbox (Chờ gắn) as before');
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingFile" WHERE "id"=ANY($1) AND "uploadedBy"='office' AND "source"='MOBILE'`, [pcFiles]), 2);
  const audit = (await db.query(`SELECT "metadata" FROM "AuditLog" WHERE "action"='ACCOUNTING_PAPER_READ' AND "resourceId"=$1`, [pc])).rows;
  assert.equal(audit.length, 1, 'the reading is in the audit log');
  assert.doesNotMatch(JSON.stringify(audit[0].metadata), /1250000|Người nhận/, 'the log keeps counts, not what the paper says');

  // 3b. no answer reached the phone, it sends the same paper again: the same paper, nothing stored or read twice
  r = await send('office', pc, pcPages);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).id, pc);
  assert.equal(calls.length, 1, 'not read again');
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingPaper" WHERE "id"=$1`, [pc]), 1);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingFile" WHERE "uploadedBy"='office'`), 2);
  // another office worker, or another company, using the same id learns nothing about the paper
  r = await send('office2', pc, [jpeg()]);
  assert.equal(r.status, 409);
  assert.doesNotMatch(JSON.stringify(await r.json()), /PC-01|Người nhận/);
  r = await send('outsider', pc, [jpeg()]);
  assert.equal(r.status, 409);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingPaper" WHERE "organizationId"='org-b'`), 0);
  console.log('PASS: văn phòng sends a paper: pages in the inbox, read once, sending again changes nothing');

  // 3c. rights: văn phòng only sends; the list and "Đúng hết" are kế toán's; other roles are refused; another company sees nothing
  assert.equal((await get('/papers', 'office')).status, 403);
  assert.equal((await post('/papers/confirm', 'office', { ids: [pc] })).status, 403);
  for (const who of ['manager', 'user', 'it', 'admin']) {
    assert.equal((await get('/papers', who)).status, 403, `${who}: no list`);
    assert.equal((await send(who, randomUUID(), [jpeg()])).status, 403, `${who}: cannot send`);
  }
  assert.deepEqual((await (await get('/papers', 'outsider')).json()).data, [], 'another company lists nothing');
  assert.equal((await post(`/papers/${pc}/confirm`, 'outsider', {})).status, 404);
  assert.equal((await post(`/papers/${pc}/confirm`, 'office2', {})).status, 404, 'văn phòng confirms only what it sent');
  // kế toán sees it with the one ACB line it could be; an accountant who keeps no account sees no line
  let list = (await (await get('/papers', 'maker')).json()).data;
  assert.deepEqual(list.map((p) => [p.id, p.match]), [[pc, { lineId: acb, text: `${dmy(d)} · 1.250.000 đ · CK mua vat tu (mau)` }]]);
  const notKeeper = { id: 'user', organizationId: 'org-a', role: 'ACCOUNTANT' };
  assert.equal((await papers.list(prisma, notKeeper))[0].match, null);
  console.log('PASS: văn phòng only sends; kế toán lists, with the ACB line it may see; other roles and companies refused');

  // 3d. văn phòng presses "Đúng, lưu" on its money paper, fixing the name: it waits for kế toán, the amount it did not touch stays yellow
  r = await post(`/papers/${pc}/confirm`, 'office', { kind: 'PAYMENT', fields: { ...paper.fields, party: 'Người nhận đã sửa (mẫu)' } });
  assert.equal(r.status, 200);
  paper = await r.json();
  assert.deepEqual([paper.status, paper.unsure, paper.fields.party, paper.match], ['READ', ['amount'], 'Người nhận đã sửa (mẫu)', null]);
  const confirms = () => count(`SELECT COUNT(*)::int AS n FROM "AuditLog" WHERE "action"='ACCOUNTING_PAPER_CONFIRM' AND "resourceId"=$1`, [pc]);
  assert.equal(await confirms(), 1);
  r = await post(`/papers/${pc}/confirm`, 'office', { kind: 'PAYMENT', fields: paper.fields });
  assert.equal((await r.json()).status, 'READ');
  assert.equal(await confirms(), 1, 'pressing again with nothing changed writes nothing');
  // văn phòng cannot make a money paper skip kế toán: not by changing the kind, not by clearing or typing the amount
  reply = SAMPLES.RECEIPT;
  const pt = randomUUID();
  const receipt = await (await send('office2', pt, [jpeg()])).json();
  assert.deepEqual([receipt.status, receipt.unsure], ['READ', []]);
  r = await post(`/papers/${pt}/confirm`, 'office2', { kind: 'OTHER', fields: { ...receipt.fields, amount: '' } });
  assert.deepEqual(((x) => [x.status, x.unsure])(await r.json()), ['READ', ['amount']], 'still waiting, and the amount is yellow for kế toán');
  r = await post(`/papers/${pt}/confirm`, 'office2', { fields: { amount: '3.100.000 đ' } });
  assert.deepEqual(((x) => [x.status, x.unsure])(await r.json()), ['READ', ['amount']], 'an amount văn phòng typed waits for kế toán');
  // a paper without money (biên bản): văn phòng's "Đúng, lưu" saves it and the pages are described in the inbox
  reply = SAMPLES.MINUTES;
  const bb = randomUUID();
  const minutes = await (await send('office', bb, [jpeg()])).json();
  assert.deepEqual([minutes.kind, minutes.unsure, minutes.fields.amount], ['MINUTES', ['number'], '']);
  r = await post(`/papers/${bb}/confirm`, 'office', { kind: 'MINUTES', fields: { ...minutes.fields, number: 'BB-01' } });
  assert.deepEqual(((x) => [x.status, x.unsure])(await r.json()), ['SAVED', []]);
  const bbFile = (await db.query(`SELECT f."kind",to_char(f."docDate",'YYYY-MM-DD') AS "docDate",f."note" FROM "AccountingPaper" p JOIN "AccountingFile" f ON f."id"=p."fileIds"->>0 WHERE p."id"=$1`, [bb])).rows[0];
  assert.deepEqual(bbFile, { kind: 'OTHER', docDate: d, note: 'Biên bản · số BB-01 · Bên giao (mẫu) · Giao nhận bao bì (mẫu)' });
  console.log('PASS: văn phòng "Đúng, lưu": a paper without money is saved, one with money waits for kế toán');

  // 3e. kế toán "Đúng, lưu" with the line it saw: saved, pages described, paired once (Chụp hóa đơn's pairing); twice changes nothing
  list = (await (await get('/papers', 'maker')).json()).data;
  const waiting = list.find((p) => p.id === pc);
  assert.deepEqual(waiting.unsure, ['amount'], 'kế toán sees the field văn phòng did not check in yellow');
  r = await post(`/papers/${pc}/confirm`, 'maker', { kind: waiting.kind, fields: waiting.fields, lineId: waiting.match.lineId });
  assert.equal(r.status, 200);
  paper = await r.json();
  assert.deepEqual([paper.status, paper.unsure, paper.match && paper.match.lineId], ['SAVED', [], acb]);
  const first = (await db.query(`SELECT "kind","note","bankTransactionId" FROM "AccountingFile" WHERE "id"=$1`, [pcFiles[0]])).rows[0];
  assert.deepEqual(first, { kind: 'OTHER', note: 'Phiếu chi · số PC-01 · Người nhận đã sửa (mẫu) · 1.250.000 đ · Tạm ứng mua vật tư (mẫu)', bankTransactionId: acb });
  const pairs = () => count(`SELECT COUNT(*)::int AS n FROM "AccountingBankHistory" WHERE "transactionId"=$1 AND "action"='RECEIPT_PAIR'`, [acb]);
  assert.equal(await pairs(), 1);
  r = await post(`/papers/${pc}/confirm`, 'checker', { kind: 'PAYMENT', fields: waiting.fields, lineId: acb });
  assert.deepEqual(((x) => [r.status, x.status, x.match && x.match.lineId])(await r.json()), [200, 'SAVED', acb]);
  assert.equal(await pairs(), 1, 'saved once, paired once');
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingEntry"`), 0, 'no money record is written from a paper');
  // a field kế toán fixes is kept in its stored form; a wrong one is refused and changes nothing
  reply = SAMPLES.INVOICE;
  const hd = randomUUID();
  await send('maker', hd, [jpeg()]);
  assert.equal((await post(`/papers/${hd}/confirm`, 'maker', { fields: { amount: '1,25 triệu' } })).status, 400);
  assert.equal((await post(`/papers/${hd}/confirm`, 'maker', { fields: { date: '31/02/2026' } })).status, 400);
  assert.equal((await post(`/papers/${hd}/confirm`, 'maker', { kind: 'HACK' })).status, 400);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingPaper" WHERE "id"=$1 AND "status"='READ'`, [hd]), 1);
  r = await post(`/papers/${hd}/confirm`, 'maker', { fields: { amount: '1.300.000 đ', date: dmy(d) } });
  assert.deepEqual(((x) => [x.status, x.fields.amount, x.match])(await r.json()), ['SAVED', '1.300.000 đ', null]);
  assert.deepEqual((await db.query(`SELECT "fields"->>'amount' AS a FROM "AccountingPaper" WHERE "id"=$1`, [hd])).rows[0].a, '1300000');
  console.log('PASS: kế toán "Đúng, lưu": saved, pages described, paired with the line it saw, once');

  // 3f. "Đúng hết": only the papers with no yellow field; it pairs nothing nobody looked at
  const lone = await line({ date: d, amount: '2200000' });
  const batch = [];
  for (const a of [answer({ kind: 'INVOICE', direction: 'OUT', number: '0000456', party: 'Cửa hàng (mẫu)', amount: '2200000', content: 'Vật tư (mẫu)' }), SAMPLES.RECEIPT, SAMPLES.PAYMENT]) {
    reply = a;
    const id = randomUUID();
    batch.push(id);
    assert.equal((await send('office', id, [jpeg()])).status, 201);
  }
  list = (await (await get('/papers', 'checker')).json()).data;
  assert.equal(list.find((p) => p.id === batch[0]).match.lineId, lone, 'the sure invoice shows its one line');
  r = await post('/papers/confirm', 'maker', { ids: [...batch, batch[0]] });
  assert.deepEqual(await r.json(), { saved: 2 });
  assert.deepEqual((await db.query(`SELECT "id","status" FROM "AccountingPaper" WHERE "id"=ANY($1) ORDER BY "status","id"`, [batch])).rows.map((x) => x.status), ['READ', 'SAVED', 'SAVED']);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingPaper" WHERE "id"=$1 AND "status"='READ'`, [batch[2]]), 1, 'the handwritten one waits for a look');
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingFile" WHERE "bankTransactionId"=$1`, [lone]), 0, '"Đúng hết" pairs nothing');
  assert.deepEqual(await (await post('/papers/confirm', 'maker', { ids: batch })).json(), { saved: 0 }, 'pressed again: nothing more');
  assert.equal((await post('/papers/confirm', 'maker', { ids: [] })).status, 400);
  assert.equal((await post('/papers/confirm', 'maker', { ids: ['khong-phai-ma'] })).status, 400);
  console.log('PASS: "Đúng hết" saves only the papers with no yellow field and pairs nothing');

  // 3g. the machine fails: the pages are already in the inbox and the phone is told so; sending again later reads it
  reply = 'down';
  const late = randomUUID(), latePage = jpeg();
  r = await send('office', late, [latePage]);
  assert.equal(r.status, 502);
  const failed = await r.json();
  assert.equal(failed.code, 'NOT_READ');
  assert.match(failed.error, /Ảnh đã vào hộp giấy tờ/);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingPaper" WHERE "id"=$1`, [late]), 0);
  const filesBefore = await count(`SELECT COUNT(*)::int AS n FROM "AccountingFile"`);
  reply = SAMPLES.CONTRACT;
  r = await send('office', late, [latePage]);
  assert.equal(r.status, 201);
  assert.equal((await r.json()).kind, 'CONTRACT');
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingFile"`), filesBefore, 'the page kept from the failed try is used, not stored twice');
  delete process.env.GEMINI_API_KEY;
  r = await send('office2', randomUUID(), [jpeg()]);
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /Chưa bật máy đọc giấy\. Ảnh đã vào hộp giấy tờ/);
  process.env.GEMINI_API_KEY = 'khoa-gia-lap-cho-bai-kiem';
  console.log('PASS: the machine fails: 502/503, the pages stay in the inbox, sending again later reads the paper');

  // 3h. what a paper may be: images only, 1 to 10 pages, a real id
  const before = await count(`SELECT COUNT(*)::int AS n FROM "AccountingFile"`);
  r = await send('office3', randomUUID(), [jpeg(), Buffer.from('%PDF-1.4 giả lập')]);
  assert.deepEqual([r.status, (await r.json()).code], [400, 'PAGE_TYPE']);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingFile"`), before, 'a wrong page: no page of the paper is stored');
  assert.equal((await send('office3', randomUUID(), [])).status, 400);
  assert.equal((await send('office3', randomUUID(), Array.from({ length: 11 }, jpeg))).status, 400);
  assert.equal((await send('office3', 'khong-phai-ma', [jpeg()])).status, 400);
  assert.equal((await send('office3', null, [jpeg()])).status, 400);
  console.log('PASS: only images, 1 to 10 pages, with an id made on the phone');

  // 3i. two people saving the same paper at once: one save, one pairing
  reply = SAMPLES.INVOICE;
  const both = randomUUID();
  const twin = await line({ date: d, amount: '1250000' });
  const seen = await (await send('office', both, [jpeg()])).json();
  assert.equal(seen.match, null);
  const shown = (await (await get('/papers', 'maker')).json()).data.find((p) => p.id === both);
  assert.equal(shown.match.lineId, twin);
  const [a1, a2] = await Promise.all(['maker', 'checker'].map((who) => post(`/papers/${both}/confirm`, who, { fields: shown.fields, lineId: twin })));
  assert.deepEqual([a1.status, a2.status], [200, 200]);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AuditLog" WHERE "action"='ACCOUNTING_PAPER_CONFIRM' AND "resourceId"=$1`, [both]), 1);
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM "AccountingBankHistory" WHERE "transactionId"=$1 AND "action"='RECEIPT_PAIR'`, [twin]), 1);
  console.log('PASS: two people saving the same paper at once: saved once, paired once');

  server.close();
  globalThis.fetch = realFetch;
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
