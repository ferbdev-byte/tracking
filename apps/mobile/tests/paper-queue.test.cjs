// B252b (order: "Mat mang thi xep hang doi, co mang tu gui"): api/papers.ts with a fake server. What each answer does to a
// paper: read, an older server without /papers (404: the pages go into the old paper inbox), not read (the pages are with
// kế toán already), no network, signed out, too many sends, a busy server, a refusal; and the queue of papers kept on the
// phone: copied out of the camera's cache, sent once, only under the login that scanned them. Fake ids and pictures only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
process.env.EXPO_PUBLIC_API_URL = 'http://api.test';

const store = {};
const disk = [];
const inbox = [];
const posts = [];
let answer = () => ({ data: {} }); // (url, body) => the server's answer, or throws
const err = (status, data = {}) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });
const original = Module._load;
Module._load = function (id, parent, main) {
  if (id === 'axios') return { __esModule: true, default: {
    post: async (url, body, cfg) => { posts.push({ url, id: body?.get ? body.get('id') : undefined, body, cfg }); return answer(url, body); },
    get: async (url, cfg) => answer(url, cfg),
  } };
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async (k) => store[k] ?? null, setItem: async (k, v) => { store[k] = v; } } };
  if (id === '../services/TokenStorage') return { getAuthToken: async () => 'token' };
  if (id === './accountingEntry') return { saveToInbox: async (uri) => { inbox.push(uri); return { id: `f-${inbox.length}`, already: false }; } };
  if (id === 'expo-file-system/legacy') return { documentDirectory: 'file:///docs/', makeDirectoryAsync: async () => {}, copyAsync: async ({ from, to }) => { disk.push(['copy', from, to]); }, deleteAsync: async (uri) => { disk.push(['delete', uri]); } };
  return original.call(this, id, parent, main);
};
global.FormData = class { constructor() { this.m = []; } append(k, v) { this.m.push([k, v]); } get(k) { return (this.m.find(([x]) => x === k) || [])[1]; } };
const papers = require('../src/api/papers.ts'); // the fakes stay: papers.ts asks for expo-file-system only when it keeps a paper
const reset = () => { disk.length = 0; inbox.length = 0; posts.length = 0; };
const kept = () => JSON.parse(store.papers_kept_v1 || '[]');
const signIn = (id) => { store.user = JSON.stringify({ id, role: 'OFFICE' }); };

