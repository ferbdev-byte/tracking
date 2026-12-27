// What the phone says when a server part is missing or says no: an older server without /papers (B252b: the pages go to the
// old paper inbox instead), a paper the machine could not read, no advance request routes. And the scanner wrapper of Chụp
// giấy tờ: B240e's ML Kit scanner runs only on a phone, so its wrapper is checked here; the scanner itself is tried on a
// phone after the deploy.
// The screens' own callbacks run in a vm with fake calls (like ui-gon's backHome), so the real code is what is checked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const Module = require('node:module');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const src = (f) => path.join(__dirname, '../src', f);
const read = (f) => fs.readFileSync(src(f), 'utf8');

let scanned = null;
const shrunk = [];
const DOCUMENT_PHOTO = { maxEdge: 1280, quality: 0.6 };
const original = Module._load;
Module._load = function (id, parent, main) {
  if (id === '../utils/documentScan') return { scanDocuments: async () => scanned };
  if (id === '../utils/checkinPhoto' || id === './checkinPhoto') return { DOCUMENT_PHOTO, shrinkCheckinPhoto: async (p, o) => { shrunk.push([p.uri, o]); return `${p.uri}-small`; } };
  if (id === 'expo-image-picker') return {};
  return original.call(this, id, parent, main);
};
const { scanPaper } = require(src('services/paperScanner.ts'));
const { sendError } = require(src('utils/receiptPhoto.ts'));
Module._load = original;

// a screen's useCallback / useEffect body, run with fake calls
const grab = (file, re, what) => { const m = read(file).match(re); assert.ok(m, `${file} keeps ${what}`); return ts.transpile(m[0]); };
const err = (status, data = {}) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });
const plain = (v) => JSON.parse(JSON.stringify(v));

