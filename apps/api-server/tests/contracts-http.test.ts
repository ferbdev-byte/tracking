/**
 * B266 phase 2, Hồ sơ và hợp đồng (/api/v1/contracts and the assistant's /api/v1/assistant/contracts), end to end on the real
 * Express app and real PostgreSQL: who may use it (Quản trị cấp cao, Quản trị viên, IT, Quản lý; not Kế toán), another company
 * (404), the same file twice, double click, two saves at once (distinct record codes), the check reading disagreeing, Gia hạn and
 * Kết thúc, and the assistant's key, uploads, corrections and reminders (off until CONTRACT_REMINDERS=on).
 * The reading service is a fake fetch with made-up papers; files go to a temp folder; nothing leaves the machine.
 *
 * SAFETY: only runs against a LOCAL throwaway database whose name contains "p0test", built by `prisma migrate deploy`.
 *   P0_REALDB_URL=postgresql://postgres:<pw>@127.0.0.1:<port>/p0test_x npx tsx tests/contracts-http.test.ts
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const url = process.env.P0_REALDB_URL || '';
(() => {
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch { /* handled below */ }
  if (!(parsed && ['localhost', '127.0.0.1'].includes(parsed.hostname) && /p0test/.test(parsed.pathname))) {
    console.error('Refusing to run: set P0_REALDB_URL to a LOCAL database whose name contains "p0test".');
    process.exit(2);
  }
})();
const store = fs.mkdtempSync(path.join(os.tmpdir(), 'b266-contracts-'));
Object.assign(process.env, {
  DATABASE_URL: url, DIRECT_URL: url, NODE_ENV: 'development', RATE_LIMIT_API: '100000', RATE_LIMIT_LOGIN: '100000', BANK_POLLING_ENABLED: 'false',
  TEST_MODE_MOCK_STORAGE: 'true', TEST_MOCK_STORAGE_ROOT: store, ANTHROPIC_API_KEY: 'khoa-gia-lap-cho-bai-kiem-0123456789',
  CONTRACTS_ASSISTANT_KEY: 'khoa-tro-ly-gia-lap-0123456789-abcdefghijklmnop', BANK_SECRETS_KEY: randomBytes(32).toString('base64'),
});
process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-http-test-secret-0123456789-abcdefghij';
delete process.env.CONTRACT_REMINDERS;
delete process.env.HUB_ORG_ID;