(async () => {
  // 1. one paper to the machine
  answer = () => ({ data: { id: 'p1', status: 'READ', kind: 'INVOICE', pages: ['/api/v1/accounting/files/f1'], fields: {}, unsure: ['amount'] } });
  let p = await papers.sendPaper('p1', ['file:///cache/a.jpg', 'file:///cache/b.jpg']);
  assert.deepEqual(p.pages, ['file:///cache/a.jpg', 'file:///cache/b.jpg'], 'checked beside the pictures just taken, not the stored files');
  assert.equal(posts[0].url, 'http://api.test/api/v1/papers');
  assert.equal(posts[0].id, 'p1', 'the id made at the scan goes with the pages, so a second send is the same paper');
  assert.equal(posts[0].body.m.filter(([k]) => k === 'pages').length, 2, 'every page');
  reset();
  answer = () => { throw err(404); };
  assert.equal(await papers.deliverPaper('p2', ['file:///cache/c.jpg', 'file:///cache/d.jpg']), null, 'an older server: nothing was read');
  assert.deepEqual(inbox, ['file:///cache/c.jpg', 'file:///cache/d.jpg'], 'and each page went into the old paper inbox');
  reset();
  answer = () => { throw err(502, { code: 'NOT_READ', error: 'Máy chưa đọc được giấy này. Ảnh đã vào hộp giấy tờ, kế toán sẽ xem.' }); };
  await assert.rejects(papers.deliverPaper('p3', ['file:///cache/e.jpg']), (e) => papers.notRead(e));
  assert.deepEqual(inbox, [], 'only a 404 goes the old way; the new server keeps the pages itself');
  assert.ok(!papers.notRead(err(502)) && !papers.notRead(new Error('Network Error')), 'NOT_READ only when the server says so');
  console.log('✓ 1. sendPaper keeps the local pages; a 404 sends the pages to the old inbox; NOT_READ is the server\'s word');

  // 2. kế toán's list and the save
  answer = () => ({ data: { data: [{ id: 'p4', pages: ['/api/v1/accounting/files/f4', 'file:///own.jpg'], unsure: [] }] } });
  assert.deepEqual((await papers.listPapers())[0].pages, ['http://api.test/api/v1/accounting/files/f4', 'file:///own.jpg'], 'server pages get the full address');
  answer = () => ({ data: { error: 'x' } });
  assert.deepEqual(await papers.listPapers(), [], 'no list: nothing to show');
  reset();
  answer = () => ({ data: { id: 'p5', status: 'SAVED' } });
  await papers.confirmPaper({ id: 'p5', kind: 'INVOICE', fields: { amount: '1.250.000 đ' }, unsure: [], match: { lineId: 'line-1', text: '09:12' } });
  assert.equal(posts[0].url, 'http://api.test/api/v1/papers/p5/confirm');
  assert.deepEqual(posts[0].body, { kind: 'INVOICE', fields: { amount: '1.250.000 đ' }, lineId: 'line-1' }, 'the ACB line kế toán saw goes with the save');
  reset();
  await papers.confirmPaper({ id: 'p6', kind: 'MINUTES', fields: {}, unsure: [] });
  assert.equal(posts[0].body.lineId, undefined, 'no line shown, none sent');
  console.log('✓ 2. listPapers gives full page addresses; confirmPaper sends the line kế toán saw, and only that');

  // 3. no network: the paper waits on the phone, copied out of the cache, under the login that scanned it
  reset(); signIn('u1');
  await papers.keepPaper({ id: 'k1', pages: ['file:///cache/k1a.jpg', 'file:///cache/k1b.jpg'] });
  assert.deepEqual(kept(), [{ id: 'k1', pages: ['file:///docs/giay-to-cho-gui/k1-1.jpg', 'file:///docs/giay-to-cho-gui/k1-2.jpg'], userId: 'u1' }]);
  assert.deepEqual(disk.filter(([op]) => op === 'delete').map(([, u]) => u), ['file:///cache/k1a.jpg', 'file:///cache/k1b.jpg'], 'the cache copies are deleted');
  reset();
  await papers.keepPaper({ id: 'k1', pages: kept()[0].pages });
  assert.equal(disk.filter(([op]) => op === 'copy').length, 0, 'kept again from its own copies: nothing copied onto itself');
  assert.equal(disk.filter(([op]) => op === 'delete').length, 0, 'and its own copies are not deleted');
  assert.equal(kept().length, 1, 'the same paper is kept once');
  signIn('u2'); reset();
  answer = () => ({ data: { id: 'k1' } });
  assert.equal(await papers.sendKeptPapers(), 0, 'another login on the same phone does not send it');
  assert.equal(posts.length, 0);
  signIn('u1');
  assert.equal(await papers.sendKeptPapers(), 1, 'its own login sends it');
  assert.deepEqual(posts.map((x) => x.id), ['k1']);
  assert.deepEqual(kept(), []);
  assert.deepEqual(disk.filter(([op]) => op === 'delete').map(([, u]) => u), ['file:///docs/giay-to-cho-gui/k1-1.jpg', 'file:///docs/giay-to-cho-gui/k1-2.jpg'], 'the kept copies go once the server has them');
  console.log('✓ 3. a kept paper lives in the app folder, is sent once, and only under the login that scanned it');

  // 4. what each answer does to the queue
  const queue = async (ids, byId) => {
    reset(); store.papers_kept_v1 = JSON.stringify(ids.map((id) => ({ id, pages: [`file:///docs/giay-to-cho-gui/${id}-1.jpg`], userId: 'u1' })));
    answer = (url, body) => { const id = body?.get ? body.get('id') : null; const a = byId[id]; if (a instanceof Error) throw a; return { data: { id, ...(a || {}) } }; };
    return papers.sendKeptPapers();
  };
  let sent = await queue(['a', 'b', 'c'], { a: err(502, { code: 'NOT_READ', error: 'Máy chưa đọc được giấy này.' }), b: err(403, { error: 'Chỉ văn phòng và kế toán gửi giấy tờ.' }) });
  assert.equal(sent, 2, 'not read counts as sent: its pages are in the inbox');
  assert.deepEqual(kept().map((k) => k.id), ['b'], 'a refused paper stays on the phone, the others still go');
  assert.ok(!disk.some(([, u]) => u === 'file:///docs/giay-to-cho-gui/b-1.jpg'), 'and its picture is not deleted');
  for (const [why, e] of [['no network', new Error('Network Error')], ['signed out', err(401)], ['too many sends', err(429)], ['a busy server', err(503)]]) {
    sent = await queue(['a', 'b'], { a: e });
    assert.equal(sent, 0, `${why}: stop`);
    assert.deepEqual(posts.map((x) => x.id), ['a'], `${why}: the next paper waits for the next time`);
    assert.deepEqual(kept().map((k) => k.id), ['a', 'b'], `${why}: nothing lost`);
  }
  sent = await queue(['a'], { a: err(404) });
  assert.equal(sent, 1, 'an older server took it through the old inbox');
  assert.deepEqual(inbox, ['file:///docs/giay-to-cho-gui/a-1.jpg']);
  reset(); store.papers_kept_v1 = JSON.stringify([{ id: 'old', pages: ['file:///docs/old.jpg'] }]);
  answer = () => ({ data: { id: 'old' } });
  assert.equal(await papers.sendKeptPapers(), 1, 'a paper kept before the login was noted still goes');
  console.log('✓ 4. NOT_READ and a 404 count as sent; no network, 401, 429 and 5xx stop the run; a refusal stays kept');

  // 5. one run at a time, and a paper kept during a run is not lost
  reset(); store.papers_kept_v1 = JSON.stringify([{ id: 'r1', pages: ['file:///docs/r1.jpg'], userId: 'u1' }]);
  let release;
  const gate = new Promise((done) => { release = done; });
  answer = async () => { await gate; return { data: { id: 'r1' } }; };
  const first = papers.sendKeptPapers();
  const second = papers.sendKeptPapers();
  assert.equal(first, second, 'a second call while one runs waits for the same run');
  await new Promise((done) => setTimeout(done, 0));
  await papers.keepPaper({ id: 'r2', pages: ['file:///cache/r2.jpg'] });
  release();
  assert.equal(await first, 1);
  assert.deepEqual(posts.map((x) => x.id), ['r1'], 'sent once');
  assert.deepEqual(kept().map((k) => k.id), ['r2'], 'the paper kept during the run waits for the next one');
  console.log('✓ 5. one run at a time; a paper kept during a run stays in the queue');

  console.log('\nPASS paper-queue: each server answer, and the papers kept on the phone without a network');
})().catch((e) => { console.error(e); process.exit(1); });