(async () => {
  // 1. the scanner wrapper: nothing taken and the scanner's own reason pass through; every page shrinks to the receipt size
  scanned = null;
  assert.equal(await scanPaper(), null, 'the scanner was closed: nothing to send');
  scanned = { error: 'Cần cài app mới để dùng máy quét giấy.' };
  assert.deepEqual(await scanPaper(), scanned, "the scanner's own reason is shown as it is");
  assert.equal(shrunk.length, 0, 'nothing shrunk when nothing was taken');
  scanned = { pages: ['file:///p1.jpg', 'file:///p2.jpg'] };
  assert.deepEqual(await scanPaper(), { pages: ['file:///p1.jpg-small', 'file:///p2.jpg-small'] });
  assert.deepEqual(shrunk.map(([u]) => u), ['file:///p1.jpg', 'file:///p2.jpg'], 'every page is shrunk, in order');
  assert.ok(shrunk.every(([, o]) => o === DOCUMENT_PHOTO), 'at the receipt size, like Chụp hóa đơn');
  console.log('✓ 1. scanPaper: closed and refused scans pass through, each page shrinks to the receipt size');

  // 2. Chụp giấy tờ's scan step (B252b): the machine reads the paper; an older server (deliverPaper answers null) or a paper
  // it could not read still reaches kế toán; a lost network keeps the paper on the phone; a refusal says why and keeps nothing
  const scanStep = grab('screens/ScanPaperScreen.tsx', /const scan = useCallback\(async \(\) => \{[\s\S]*?\n  \}, \[\]\);/, 'its scan step');
  const notRead = grab('api/papers.ts', /const notRead = [^\n]*;/, 'notRead');
  const run = async (scan, deliver) => {
    const steps = [], kept = [];
    const go = vm.runInNewContext(`${notRead}\n${scanStep}\nscan`, {
      useCallback: (f) => f, setStep: (x) => steps.push(x), scanPaper: async () => scan, deliverPaper: deliver, sendError, String,
      keepPaper: async (k) => { kept.push(k); }, uuid: { v4: () => 'paper-1' }, idRef: { current: '' },
    });
    await go();
    return plain({ steps: steps.map((x) => x.at), last: steps[steps.length - 1], kept }); // objects made in the vm have its prototypes
  };
  const pages = { pages: ['a-small', 'b-small'] };
  let r = await run(pages, async (id, p) => ({ id, pages: p }));
  assert.deepEqual(r.steps, ['scan', 'read', 'check']);
  assert.deepEqual(r.last, { at: 'check', paper: { id: 'paper-1', pages: ['a-small', 'b-small'] } }, 'read: the boxes to check');
  r = await run(pages, async () => null);
  assert.deepEqual(r.last, { at: 'saved', text: 'Đã gửi cho kế toán.' }, 'an older server took the pages into the old paper inbox');
  assert.deepEqual(r.kept, [], 'and nothing waits to be sent again');
  const notReadText = 'Máy chưa đọc được giấy này. Ảnh đã vào hộp giấy tờ, kế toán sẽ xem.';
  r = await run(pages, async () => { throw err(502, { error: notReadText, code: 'NOT_READ' }); });
  assert.deepEqual(r.last, { at: 'saved', text: notReadText }, "not read, but the pages are with kế toán: the server's words, no retry");
  assert.deepEqual(r.kept, []);
  r = await run(pages, async () => { throw err(503, { error: 'Chưa bật máy đọc giấy. Ảnh đã vào hộp giấy tờ, kế toán sẽ xem.', code: 'NOT_READ' }); });
  assert.equal(r.last.at, 'saved', 'the reader switched off is the same: the pages are kept on the server');
  r = await run(pages, async () => { throw err(403, { error: 'Chỉ văn phòng và kế toán gửi giấy tờ.' }); });
  assert.deepEqual(r.last, { at: 'idle', error: 'Chỉ văn phòng và kế toán gửi giấy tờ.' }, 'a refusal says why');
  assert.deepEqual(r.kept, [], 'and keeps nothing to send again');
  r = await run(pages, async () => { throw err(500, { error: 'Máy chủ đang bận, thử lại sau.' }); });
  assert.equal(r.last.error, 'Máy chủ đang bận, thử lại sau.', "another server answer says the server's own words");
  r = await run(pages, async () => { throw err(500); });
  assert.equal(r.last.error, 'Máy chưa đọc được giấy này (máy chủ trả 500).');
  r = await run(pages, async () => { throw new Error('Network Error'); });
  assert.deepEqual(r.kept, [{ id: 'paper-1', pages: ['a-small', 'b-small'] }], 'no network: the paper waits on the phone');
  assert.equal(r.last.at, 'kept');
  r = await run(null, async () => { throw new Error('not called'); });
  assert.deepEqual(r.steps, ['scan', 'idle'], 'closed scanner: back to the start, no message');
  r = await run({ error: 'Cần cài app mới để dùng máy quét giấy.' }, async () => { throw new Error('not called'); });
  assert.equal(r.last.error, 'Cần cài app mới để dùng máy quét giấy.');
  console.log('✓ 2. Chụp giấy tờ: read, older server and not-read papers reach kế toán, a lost network keeps the paper, a refusal says why');

  // 3. Xác nhận giấy tờ: a 404 while loading says so and shows an empty list
  const load = grab('screens/ConfirmPapersScreen.tsx', /const load = useCallback\(\(\) => \{[^\n]*\}, \[\]\);/, 'its load');
  const seen = { error: null, papers: null };
  vm.runInNewContext(`${load}\nload`, {
    useCallback: (f) => f, sendError, listPapers: () => Promise.reject(err(404)),
    setPapers: (p) => { seen.papers = p; }, setError: (e) => { seen.error = e; },
  })();
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(seen.error, 'Chưa tải được giấy tờ (máy chủ trả 404).');
  assert.deepEqual(plain(seen.papers), [], 'no list left loading');
  console.log('✓ 3. Xác nhận giấy tờ: a 404 says "máy chủ trả 404" and the list is empty');

  // 3b. Xác nhận giấy tờ, after a save: the list comes again from the server before the notice shows and the buttons come
  // back, so a paper just saved is never shown as still waiting (with a real server that reload takes a moment)
  const saveStep = grab('screens/ConfirmPapersScreen.tsx', /const run = async \(job: \(\) => Promise<string>\) => \{[\s\S]*?\n  \};/, 'its save step');
  const order = [];
  let fresh = () => {};
  const save = vm.runInNewContext(`${saveStep}\nrun`, {
    busy: false, sendError, hapticFeedback: { success() {} }, top: { current: null },
    load: () => new Promise((done) => { fresh = () => { order.push('list fresh'); done(); }; }),
    setBusy: (b) => order.push(`busy ${b}`), setError: () => {}, setNotice: (n) => order.push(`notice ${n}`),
  });
  const saving = save(async () => 'Đã lưu 2 tờ vào hồ sơ.');
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(order, ['busy true'], 'while the list loads again: no notice yet, the buttons stay off');
  fresh();
  await saving;
  assert.deepEqual(order, ['busy true', 'list fresh', 'notice Đã lưu 2 tờ vào hồ sơ.', 'busy false']);
  console.log('✓ 3b. Xác nhận giấy tờ: after a save the list is fresh before the notice and the buttons come back');

  // 4. Ứng lương (B259): no requests route (404) means no form to send and one plain line
  const sheet = read('components/QuickAdvanceSheet.tsx');
  const listCall = grab('components/QuickAdvanceSheet.tsx', /const load = \(\) => getMyAdvanceRequests\(\)\.then\(setMine, \(\) => setMine\('error'\)\);/, 'its list call');
  let mine = null;
  vm.runInNewContext(`${listCall}\nload()`, { getMyAdvanceRequests: () => Promise.reject(err(404)), setMine: (v) => { mine = v; } });
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(mine, 'error', 'a 404 on the list is the error state');
  assert.match(sheet, /\{mine === 'error' \? <Text style=\{s\.error\} accessibilityRole="alert">Chưa xin ứng trên app được\. Báo kế toán giúp bạn\.<\/Text> : null\}/);
  assert.match(sheet, /\{Array\.isArray\(mine\) && !waiting \? <>/, 'the form only once the list is read and nothing waits');
  const api = read('api/salaryAdvance.ts').match(/export async function getMyAdvanceRequests\(\)[\s\S]*?\n\}/)[0];
  assert.doesNotMatch(api, /catch/, 'the list call does not hide a 404');
  console.log('✓ 4. Ứng lương: a 404 on the list shows "Chưa xin ứng trên app được", no form to send');

  console.log('\nPASS server-parts-missing: what the phone says when a server part is missing or says no');
})().catch((e) => { console.error(e); process.exit(1); });