// ---- the reading service: Haiku streams the fast reading, Sonnet answers the check; both read the made-up paper the test sets ----
type F = [unknown, string | null];
let paper: Record<string, F> = {};
let checkPaper: Record<string, F> | null = null;
/** What the second reading (Opus) reads; its copy of the paper's words is made of these quotes. Defaults to the check's paper. */
let secondPaper: Record<string, F> | null = null;
let checkDelay = 0;
let checkFails = false;
/** How A fails on the fast reading (owner 01/01/2027 15:09): out of money (400 credit), the network down. */
let fastFails: null | 'credit' | 'network' = null;
const STARTED = Date.now(); // before the app is loaded below: the API process starts after this
let calls = { fast: 0, check: 0, second: 0 };
/** Calls whose fixed rules were sent without a cache marker (owner 31/12/2026: prompt caching on every reading). */
let uncached = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  if (new URL(String(input?.url ?? input)).hostname !== 'api.anthropic.com') return realFetch(input, init);
  const body = JSON.parse(String(init?.body ?? '{}'));
  if (!(Array.isArray(body.system) && body.system.at(-1)?.cache_control?.type === 'ephemeral')) uncached++;
  if (body.stream) {
    calls.fast++;
    if (fastFails === 'network') throw new TypeError('fetch failed');
    if (fastFails === 'credit') return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }), { status: 400 });
    const text = JSON.stringify({ cac: [{ loai: 'hop_dong', truong: paper }] });
    const sse = [{ type: 'message_start', message: { usage: { input_tokens: 10 } } }, { type: 'content_block_delta', delta: { type: 'text_delta', text } }, { type: 'message_stop' }]
      .map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
    return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }
  const second = /opus/.test(String(body.model));
  if (second) calls.second++; else calls.check++;
  if (checkDelay) await new Promise((r) => setTimeout(r, checkDelay));
  if (checkFails) return new Response('{}', { status: 400 });
  const src = (second ? secondPaper : null) ?? checkPaper ?? paper;
  const truong = Object.fromEntries(Object.entries(src).map(([k, [v, q]]) => [k, { gia_tri: v, do_chac: 'cao', trich: q }]));
  const copy = second ? `<chu>${Object.values(src).map(([, q]) => q).filter(Boolean).join('\n')}</chu>\n` : '';
  return new Response(JSON.stringify({ content: [{ type: 'text', text: copy + JSON.stringify({ cac_hop_dong: [{ loai: 'hop_dong', truong }] }) }], usage: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { app } = require('../src/index');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { PrismaClient } = require('@prisma/client');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bcrypt = require('bcryptjs');

const db = new PrismaClient({ datasources: { db: { url } } });
const server = app.listen(0, '127.0.0.1');
const root = () => `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
const PASSWORD = `GT-${randomUUID().slice(0, 12)}`;
const results: Array<[string, boolean]> = [];
async function test(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push([name, true]); console.log(`✅ PASS: ${name}`); }
  catch (error: any) { results.push([name, false]); console.log(`❌ FAIL: ${name}\n   ${error?.stack || error}`); }
}
const parse = async (r: Response) => { const text = await r.text(); let json: any = null; try { json = JSON.parse(text); } catch { /* empty */ } return { status: r.status, json, text }; };
async function login(username: string) {
  const r = await parse(await fetch(root() + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: PASSWORD }) }));
  assert.equal(r.status, 200, `login ${username}: ${r.text}`);
  return r.json.token as string;
}
const call = async (token: string, method: string, p: string, body?: unknown) =>
  parse(await fetch(root() + p, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) }));
const KEY = process.env.CONTRACTS_ASSISTANT_KEY!;
const ask = async (method: string, p: string, body?: unknown, key = KEY) =>
  parse(await fetch(root() + '/assistant/contracts' + p, { method, headers: { 'content-type': 'application/json', 'x-assistant-key': key }, body: body === undefined ? undefined : JSON.stringify(body) }));
const jpeg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(300)]);
/** A tiny PDF with a text layer of these lines (ASCII), the way the reader test makes one. */
const textPdf = (lines: string[]) => {
  const stream = lines.map((l, i) => `BT /F1 10 Tf 40 ${760 - i * 14} Td (${l}) Tj ET`).join(' ');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const at: number[] = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
};
/** The same with Vietnamese lines: a Type0 font whose ToUnicode maps each 2-byte code to itself, so the text layer reads as written. */
const vnPdf = (lines: string[]) => {
  const hex = (s: string) => [...s].map((ch) => ch.codePointAt(0)!.toString(16).padStart(4, '0')).join('');
  const stream = lines.map((l, i) => `BT /F1 10 Tf 40 ${760 - i * 14} Td <${hex(l)}> Tj ET`).join('\n');
  const cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /U def 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <0000> <FFFF> <0000> endbfrange endcmap CMapName currentdict /CMap defineresource pop end end';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type0 /BaseFont /Arial /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 7 0 R >>',
    '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Arial /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 500 >>',
    `<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream`];
  let out = '%PDF-1.4\n';
  const at: number[] = [];
  objs.forEach((o, i) => { at.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'utf8');
};
/** A made-up sale contract as a text PDF; `value` false leaves the amount off the paper. */
const salePdf = (no: string, value = true) => vnPdf(['HỢP ĐỒNG MUA BÁN PHẾ LIỆU MẪU', `Số: ${no}`, 'Hôm nay, ngày 10 tháng 01 năm 2026', 'BÊN A: CÔNG TY TNHH BẢO LONG SCRAP',
  'BÊN B: CÔNG TY MẪU AN BÌNH THỬ', ...(value ? ['Tổng giá trị hợp đồng là 450.000.000 đồng.'] : []), 'Hợp đồng có hiệu lực kể từ 10/01/2026 đến hết 09/01/2027.']);
const form = (file: Buffer, name: string, fields: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  f.append('file', new Blob([file]), name);
  return f;
};
const upload = async (token: string, file: Buffer, name = 'hop-dong.jpg', id: string = randomUUID()) =>
  parse(await fetch(root() + '/contracts/files', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form(file, name, { id }) }));
const zaloUpload = async (file: Buffer, name = 'anh-zalo.jpg', senderName = 'Người gửi mẫu') =>
  parse(await fetch(root() + '/assistant/contracts', { method: 'POST', headers: { 'x-assistant-key': KEY }, body: form(file, name, { senderName }) }));
const systemRole = async (name: string) =>
  (await db.role.findFirst({ where: { name, organizationId: null, isSystem: true } })) ?? (await db.role.create({ data: { name, isSystem: true } }));
const vnDay = (n = 0) => new Date(Date.now() + 25200000 + n * 86400000).toISOString().slice(0, 10);
const until = async (ok: () => Promise<boolean>, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ok()) return; await new Promise((r) => setTimeout(r, 50)); } throw new Error('timed out'); };
/** A made-up contract: a lease ending in `endIn` days. */
const lease = (endIn: number, party = 'CÔNG TY MẪU AN BÌNH THỬ'): Record<string, F> => {
  const end = vnDay(endIn);
  const start = `${Number(end.slice(0, 4)) - 1}${end.slice(4)}`;
  const d = (s: string) => s.split('-').reverse().join('/');
  return {
    ten: ['HỢP ĐỒNG THUÊ KHO MẪU', 'HỢP ĐỒNG THUÊ KHO MẪU'], so_hd: ['07/HĐTK-MAU', 'Số: 07/HĐTK-MAU'], doi_tac: [party, `BÊN A: ${party}`],
    ngay_ky: [start, `ngày ${d(start)}`], ngay_hieu_luc: [start, `có hiệu lực kể từ ${d(start)} đến hết ${d(end)}`], ngay_ket_thuc: [end, `có hiệu lực kể từ ${d(start)} đến hết ${d(end)}`],
    thoi_han: [null, null], gia_tri: [120000000, 'Tổng giá trị hợp đồng là 120.000.000 đồng'],
  };
};

async function main() {
  await new Promise((r) => (server.listening ? r(null) : server.once('listening', r)));
  const tag = randomUUID().slice(0, 8);
  const hash = await bcrypt.hash(PASSWORD, 10);
  const roles = { sa: await systemRole('SUPER_ADMIN'), ad: await systemRole('ADMIN'), it: await systemRole('IT'), mgr: await systemRole('MANAGER'), acc: await systemRole('ACCOUNTANT'), e: await systemRole('EMPLOYEE'), vp: await systemRole('OFFICE') };
  const orgA = (await db.organization.create({ data: { name: `ct-a-${tag}` } })).id as string;
  const orgB = (await db.organization.create({ data: { name: `ct-b-${tag}` } })).id as string;
  // the assistant's organisation (the hub's)
  process.env.HUB_ORG_ID = orgA;
  const mk = (key: string, org: string, role: string, roleId: string) =>
    db.user.create({ data: { username: `${key}_${tag}`, password: hash, organizationId: org, role, roleId, fullName: `Người dùng ${key.toUpperCase()}` } });
  const users = {
    sa: await mk('sa', orgA, 'SUPER_ADMIN', roles.sa.id), ad: await mk('ad', orgA, 'ADMIN', roles.ad.id), it: await mk('it', orgA, 'IT', roles.it.id),
    mgr: await mk('mgr', orgA, 'MANAGER', roles.mgr.id), kt: await mk('kt', orgA, 'ACCOUNTANT', roles.acc.id), e1: await mk('e1', orgA, 'USER', roles.e.id),
    vp: await mk('vp', orgA, 'OFFICE', roles.vp.id), sab: await mk('sab', orgB, 'SUPER_ADMIN', roles.sa.id),
  };
  const t = Object.fromEntries(await Promise.all(Object.entries(users).map(async ([k, u]) => [k, await login(u.username)]))) as Record<keyof typeof users, string>;
  const events = async (id: string, kind: string) => ((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "ContractRecordEvent" WHERE "contractId"=$1 AND "kind"=$2`, id, kind)) as any[])[0].n as number;
  const row = async (id: string) => ((await db.$queryRawUnsafe(`SELECT "status","code","party","unsure","checkState","confirmed","reminded","ended",to_char("endDate",'YYYY-MM-DD') AS "endDate","fileKey" FROM "ContractRecord" WHERE "id"=$1`, id)) as any[])[0];
  const year = vnDay().slice(0, 4);

  await test('Quản trị cấp cao, Quản trị viên, IT và Quản lý mở được mục; Kế toán, nhân viên, văn phòng bị chặn 403', async () => {
    for (const k of ['sa', 'ad', 'it', 'mgr'] as const) assert.equal((await call(t[k], 'GET', '/contracts')).status, 200, k);
    for (const k of ['kt', 'e1', 'vp'] as const) assert.equal((await call(t[k], 'GET', '/contracts')).status, 403, k);
    assert.equal((await upload(t.kt, jpeg())).status, 403);
  });

  let draftId = '';
  await test('Thả một ảnh: tệp lưu riêng, máy điền các ô, chờ người kiểm (chưa có mã hồ sơ)', async () => {
    paper = lease(20);
    calls = { fast: 0, check: 0, second: 0 };
    const r = await upload(t.sa, jpeg());
    assert.equal(r.status, 201, r.text);
    const c = r.json.data;
    draftId = c.id;
    assert.equal(c.status, 'DRAFT');
    assert.equal(c.code, null);
    assert.equal(c.title, 'HỢP ĐỒNG THUÊ KHO MẪU');
    assert.equal(c.number, '07/HĐTK-MAU');
    assert.equal(c.endDate, vnDay(20));
    assert.equal(c.value, '120000000');
    // the paper gives both dates and no term: the term is worked out ("12 tháng") and is the one yellow field
    assert.deepEqual([c.unsure, c.term, c.termComputed], [['term'], '12 tháng', true]);
    assert.equal(c.uploadedByName, 'Người dùng SA');
    assert.ok(calls.fast >= 1);
    const key = (await row(draftId)).fileKey as string;
    assert.ok(key.startsWith(`${orgA}/${draftId}`));
    assert.ok(fs.existsSync(path.join(store, 'contracts', key)), 'file stored');
    await until(async () => (await row(draftId)).checkState === 'DONE');
    assert.equal(calls.check, 1);
  });

  await test('Cùng tệp thả lại, cùng mã gửi hai lần cùng lúc: chỉ một bản ghi', async () => {
    const b = jpeg();
    const id = randomUUID();
    const [x, y] = await Promise.all([upload(t.sa, b, 'a.jpg', id), upload(t.sa, b, 'a.jpg', id)]);
    assert.deepEqual([x.status, y.status].sort(), [200, 201]);
    assert.equal(x.json.data.id, y.json.data.id);
    const again = await upload(t.ad, b, 'lai.jpg');
    assert.equal(again.status, 200);
    assert.equal(again.json.already, true);
    assert.equal(again.json.data.id, id);
    const n = ((await db.$queryRawUnsafe(`SELECT COUNT(*)::int AS n FROM "ContractRecord" WHERE "id"=$1`, id)) as any[])[0].n;
    assert.equal(n, 1);
    await until(async () => (await row(id)).checkState === 'DONE');
    assert.equal((await call(t.sa, 'DELETE', `/contracts/${id}`)).status, 200);
  });

  await test('Chặn bịa: ô có giá trị mà không có chữ trích thì để trống và tô vàng; ngày, số tiền không khớp chữ trích thì tô vàng', async () => {
    paper = { ...lease(40), ngay_ket_thuc: ['2027-05-01', null], ngay_ky: ['2026-01-02', 'ngày 03/01/2026'], gia_tri: [999, 'Tổng giá trị hợp đồng là 120.000.000 đồng'] };
    checkDelay = 400;
    const r = await upload(t.sa, jpeg());
    assert.equal(r.status, 201, r.text);
    assert.equal(r.json.data.endDate, null);
    for (const f of ['endDate', 'signedDate', 'value']) assert.ok(r.json.data.unsure.includes(f), f);
    checkDelay = 0;
    await until(async () => (await row(r.json.data.id)).checkState === 'DONE');
    assert.equal((await call(t.sa, 'DELETE', `/contracts/${r.json.data.id}`)).status, 200);
  });

  await test('Hai lần đọc kỹ: kết quả là bản Sonnet; Opus đọc khác một dấu thì ô đó vàng, ô khớp và có trên giấy thì xanh; Lưu chờ kiểm xong', async () => {
    paper = lease(50);
    checkPaper = { ...lease(50), doi_tac: ['CÔNG TY MẪU KHÁC HẲN THỬ', 'BÊN A: CÔNG TY MẪU KHÁC HẲN THỬ'] };
    secondPaper = { ...checkPaper, doi_tac: ['CÔNG TY MẪU KHÁC HẲN THỨ', 'BÊN A: CÔNG TY MẪU KHÁC HẲN THỨ'] };
    checkDelay = 400;
    const r = await upload(t.ad, jpeg());
    assert.equal(r.json.data.party, 'CÔNG TY MẪU AN BÌNH THỬ', 'the fast reading pre-fills');
    assert.equal(r.json.data.checkState, 'PENDING');
    const early = await call(t.ad, 'POST', `/contracts/${r.json.data.id}/save`, { values: { title: 'A', party: 'B' } });
    assert.equal(early.status, 409);
    assert.equal(early.json.code, 'CHECKING');
    checkDelay = 0;
    await until(async () => (await row(r.json.data.id)).checkState === 'DONE');
    const after = (await call(t.ad, 'GET', `/contracts/${r.json.data.id}`)).json.data;
    assert.equal(after.party, 'CÔNG TY MẪU KHÁC HẲN THỬ');
    assert.deepEqual(after.unsure, ['party', 'term']);
    assert.ok(calls.second >= 1);
    assert.equal(uncached, 0, 'every reading sends its fixed rules with a cache marker');
    checkPaper = null;
    secondPaper = null;
    assert.equal((await call(t.ad, 'DELETE', `/contracts/${r.json.data.id}`)).status, 200);
  });

  await test('PDF có chữ: chỉ một lần đọc kỹ (Sonnet), không gọi lần đọc thứ hai; chữ trích vẫn so với chữ của PDF', async () => {
    paper = lease(65);
    calls = { fast: 0, check: 0, second: 0 };
    const lines = [`Ma tep ${randomUUID()}`, ...Array.from({ length: 12 }, (_, i) => `Dieu ${i + 1}: noi dung hop dong mau de kiem mot lan doc, khong co so lieu that.`)];
    const r = await upload(t.ad, textPdf(lines), 'hop-dong.pdf');
    assert.equal(r.status, 201, r.text);
    await until(async () => (await row(r.json.data.id)).checkState === 'DONE');
    assert.equal(calls.check, 1);
    assert.equal(calls.second, 0);
    // the made-up quotes are not in this PDF's words, so every filled field is yellow
    assert.ok((await row(r.json.data.id)).unsure.includes('party'));
    assert.equal(uncached, 0);
    assert.equal((await call(t.ad, 'DELETE', `/contracts/${r.json.data.id}`)).status, 200);
  });

  await test('Tiền đọc của tháng: mỗi lần đọc cộng vào; tới mức trần thì A không đọc nữa, B (máy, không gọi API) đọc ngay, mọi ô cần kiểm', async () => {
    const key = `contracts.readerSpendUsd.${vnDay().slice(0, 7)}`;
    const spent = async () => ((await db.$queryRawUnsafe(`SELECT "value" #>> '{}' AS "v" FROM "SystemSetting" WHERE "organizationId"=$1 AND "key"=$2`, orgA, key)) as any[])[0]?.v;
    assert.ok(Number(await spent()) > 0, 'the readings so far are counted');
    await db.$executeRawUnsafe(`UPDATE "SystemSetting" SET "value"=to_jsonb(5) WHERE "organizationId"=$1 AND "key"=$2`, orgA, key);
    calls = { fast: 0, check: 0, second: 0 };
    const r = await upload(t.sa, jpeg());
    assert.equal(r.status, 201, r.text);
    assert.deepEqual([r.json.data.readState, r.json.data.checkState], ['READ', 'DONE'], 'a draft at once, Lưu open');
    assert.match(r.json.data.note, /đọc bằng máy/);
    assert.ok(['title', 'party', 'endDate'].every((f) => r.json.data.unsure.includes(f)));
    assert.equal(calls.fast + calls.check + calls.second, 0);
    assert.equal((await call(t.sa, 'DELETE', `/contracts/${r.json.data.id}`)).status, 200);
    await db.$executeRawUnsafe(`DELETE FROM "SystemSetting" WHERE "organizationId"=$1 AND "key"=$2`, orgA, key);
  });

  let code1 = '';
  await test('Lưu: cấp mã HS-năm-0001, bấm hai lần chỉ lưu một lần; hai bản nháp lưu cùng lúc được hai mã khác nhau', async () => {
    const values = (await call(t.sa, 'GET', `/contracts/${draftId}`)).json.data;
    const v = Object.fromEntries(['title', 'number', 'party', 'signedDate', 'startDate', 'term', 'endDate', 'value'].map((f) => [f, values[f] ?? '']));
    const [a, b] = await Promise.all([call(t.sa, 'POST', `/contracts/${draftId}/save`, { values: v }), call(t.sa, 'POST', `/contracts/${draftId}/save`, { values: v })]);
    assert.equal(a.status, 200, a.text);
    assert.equal(b.status, 200, b.text);
    code1 = a.json.data.code;
    assert.equal(code1, `HS-${year}-0001`);
    assert.equal(b.json.data.code, code1);
    assert.equal(await events(draftId, 'SAVE'), 1);
    paper = lease(90, 'CÔNG TY MẪU HAI');
    const d1 = (await upload(t.it, jpeg())).json.data.id;
    paper = lease(120, 'CÔNG TY MẪU BA');
    const d2 = (await upload(t.mgr, jpeg())).json.data.id;
    const val = (party: string, end: number) => ({ title: 'HỢP ĐỒNG MẪU', party, endDate: vnDay(end) });
    const [s1, s2] = await Promise.all([call(t.it, 'POST', `/contracts/${d1}/save`, { values: val('CÔNG TY MẪU HAI', 90) }), call(t.mgr, 'POST', `/contracts/${d2}/save`, { values: val('CÔNG TY MẪU BA', 120) })]);
    assert.equal(s1.status, 200, s1.text);
    assert.equal(s2.status, 200, s2.text);
    assert.deepEqual([s1.json.data.code, s2.json.data.code].sort(), [`HS-${year}-0002`, `HS-${year}-0003`]);
    const list = (await call(t.mgr, 'GET', '/contracts')).json;
    assert.equal(list.data.length, 3);
    assert.equal(list.drafts.length, 0);
    await until(async () => (await row(d1)).checkState === 'DONE' && (await row(d2)).checkState === 'DONE');
  });

  await test('Lưu sai: thiếu tên hay đối tác, ngày sai, ngày kết thúc trước ngày hiệu lực đều bị chặn 400', async () => {
    paper = lease(60);
    const d = (await upload(t.sa, jpeg())).json.data.id;
    assert.equal((await call(t.sa, 'GET', '/contracts')).json.drafts.length, 1, 'the queue survives a reload');
    assert.equal((await call(t.sa, 'POST', `/contracts/${d}/save`, { values: { title: '', party: 'X' } })).status, 400);
    assert.equal((await call(t.sa, 'POST', `/contracts/${d}/save`, { values: { title: 'A', party: '' } })).status, 400);
    assert.equal((await call(t.sa, 'POST', `/contracts/${d}/save`, { values: { title: 'A', party: 'B', endDate: '31/02/2027' } })).status, 400);
    assert.equal((await call(t.sa, 'POST', `/contracts/${d}/save`, { values: { title: 'A', party: 'B', startDate: '2027-01-02', endDate: '2027-01-01' } })).status, 400);
    assert.equal((await row(d)).status, 'DRAFT');
    assert.equal((await call(t.ad, 'DELETE', `/contracts/${d}`)).status, 403, 'only whoever dropped it removes it');
    await until(async () => (await row(d)).checkState === 'DONE');
    const key = (await row(d)).fileKey;
    assert.equal((await call(t.sa, 'DELETE', `/contracts/${d}`)).status, 200);
    assert.ok(!fs.existsSync(path.join(store, 'contracts', key)), 'its file is gone too');
    assert.equal((await call(t.sa, 'DELETE', `/contracts/${draftId}`)).status, 409, 'a saved contract is never removed');
  });

  await test('Công ty khác không thấy, không xử lý, không lấy link tệp (404)', async () => {
    assert.equal((await call(t.sab, 'GET', `/contracts/${draftId}`)).status, 404);
    assert.equal((await call(t.sab, 'GET', `/contracts/${draftId}/file`)).status, 404);
    assert.equal((await call(t.sab, 'POST', `/contracts/${draftId}/handle`, { action: 'END' })).status, 404);
    assert.equal((await call(t.sab, 'POST', `/contracts/${draftId}/save`, { values: { title: 'A', party: 'B' } })).status, 404);
    assert.equal((await call(t.sab, 'GET', '/contracts')).json.data.length, 0);
  });

  await test('Link tệp: chỉ vai có quyền, hết hạn sau 1 giờ', async () => {
    const r = await call(t.mgr, 'GET', `/contracts/${draftId}/file`);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.data.expiresIn, 3600);
    assert.ok(r.json.data.url.includes('/contracts/'));
    assert.equal((await call(t.kt, 'GET', `/contracts/${draftId}/file`)).status, 403);
  });

  await test('Gia hạn phải nhập ngày kết thúc mới, sau ngày cũ; gửi hai lần chỉ ghi một lần', async () => {
    assert.equal((await call(t.ad, 'POST', `/contracts/${draftId}/handle`, { action: 'RENEW' })).status, 400);
    assert.equal((await call(t.ad, 'POST', `/contracts/${draftId}/handle`, { action: 'RENEW', endDate: vnDay(5) })).status, 400);
    assert.equal((await call(t.ad, 'POST', `/contracts/${draftId}/handle`, { action: 'NOPE' })).status, 400);
    const renew = { action: 'RENEW', endDate: vnDay(400).split('-').reverse().join('/') };
    const [a, b] = await Promise.all([call(t.ad, 'POST', `/contracts/${draftId}/handle`, renew), call(t.ad, 'POST', `/contracts/${draftId}/handle`, renew)]);
    assert.equal(a.status, 200, a.text);
    assert.equal(b.status, 200, b.text);
    assert.equal((await row(draftId)).endDate, vnDay(400));
    assert.equal(await events(draftId, 'RENEW'), 1);
    assert.ok(b.json.data.history.some((h: { text: string }) => /gia hạn/.test(h.text)), 'the answer carries the history with the new line');
    assert.equal((await call(t.kt, 'POST', `/contracts/${draftId}/handle`, { action: 'END' })).status, 403);
  });

  // ---- the assistant ----
  await test('Cổng trợ lý: không khoá, sai khoá đều 404; đúng khoá thấy hợp đồng đã lưu kèm link trang admin', async () => {
    assert.equal((await ask('GET', '/', undefined, 'sai-khoa-0123456789-0123456789-0123456789')).status, 404);
    assert.equal((await parse(await fetch(root() + '/assistant/contracts'))).status, 404);
    const r = await ask('GET', '/');
    assert.equal(r.status, 200, r.text);
    const c = r.json.data.find((x: any) => x.code === code1);
    assert.ok(c);
    assert.equal(c.link, `https://admin.baolongscrap.vn/contracts#${code1}`);
    assert.ok(r.json.data.every((x: any) => x.status === 'SAVED'));
  });

  // what a person does on the admin with a draft once checked: Lưu with the values as read
  const saveAsRead = async (token: string, id: string) => {
    const g = (await call(token, 'GET', `/contracts/${id}`)).json.data;
    const values = { title: g.title, number: g.number, party: g.party, signedDate: g.signedDate, startDate: g.startDate, term: g.term, endDate: g.endDate, value: g.value };
    return call(token, 'POST', `/contracts/${id}/save`, { values });
  };
  let zaloId = '';
  await test('Giấy gửi qua Zalo thành bản nháp, link thẳng tới bản nháp; ai trên admin cũng thấy và lưu được; cổng trợ lý không lưu, không xác nhận, không sửa, không xử lý', async () => {
    paper = { ...lease(30), ngay_ket_thuc: [null, null], thoi_han: [{ so: 12, don_vi: 'thang' }, 'Thời hạn hợp đồng là 12 tháng'] };
    const r = await zaloUpload(jpeg());
    assert.equal(r.status, 201, r.text);
    const c = r.json.data;
    zaloId = c.id;
    assert.deepEqual([c.status, c.code, c.confirmed, c.source, c.uploadedByName], ['DRAFT', null, false, 'ZALO', 'Người gửi mẫu (Zalo)']);
    assert.equal(c.link, `https://admin.baolongscrap.vn/contracts#nhap-${c.id}`);
    assert.equal(c.term, '12 tháng');
    assert.ok(c.unsure.includes('endDate'), 'end date worked out from the term is yellow');
    assert.ok(!(await ask('GET', '/')).json.data.some((x: any) => x.id === c.id), 'a draft is not a saved contract');
    for (const k of ['sa', 'ad', 'mgr'] as const) assert.ok((await call(t[k], 'GET', '/contracts')).json.drafts.some((d: any) => d.id === c.id), `${k} sees the Zalo draft`);
    assert.ok(!(await call(t.sab, 'GET', '/contracts')).json.drafts.some((d: any) => d.id === c.id), 'not another company');
    for (const p of ['confirm', 'fix', 'handle']) { const x = await ask('POST', `/${c.id}/${p}`, { field: 'endDate', value: '15/2/2027', action: 'END', senderName: 'Người gửi mẫu' }); assert.equal(x.status, 404, p + ' ' + x.status + ' ' + x.text); }
    assert.equal((await ask('DELETE', `/${c.id}`)).status, 404, 'the assistant deletes nothing');
    assert.equal((await ask('POST', `/${c.id}/save`, { values: { title: 'A', party: 'B' } })).status, 404);
    await until(async () => (await row(c.id)).checkState === 'DONE');
    assert.deepEqual([(await row(c.id)).status, await events(c.id, 'FIX'), await events(c.id, 'CONFIRM')], ['DRAFT', 0, 0]);
    // Lan opens the link and presses Lưu: the record code comes now
    const s = await saveAsRead(t.ad, c.id);
    assert.equal(s.status, 200, s.text);
    assert.match(s.json.data.code, new RegExp(`^HS-${year}-\\d{4}$`));
    const g = await ask('GET', `/${c.id}`);
    assert.equal(g.json.data.link, `https://admin.baolongscrap.vn/contracts#${s.json.data.code}`);
    assert.equal((await ask('GET', `/${c.id}/file`)).json.data.expiresIn, 3600);
    const h = g.json.data.history.map((e: any) => e.text);
    assert.ok(h.some((x: string) => x.includes('Người gửi mẫu (Zalo) gửi qua Zalo. Bản nháp chờ')) && h.some((x: string) => x.includes('Người dùng AD kiểm và lưu')), h.join(' | '));
  });

  await test('Gia hạn, sửa, kết thúc qua Zalo chỉ là đề xuất: hợp đồng không đổi tới khi người trên admin bấm Duyệt; Bỏ thì thôi; bấm hai lần, sai vai, khác công ty', async () => {
    const before = await row(zaloId);
    const renewTo = vnDay(500);
    // the request: nothing changes on the contract, the answer has the link to it
    const a = await ask('POST', `/${zaloId}/proposals`, { kind: 'RENEW', endDate: renewTo.split('-').reverse().join('/'), senderName: 'Người gửi mẫu', note: 'theo phụ lục 2' });
    assert.equal(a.status, 201, a.text);
    const pid = a.json.data.id;
    assert.deepEqual([a.json.data.state, a.json.data.kind, a.json.data.value, a.json.data.askedByName], ['PENDING', 'RENEW', renewTo, 'Người gửi mẫu (Zalo)']);
    assert.equal(a.json.data.link, `https://admin.baolongscrap.vn/contracts#de-xuat-${pid}`);
    assert.equal((await row(zaloId)).endDate, before.endDate);
    // the same ask again (another id), or the same id again: the one request
    const again = await ask('POST', `/${zaloId}/proposals`, { kind: 'RENEW', endDate: renewTo, senderName: 'Người gửi mẫu' });
    assert.deepEqual([again.status, again.json.data.id, again.json.already], [200, pid, true]);
    const same = await ask('POST', `/${zaloId}/proposals`, { id: pid, kind: 'RENEW', endDate: renewTo });
    assert.deepEqual([same.status, same.json.data.id], [200, pid]);
    // wrong asks are answered at once
    assert.equal((await ask('POST', `/${zaloId}/proposals`, { kind: 'RENEW', endDate: vnDay(-3) })).status, 400, 'a past date');
    assert.equal((await ask('POST', `/${zaloId}/proposals`, { kind: 'RENEW' })).status, 400, 'no date');
    assert.equal((await ask('POST', `/${zaloId}/proposals`, { kind: 'FIX', field: 'giaTri', value: '1' })).status, 400, 'no such field');
    assert.equal((await ask('POST', `/${zaloId}/proposals`, { kind: 'DELETE' })).status, 400);
    assert.equal((await ask('POST', `/${randomUUID()}/proposals`, { kind: 'END' })).status, 404);
    paper = lease(90, 'CÔNG TY MẪU NHÁP');
    const draft = (await upload(t.ad, jpeg())).json.data.id;
    assert.equal((await ask('POST', `/${draft}/proposals`, { kind: 'END' })).status, 404, 'a draft has no requests');
    // where it shows: the assistant's list and the contract, the admin's list
    assert.deepEqual((await ask('GET', '/proposals')).json.data.map((p: any) => p.id), [pid]);
    assert.deepEqual((await ask('GET', '/')).json.data.find((x: any) => x.id === zaloId).proposals.map((p: any) => p.id), [pid]);
    const adminList = (await call(t.mgr, 'GET', '/contracts')).json;
    assert.deepEqual(adminList.proposals.map((p: any) => [p.id, p.contractId, p.text]), [[pid, zaloId, `gia hạn đến ${renewTo.split('-').reverse().join('/')}`]]);
    assert.equal((await call(t.sab, 'GET', '/contracts')).json.proposals.length, 0, 'not another company');
    // only a signed-in person with the right role decides, in their company
    assert.equal((await call(t.kt, 'POST', `/contracts/proposals/${pid}/approve`)).status, 403);
    assert.equal((await call(t.e1, 'POST', `/contracts/proposals/${pid}/drop`)).status, 403);
    assert.equal((await call(t.sab, 'POST', `/contracts/proposals/${pid}/approve`)).status, 404);
    assert.equal((await ask('POST', `/proposals/${pid}/approve`)).status, 404, 'the assistant cannot approve');
    // Duyệt pressed twice at once: the change is made once, by the person
    const [x, y] = await Promise.all([call(t.ad, 'POST', `/contracts/proposals/${pid}/approve`), call(t.ad, 'POST', `/contracts/proposals/${pid}/approve`)]);
    assert.deepEqual([x.status, y.status], [200, 200], x.text + y.text);
    assert.deepEqual([x.json.changed, y.json.changed].sort(), [false, true]);
    assert.equal((await row(zaloId)).endDate, renewTo);
    assert.equal(await events(zaloId, 'RENEW'), 1);
    assert.deepEqual(x.json.data.proposals, []);
    assert.equal((await call(t.ad, 'POST', `/contracts/proposals/${pid}/drop`)).status, 409, 'approved: no Bỏ');
    // a correction dropped: the contract stays
    const f = await ask('POST', `/${zaloId}/proposals`, { kind: 'FIX', field: 'value', value: '130.000.000', senderName: 'Người gửi mẫu' });
    assert.equal(f.status, 201, f.text);
    const d1 = await call(t.sa, 'POST', `/contracts/proposals/${f.json.data.id}/drop`);
    assert.deepEqual([d1.status, d1.json.changed], [200, true], d1.text);
    assert.deepEqual([(await call(t.sa, 'POST', `/contracts/proposals/${f.json.data.id}/drop`)).json.changed, (await call(t.sa, 'POST', `/contracts/proposals/${f.json.data.id}/approve`)).status], [false, 409]);
    assert.equal(d1.json.data.value, '120000000');
    // a correction approved, then the end
    const f2 = (await ask('POST', `/${zaloId}/proposals`, { kind: 'FIX', field: 'party', value: 'CÔNG TY MẪU AN BÌNH THỬ MỚI', senderName: 'Người gửi mẫu' })).json.data.id;
    assert.equal((await call(t.it, 'POST', `/contracts/proposals/${f2}/approve`)).json.data.party, 'CÔNG TY MẪU AN BÌNH THỬ MỚI');
    // the same ask sent twice at the same moment (two Zalo messages): one request
    const [e1, e2] = await Promise.all([ask('POST', `/${zaloId}/proposals`, { kind: 'END', senderName: 'Người gửi mẫu' }), ask('POST', `/${zaloId}/proposals`, { kind: 'END', senderName: 'Người gửi mẫu' })]);
    assert.deepEqual([e1.json.data.id, [e1.status, e2.status].sort()], [e2.json.data.id, [200, 201]], e1.text + e2.text);
    const e = e1.json.data.id;
    assert.equal((await row(zaloId)).ended, false);
    const done = await call(t.ad, 'POST', `/contracts/proposals/${e}/approve`);
    assert.equal(done.json.data.ended, true);
    assert.equal((await ask('POST', `/${zaloId}/proposals`, { kind: 'END' })).status, 409, 'ended already');
    const h = done.json.data.history.map((l: any) => l.text);
    for (const want of ['Người gửi mẫu (Zalo) đề xuất gia hạn đến', '(theo phụ lục 2)', 'Người dùng AD duyệt đề xuất gia hạn', 'Người dùng SA bỏ đề xuất sửa giá trị thành 130.000.000 đ',
      'Người dùng IT duyệt đề xuất sửa đối tác', 'Người dùng AD duyệt đề xuất ghi kết thúc'])
      assert.ok(h.some((l: string) => l.includes(want)), `${want} | ${h.join(' | ')}`);
    assert.deepEqual((await ask('GET', '/proposals?state=ALL')).json.data.map((p: any) => p.state), ['APPROVED', 'DROPPED', 'APPROVED', 'APPROVED']);
    assert.equal((await call(t.ad, 'DELETE', `/contracts/${draft}`)).status, 200);
  });

  await test('Nhắc: ngày hết hạn và 2 sáng sau; đang tắt thì không ghi đã gửi; bật thì ghi một lần; xử lý xong thì thôi', async () => {
    paper = lease(0, 'CÔNG TY MẪU HẾT HẠN HÔM NAY');
    const id = (await zaloUpload(jpeg(), 'het-han.jpg')).json.data.id;
    await until(async () => (await row(id)).checkState === 'DONE');
    assert.equal((await saveAsRead(t.ad, id)).status, 200);
    const today = await ask('GET', `/reminders?day=${vnDay()}`);
    assert.equal(today.json.on, false);
    assert.equal(today.json.data.find((x: any) => x.id === id)?.n, 1);
    assert.ok(!today.json.data.some((x: any) => x.id === draftId), 'renewed one is not due');
    assert.equal((await ask('POST', `/${id}/reminded`, { n: 1, endDate: vnDay() })).status, 409, 'off: nothing recorded');
    process.env.CONTRACT_REMINDERS = 'on';
    const [x, y] = await Promise.all([ask('POST', `/${id}/reminded`, { n: 1, endDate: vnDay() }), ask('POST', `/${id}/reminded`, { n: 1, endDate: vnDay() })]);
    assert.equal(x.status, 200, x.text);
    assert.equal(y.status, 200, y.text);
    assert.equal(await events(id, 'REMIND'), 1);
    assert.ok(!(await ask('GET', `/reminders?day=${vnDay()}`)).json.data.some((r: any) => r.id === id), 'sent today: not listed again');
    assert.equal((await ask('GET', `/reminders?day=${vnDay(1)}`)).json.data.find((r: any) => r.id === id)?.n, 2);
    assert.equal((await ask('GET', `/reminders?day=${vnDay(2)}`)).json.data.find((r: any) => r.id === id)?.n, 3);
    assert.ok(!(await ask('GET', `/reminders?day=${vnDay(3)}`)).json.data.some((r: any) => r.id === id), 'three mornings only');
    const end = await call(t.ad, 'POST', `/contracts/${id}/handle`, { action: 'END' });
    assert.equal(end.json.data.ended, true);
    assert.ok(!(await ask('GET', `/reminders?day=${vnDay(1)}`)).json.data.some((r: any) => r.id === id), 'ended: no more reminders');
    assert.equal((await ask('POST', `/${id}/reminded`, { n: 2, endDate: vnDay() })).status, 409);
    delete process.env.CONTRACT_REMINDERS;
  });

  await test('Bộ đọc trên Host (Render không có khoá Claude): tệp chờ, Host lấy một lần bằng khoá Hub, gửi đọc nhanh rồi kiểm; API tự xét lại', async () => {
    const k = process.env.ANTHROPIC_API_KEY!;
    const a = process.env.CONTRACTS_ASSISTANT_KEY!;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.CONTRACTS_ASSISTANT_KEY;
    const HUB = (process.env.HUB_WRITE_TOKEN = 'khoa-hub-gia-lap-0123456789-abcdefghijklmnopq');
    const host = async (p: string, body: unknown = {}, key = HUB) =>
      parse(await fetch(root() + '/assistant/contracts/reader' + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(body) }));
    const draft = async (id: string) => (await call(t.ad, 'GET', '/contracts')).json.drafts.find((d: any) => d.id === id);
    // what the reader on the Host runs: the same reader code, its Claude calls answered by the fake service
    const reader = require('../src/services/contracts/reader');
    const records = require('../src/services/contracts/records');
    const onHost = async <T,>(fn: () => Promise<T>) => { process.env.ANTHROPIC_API_KEY = k; try { return await fn(); } finally { delete process.env.ANTHROPIC_API_KEY; } };
    try {
      calls = { fast: 0, check: 0, second: 0 };
      paper = lease(70, 'CÔNG TY MẪU HÀNG ĐỢI');
      checkPaper = null;
      const file = jpeg();
      const r = await upload(t.ad, file);
      assert.equal(r.status, 201, r.text);
      const id = r.json.data.id;
      assert.deepEqual([r.json.data.readState, r.json.data.checkState, r.json.data.title], ['READING', 'PENDING', '']);
      assert.equal(calls.fast + calls.check + calls.second, 0, 'the API calls no reading service');
      assert.equal((await host('/claim', {}, 'khoa-sai-0123456789-abcdefghijklmnopqrstuv')).status, 404);
      assert.equal((await ask('GET', '/', undefined, a)).status, 404, 'the unset assistant key opens nothing');
      assert.equal((await parse(await fetch(root() + '/assistant/contracts', { headers: { authorization: `Bearer ${HUB}` } }))).status, 200, 'the Hub key opens the assistant gate');
      const job = await host('/claim');
      assert.equal(job.status, 200, job.text);
      assert.deepEqual([job.json.data.id, job.json.data.type, job.json.data.once], [id, 'image/jpeg', false]);
      assert.ok(Buffer.from(job.json.data.file, 'base64').equals(file), 'the bytes stored');
      assert.equal((await host('/claim')).status, 204, 'handed out once: never read and paid twice');

      const fast = await onHost(() => reader.readFast(file, 'image/jpeg'));
      assert.equal((await host(`/${id}/fast`, { papers: 'không phải giấy' })).status, 400);
      assert.equal((await host(`/${id}/fast`, { papers: fast })).status, 200);
      let d = await draft(id);
      assert.deepEqual([d.party, d.readState, d.checkState], ['CÔNG TY MẪU HÀNG ĐỢI', 'READ', 'PENDING'], 'the fast reading shows, Lưu still waits');
      assert.equal((await host(`/${id}/fast`, { papers: fast })).status, 404, 'a second fast reading is not taken');
      assert.equal((await call(t.ad, 'POST', `/contracts/${id}/save`, { values: { title: 'A', party: 'B' } })).status, 409, 'Lưu waits for the check');

      // a value the Host sends without its words on the paper is dropped by the API's own rules
      const main = await onHost(() => reader.readCheck(file, 'image/jpeg'));
      const second = await onHost(() => reader.readSecond(file, 'image/jpeg'));
      const forged = JSON.parse(JSON.stringify(main));
      forged[0].truong.gia_tri = { gia_tri: 999000000, do_chac: 'cao', trich: null, tu_tinh: false };
      assert.equal((await host(`/${id}/check`, { main: forged, second: second.papers, text: second.text })).status, 200);
      d = await draft(id);
      assert.deepEqual([d.checkState, d.value, d.party], ['DONE', null, 'CÔNG TY MẪU HÀNG ĐỢI']);
      // both dates and no term on the paper: the API works the term out, yellow, marked so for "Trợ lý tự tính từ" (owner 30/12 23:29)
      assert.deepEqual([d.term, d.termComputed, d.unsure.includes('term'), d.endComputed], ['12 tháng', true, true, false]);
      assert.equal((await host(`/${id}/check`, { main, second: second.papers, text: second.text })).status, 404, 'checked once');
      assert.equal(calls.fast + calls.check + calls.second > 0, true);

      // a Host already waiting gets the upload at once, not at its next look a second later (owner 31/12 13:00, idea 6)
      const waiting = host('/claim?wait=5').then((x) => ({ x, at: Date.now() }));
      await new Promise((r) => setTimeout(r, 300));
      const c = await upload(t.ad, jpeg());
      const sent = Date.now();
      const got = await waiting;
      assert.equal(got.x.json.data.id, c.json.data.id);
      assert.ok(got.at - sent < 300, `claim answered ${got.at - sent} ms after the upload`);

      // at the Host's money cap: A does not read it, B (the machine) does at once, the reason shown, Lưu open
      const b = await upload(t.ad, jpeg());
      assert.equal((await host('/claim')).json.data.id, b.json.data.id);
      assert.equal((await host(`/${b.json.data.id}/check`, { failed: 'BUDGET' })).status, 200);
      d = await draft(b.json.data.id);
      assert.deepEqual([d.readState, d.checkState], ['READ', 'DONE']);
      assert.match(d.note, /đọc bằng máy/);
      records.resetA();
      for (const x of [id, b.json.data.id, c.json.data.id]) assert.equal((await call(t.ad, 'DELETE', `/contracts/${x}`)).status, 200);
    } finally {
      process.env.ANTHROPIC_API_KEY = k;
      process.env.CONTRACTS_ASSISTANT_KEY = a;
      delete process.env.HUB_WRITE_TOKEN;
    }
  });

  await test('A hỏng thì B (máy, 0 API) đọc ngay: A hết tiền trên Host (ngắt A 30 phút), A lỗi mạng trên máy chủ, A chậm quá hạn chờ; bản nháp vàng, có lịch sử', async () => {
    const k = process.env.ANTHROPIC_API_KEY!;
    const a = process.env.CONTRACTS_ASSISTANT_KEY!;
    const HUB = 'khoa-hub-gia-lap-0123456789-abcdefghijklmnopq';
    const host = async (p: string, body: unknown = {}, method = 'POST', key = HUB) =>
      parse(await fetch(root() + '/assistant/contracts/reader' + p, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: method === 'GET' ? undefined : JSON.stringify(body) }));
    const draft = async (id: string) => (await call(t.ad, 'GET', '/contracts')).json.drafts.find((d: any) => d.id === id);
    const by = async (id: string) => ((await db.$queryRawUnsafe(`SELECT "reading"->>'by' AS "b","reading"->>'why' AS "w" FROM "ContractRecord" WHERE "id"=$1`, id)) as any[])[0];
    const records = require('../src/services/contracts/records');
    const reader = require('../src/services/contracts/reader');
    const made: string[] = [];
    try {
      // 1. on the server with a key: the fast reading cannot reach A (network down): B reads it in the same request, no check follows
      calls = { fast: 0, check: 0, second: 0 };
      fastFails = 'network';
      const t0 = Date.now();
      const n = await upload(t.ad, jpeg());
      assert.equal(n.status, 201, n.text);
      made.push(n.json.data.id);
      assert.deepEqual([n.json.data.readState, n.json.data.checkState], ['READ', 'DONE']);
      assert.match(n.json.data.note, /đọc bằng máy/);
      assert.ok(Date.now() - t0 < 20_000);
      assert.deepEqual(await by(n.json.data.id), { b: 'B', w: 'ERROR' });
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(calls.check + calls.second, 0, 'A is not asked for the check of a file B read');

      // 2. on the Host: A out of money (400 credit balance). The Host tells the API, B fills the draft at once; A is off 30 minutes
      delete process.env.ANTHROPIC_API_KEY;
      delete process.env.CONTRACTS_ASSISTANT_KEY;
      process.env.HUB_WRITE_TOKEN = HUB;
      fastFails = 'credit';
      const c = await upload(t.ad, jpeg());
      made.push(c.json.data.id);
      assert.deepEqual([c.json.data.readState, c.json.data.checkState], ['READING', 'PENDING'], 'queued for A');
      assert.equal((await host('/claim')).json.data.id, c.json.data.id);
      process.env.ANTHROPIC_API_KEY = k;
      const e = await reader.readFast(jpeg(), 'image/jpeg').then(() => null, (x: unknown) => x);
      delete process.env.ANTHROPIC_API_KEY;
      assert.equal(reader.aDown(e), 'CREDIT', 'the Host sees A out of money');
      assert.equal(reader.aDown(Object.assign(new Error('x'), { name: 'TimeoutError' })), 'SLOW');
      assert.equal(reader.aDown(new Error('check 529')), 'SERVER');
      assert.equal(reader.aDown(new Error('reader 401')), 'AUTH');
      assert.equal(reader.aDown(new Error('reader 429')), 'BUSY');
      assert.equal((await host(`/${c.json.data.id}/check`, { failed: 'A_DOWN', why: 'CREDIT' })).status, 200);
      let d = await draft(c.json.data.id);
      assert.deepEqual([d.readState, d.checkState], ['READ', 'DONE']);
      assert.match(d.note, /đọc bằng máy/);
      assert.deepEqual(await by(c.json.data.id), { b: 'B', w: 'CREDIT' });
      assert.ok((await call(t.ad, 'GET', `/contracts/${c.json.data.id}`)).json.data.history.some((h: any) => /đọc bằng máy/.test(h.text)), 'the history says B read it');
      assert.equal((await host(`/${c.json.data.id}/fast`, { papers: [{ loai: 'hop_dong', truong: {} }] })).status, 404, "A's late reading is not taken");
      // A off: the next file is read by B in the upload itself, never queued for A
      const off = await upload(t.ad, jpeg());
      made.push(off.json.data.id);
      assert.deepEqual([off.json.data.readState, off.json.data.checkState], ['READ', 'DONE']);
      assert.equal((await host('/claim')).status, 204);
      assert.deepEqual(await by(off.json.data.id), { b: 'B', w: 'CREDIT' });
      // after the 30 minutes (a restart here), A is tried again
      records.resetA();
      fastFails = null;

      // 3. A slow: no reading 15 seconds after the upload (here the wait is shortened), B fills it; A's late results are not taken
      process.env.CONTRACT_A_WAIT_MS = '1000';
      const s0 = Date.now();
      const s = await upload(t.ad, jpeg());
      made.push(s.json.data.id);
      assert.equal(s.json.data.readState, 'READING');
      await until(async () => (await draft(s.json.data.id))?.readState === 'READ');
      assert.ok(Date.now() - s0 < 5000, `B after ${Date.now() - s0} ms`);
      assert.deepEqual(await by(s.json.data.id), { b: 'B', w: 'SLOW' });
      assert.equal((await host('/claim')).status, 204, 'nothing left for A');
      assert.equal((await host(`/${s.json.data.id}/check`, { main: [{ loai: 'hop_dong', truong: {} }], second: null, text: '' })).status, 404);

      // 3b. A's fast reading came (a PDF's rules need no call) but its check hangs: Lưu opens with every field yellow once the
      // check wait passes (15 s, shortened here), not after A's 90 s; the check coming in later is still taken, once
      process.env.CONTRACT_A_WAIT_MS = '60000';
      process.env.CONTRACT_CHECK_WAIT_MS = '1200';
      const late = await upload(t.ad, jpeg());
      made.push(late.json.data.id);
      assert.equal((await host('/claim')).json.data.id, late.json.data.id);
      process.env.ANTHROPIC_API_KEY = k;
      paper = lease(71, 'CÔNG TY MẪU KIỂM TRỄ');
      const lf = await reader.readFast(jpeg(), 'image/jpeg');
      const lm = await reader.readCheck(jpeg(), 'image/jpeg');
      delete process.env.ANTHROPIC_API_KEY;
      assert.equal((await host(`/${late.json.data.id}/fast`, { papers: lf })).status, 200);
      await until(async () => (await draft(late.json.data.id))?.checkState === 'FAILED');
      d = await draft(late.json.data.id);
      assert.equal(d.unsure.length, 8, 'every field yellow while A has not checked');
      assert.equal(await by(late.json.data.id).then((x: any) => x.b), null, 'A read it, not B');
      assert.equal((await host(`/${late.json.data.id}/check`, { main: lm, second: null, text: '' })).status, 200, "A's late check is taken");
      d = await draft(late.json.data.id);
      assert.deepEqual([d.checkState, d.party], ['DONE', 'CÔNG TY MẪU KIỂM TRỄ']);
      assert.equal((await host(`/${late.json.data.id}/check`, { main: lm, second: null, text: '' })).status, 404, 'once');
      delete process.env.CONTRACT_CHECK_WAIT_MS;

      // 4. the worker on the Host reads B's drafts again: listed with a file link, filled once, never a saved contract
      assert.equal((await host('/review', undefined, 'GET', 'khoa-sai-0123456789-abcdefghijklmnopqrstuv')).status, 404);
      const list = await host('/review', undefined, 'GET');
      assert.equal(list.status, 200, list.text);
      const mine = list.json.data.filter((x: any) => made.includes(x.id));
      assert.equal(mine.length, 4);
      assert.ok(mine.every((x: any) => x.readBy === 'B' && /^https?:/.test(x.url) && x.link.endsWith(`#nhap-${x.id}`) && x.due));
      const q = (v: string) => ({ gia_tri: v, do_chac: 'cao', trich: v });
      const papers = [{ loai: 'hop_dong', truong: { ten: q('HỢP ĐỒNG ĐỌC LẠI'), doi_tac: q('CÔNG TY MẪU ĐỌC LẠI'), ngay_ky: { gia_tri: '2026-06-06', do_chac: 'cao', trich: 'ngày 06/06/2026' } } }];
      assert.equal((await host(`/${s.json.data.id}/review`, { papers: 'sai' })).status, 400);
      assert.equal((await host(`/${s.json.data.id}/review`, { papers })).status, 200);
      d = await draft(s.json.data.id);
      assert.deepEqual([d.title, d.party, d.signedDate, d.checkState], ['HỢP ĐỒNG ĐỌC LẠI', 'CÔNG TY MẪU ĐỌC LẠI', '2026-06-06', 'DONE']);
      assert.ok(d.unsure.includes('title') && d.unsure.includes('party'), 'B read them otherwise: still yellow, a person checks');
      assert.equal((await host(`/${s.json.data.id}/review`, { papers })).status, 404, 'once');
      assert.ok(!(await host('/review', undefined, 'GET')).json.data.some((x: any) => x.id === s.json.data.id));
      // saved by a person: the worker cannot change it
      const v = { title: 'HỢP ĐỒNG ĐÃ LƯU', party: 'CÔNG TY ĐÃ LƯU', number: `B-${randomUUID().slice(0, 6)}`, signedDate: '', startDate: '', term: '', endDate: '', value: '' };
      assert.equal((await call(t.ad, 'POST', `/contracts/${c.json.data.id}/save`, { values: v })).status, 200);
      assert.equal((await host(`/${c.json.data.id}/review`, { papers })).status, 404);
      assert.equal((await call(t.ad, 'GET', `/contracts/${c.json.data.id}`)).json.data.title, 'HỢP ĐỒNG ĐÃ LƯU');
    } finally {
      fastFails = null;
      records.resetA();
      delete process.env.CONTRACT_A_WAIT_MS;
      delete process.env.CONTRACT_CHECK_WAIT_MS;
      delete process.env.HUB_WRITE_TOKEN;
      process.env.ANTHROPIC_API_KEY = k;
      process.env.CONTRACTS_ASSISTANT_KEY = a;
      for (const x of made) await call(t.ad, 'DELETE', `/contracts/${x}`);
    }
  });

  await test('B đọc trước (chủ 02/01/2027 16:43): đủ ô bắt buộc thì không gọi A; thiếu giá trị thì gọi A; Đọc lại bằng AI một lần, trên máy chủ và trên Host', async () => {
    const k = process.env.ANTHROPIC_API_KEY!;
    const a = process.env.CONTRACTS_ASSISTANT_KEY!;
    const HUB = 'khoa-hub-gia-lap-0123456789-abcdefghijklmnopq';
    const host = async (p: string, body: unknown = {}) =>
      parse(await fetch(root() + '/assistant/contracts/reader' + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${HUB}` }, body: JSON.stringify(body) }));
    const draft = async (id: string) => (await call(t.ad, 'GET', '/contracts')).json.drafts.find((d: any) => d.id === id);
    const by = async (id: string) => ((await db.$queryRawUnsafe(`SELECT "reading"->>'by' AS "b","reading"->>'why' AS "w" FROM "ContractRecord" WHERE "id"=$1`, id)) as any[])[0];
    const made: string[] = [];
    const no = () => `B5-${randomUUID().slice(0, 6)}/HĐMB`;
    try {
      // 1. every needed field on the paper: B alone, no call to A, in well under 20 s
      calls = { fast: 0, check: 0, second: 0 };
      const t0 = Date.now();
      const f = await upload(t.ad, salePdf(no()), 'mua-ban.pdf');
      assert.equal(f.status, 201, f.text);
      made.push(f.json.data.id);
      assert.ok(Date.now() - t0 < 20_000);
      const x = f.json.data;
      assert.deepEqual([x.readState, x.checkState, x.party, x.value, x.signedDate, x.endDate, x.canAskA], ['READ', 'DONE', 'CÔNG TY MẪU AN BÌNH THỬ', '450000000', '2026-01-10', '2027-01-09', true]);
      assert.match(x.note, /đọc bằng máy/);
      assert.ok(x.unsure.length > 0, 'fields B read are yellow');
      assert.deepEqual(await by(x.id), { b: 'B', w: 'FIRST' });
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(calls.fast + calls.check + calls.second, 0, 'A is not called');

      // 2. the amount is not on the paper: A is asked, as before
      paper = lease(40, 'CÔNG TY MẪU THIẾU GIÁ TRỊ');
      const m = await upload(t.ad, salePdf(no(), false), 'thieu-gia-tri.pdf');
      made.push(m.json.data.id);
      assert.ok(calls.fast >= 1, 'A read it');
      assert.equal(m.json.data.party, 'CÔNG TY MẪU THIẾU GIÁ TRỊ');
      assert.equal(m.json.data.canAskA, false);
      assert.equal((await by(m.json.data.id)).b, null);

      // 3. Đọc lại bằng AI on B's draft: A reads it in the background, once; a double press makes one reading; rights as the page's
      assert.equal((await call(t.kt, 'POST', `/contracts/${x.id}/ask-a`)).status, 403);
      assert.equal((await call(t.sab, 'POST', `/contracts/${x.id}/ask-a`)).status, 404);
      calls = { fast: 0, check: 0, second: 0 };
      const two = await Promise.all([call(t.ad, 'POST', `/contracts/${x.id}/ask-a`), call(t.sa, 'POST', `/contracts/${x.id}/ask-a`)]);
      assert.deepEqual(two.map((r) => r.status).sort(), [200, 409]);
      await until(async () => (await draft(x.id))?.checkState === 'DONE');
      const d = await draft(x.id);
      assert.equal(d.party, 'CÔNG TY MẪU THIẾU GIÁ TRỊ', "A's reading fills the draft");
      assert.equal(d.canAskA, false);
      assert.equal(calls.check, 1);
      assert.ok((await call(t.ad, 'GET', `/contracts/${x.id}`)).json.data.history.some((h: any) => /Đọc lại bằng AI/.test(h.text)));
      assert.equal((await call(t.ad, 'POST', `/contracts/${x.id}/ask-a`)).status, 409, 'once per file');

      // 4. on the Host: B's draft, then Đọc lại bằng AI queues it for the reader; A down there, B takes it again, the button stays gone
      delete process.env.ANTHROPIC_API_KEY;
      delete process.env.CONTRACTS_ASSISTANT_KEY;
      process.env.HUB_WRITE_TOKEN = HUB;
      const h = await upload(t.ad, salePdf(no()), 'tren-host.pdf');
      made.push(h.json.data.id);
      assert.deepEqual([h.json.data.checkState, h.json.data.canAskA], ['DONE', true]);
      assert.equal((await host('/claim')).status, 204, 'nothing for A');
      const q = await call(t.ad, 'POST', `/contracts/${h.json.data.id}/ask-a`);
      assert.equal(q.status, 200, q.text);
      assert.deepEqual([q.json.data.readState, q.json.data.checkState, q.json.data.party], ['READING', 'PENDING', 'CÔNG TY MẪU AN BÌNH THỬ']);
      assert.equal((await host('/claim')).json.data.id, h.json.data.id);
      assert.equal((await host(`/${h.json.data.id}/check`, { failed: 'A_DOWN', why: 'NETWORK' })).status, 200);
      const e = await draft(h.json.data.id);
      assert.deepEqual([e.readState, e.checkState, e.canAskA], ['READ', 'DONE', false]);
      assert.deepEqual(await by(h.json.data.id), { b: 'B', w: 'NETWORK' });
    } finally {
      delete process.env.HUB_WRITE_TOKEN;
      process.env.ANTHROPIC_API_KEY = k;
      process.env.CONTRACTS_ASSISTANT_KEY = a;
      for (const id of made) await call(t.ad, 'DELETE', `/contracts/${id}`);
    }
  });

  await test('Máy đọc chưa bật: tệp vẫn lưu, các ô trống để người nhập, ghi rõ lý do', async () => {
    const k = process.env.ANTHROPIC_API_KEY;
    const a = process.env.CONTRACTS_ASSISTANT_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.CONTRACTS_ASSISTANT_KEY; // and no Host to read it
    calls = { fast: 0, check: 0, second: 0 };
    const r = await upload(t.sa, jpeg());
    process.env.ANTHROPIC_API_KEY = k;
    process.env.CONTRACTS_ASSISTANT_KEY = a;
    assert.equal(r.status, 201, r.text);
    assert.equal(r.json.data.readState, 'OFF');
    assert.equal(r.json.data.title, '');
    assert.match(r.json.data.note, /chưa bật/);
    assert.equal(calls.fast + calls.check, 0);
    assert.equal((await call(t.sa, 'DELETE', `/contracts/${r.json.data.id}`)).status, 200);
  });

  await test('Ràng buộc trong cơ sở dữ liệu: mã sai dạng, đã lưu mà không mã, giá trị âm, mã trùng đều bị từ chối', async () => {
    const bad = (sql: string) => assert.rejects(db.$executeRawUnsafe(sql, draftId));
    await bad(`UPDATE "ContractRecord" SET "code"='HS-26-1' WHERE "id"=$1`);
    await bad(`UPDATE "ContractRecord" SET "code"=NULL WHERE "id"=$1`);
    await bad(`UPDATE "ContractRecord" SET "value"=-5 WHERE "id"=$1`);
    await bad(`UPDATE "ContractRecord" SET "reminded"=4 WHERE "id"=$1`);
    const other = (await db.$queryRawUnsafe(`SELECT "id" FROM "ContractRecord" WHERE "organizationId"=$1 AND "code" IS NOT NULL AND "id"<>$2 LIMIT 1`, orgA, draftId)) as any[];
    await assert.rejects(db.$executeRawUnsafe(`UPDATE "ContractRecord" SET "code"=$1 WHERE "id"=$2`, code1, other[0].id));
  });

  await test('Lần đọc kỹ không về được: mọi ô vàng, Lưu mở lại', async () => {
    // last: saving it takes a record code the tests above count
    paper = lease(55);
    checkFails = true;
    const r = await upload(t.ad, jpeg());
    await until(async () => (await row(r.json.data.id)).checkState === 'FAILED');
    checkFails = false;
    const after = (await call(t.ad, 'GET', `/contracts/${r.json.data.id}`)).json.data;
    assert.deepEqual([...after.unsure].sort(), ['endDate', 'number', 'party', 'signedDate', 'startDate', 'term', 'title', 'value']);
    const v = { title: after.title, number: after.number, party: after.party, signedDate: after.signedDate, startDate: after.startDate, term: after.term, endDate: after.endDate, value: after.value };
    assert.equal((await call(t.ad, 'POST', `/contracts/${r.json.data.id}/save`, { values: v })).status, 200);
  });

  await test('Máy chủ khởi động lại giữa lúc kiểm: tệp nhận trước đó mở ngay cho người kiểm, không chờ 5 phút', async () => {
    const r = await upload(t.ad, jpeg());
    const id = r.json.data.id;
    await until(async () => (await row(id)).checkState !== 'PENDING');
    // as if the file came in a second before this API process started and its check died with the old process
    await db.$executeRawUnsafe(`UPDATE "ContractRecord" SET "checkState"='PENDING',"createdAt"=$1 WHERE "id"=$2`, new Date(STARTED - 1000), id);
    const after = (await call(t.ad, 'GET', `/contracts/${id}`)).json.data;
    assert.equal(after.checkState, 'FAILED');
    assert.equal((await call(t.ad, 'DELETE', `/contracts/${id}`)).status, 200);
  });

  let codeA = '';
  let twinId = '';
  await test('Trùng: cùng số, đối tác và ngày ký với hợp đồng đã lưu thì báo trùng, không lưu bản thứ hai; lịch sử ghi ô người sửa', async () => {
    paper = lease(70);
    const a = (await upload(t.sa, jpeg())).json.data.id;
    twinId = a;
    await until(async () => (await row(a)).checkState === 'DONE');
    const got = (await call(t.sa, 'GET', `/contracts/${a}`)).json.data;
    const v = { title: got.title, number: got.number, party: got.party, signedDate: got.signedDate, startDate: got.startDate, term: got.term, endDate: got.endDate, value: '125000000' };
    const s = await call(t.sa, 'POST', `/contracts/${a}/save`, { values: v });
    assert.equal(s.status, 200, s.text);
    codeA = s.json.data.code;
    const h = (await call(t.sa, 'GET', `/contracts/${a}`)).json.data.history.map((e: any) => e.text);
    assert.ok(h.some((x: string) => x.includes(`mã ${codeA}. Sửa so với trợ lý đọc: giá trị 120.000.000 đ thành 125.000.000 đ.`)), h.join(' | '));
    const edits = ((await db.$queryRawUnsafe(`SELECT "reading"->'edits' AS "e" FROM "ContractRecord" WHERE "id"=$1`, a)) as any[])[0].e;
    assert.deepEqual(edits.map((e: any) => [e.field, e.before, e.after, e.by, e.draft]), [['value', '120000000', '125000000', 'Người dùng SA', true]]);
    // another file of the same paper: the draft says where it already is, and saving it is refused
    const b = (await upload(t.ad, jpeg())).json.data.id;
    await until(async () => (await row(b)).checkState === 'DONE');
    assert.ok(String((await call(t.ad, 'GET', `/contracts/${b}`)).json.data.note).includes(codeA));
    const dup = await call(t.ad, 'POST', `/contracts/${b}/save`, { values: { ...v, value: '120000000' } });
    assert.equal(dup.status, 409, dup.text);
    assert.equal(dup.json.code, 'DUPLICATE');
    assert.equal(dup.json.twin, codeA);
    assert.equal((await row(b)).status, 'DRAFT');
    assert.equal((await call(t.ad, 'DELETE', `/contracts/${b}`)).status, 200);
  });

  await test('Trùng qua Zalo: giấy gửi lại không thành bản mới; hỏi mã cũ thì trợ lý nhận hợp đồng đã có (sameAs)', async () => {
    checkDelay = 400;
    const z = await zaloUpload(jpeg(), 'gui-lai.jpg');
    assert.equal(z.status, 201, z.text);
    const zid = z.json.data.id;
    const key = (await row(zid)).fileKey as string;
    checkDelay = 0;
    await until(async () => !(await row(zid)));
    assert.ok(!fs.existsSync(path.join(store, 'contracts', key)), 'its file is gone too');
    const g = await ask('GET', `/${zid}`);
    assert.equal(g.status, 200, g.text);
    assert.equal(g.json.data.code, codeA);
    assert.equal(g.json.data.sameAs, zid);
    assert.ok(g.json.data.history.some((e: any) => e.text.includes('Trùng hợp đồng đã có')));
    assert.equal(await events(twinId, 'CHECK'), 1);
    assert.equal((await ask('GET', `/${randomUUID()}`)).status, 404);
  });
}

main()
  .catch((error) => { results.push(['main', false]); console.log('❌ FAIL: main', error); })
  .finally(async () => {
    await new Promise((r) => setTimeout(r, 300));
    server.close();
    await db.$disconnect();
    fs.rmSync(store, { recursive: true, force: true });
    const failed = results.filter(([, ok]) => !ok).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  });
