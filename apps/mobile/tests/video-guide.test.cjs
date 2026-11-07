// Video hướng dẫn on the phone (07/11/2026): the app's lesson copy equals the web's, the accountant gets the accountant's lessons
// only, the player page loads the web's public video and reports its time, a step tap seeks there, and Kế toán opens the screen.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const src = (p) => fs.readFileSync(path.join(__dirname, '../src', p), 'utf8');
const load = (file, mocks) => {
  const state = { exports: {} };
  const code = ts.transpileModule(src(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { module: state, exports: state.exports, process: { env: {} }, require: (id) => { if (id in mocks) return mocks[id]; throw Error(id); } });
  return state.exports;
};
const appCopy = JSON.parse(src('accounting/videoGuides.json'));
const webCopy = JSON.parse(fs.readFileSync(path.join(__dirname, '../../web-admin/src/components/accounting/videoGuides.json'), 'utf8'));
const g = load('accounting/videoGuide.ts', { './videoGuides.json': appCopy });
const plain = (v) => JSON.parse(JSON.stringify(v));

assert.deepEqual(appCopy, webCopy, 'the app copy is the web copy (both written by scripts/video-guides/record.cjs)');
console.log('PASS: the app plays the same lessons, with the same step text, as the web');

assert.equal(g.lessonsFor('SUPER_ADMIN').length, appCopy.lessons.length);
assert.ok(g.lessonsFor('ACCOUNTANT').length > 0 && g.lessonsFor('accountant').every((l) => l.who === 'accountant'));
for (const r of ['IT', 'USER', 'MANAGER', null, undefined, '']) assert.equal(g.lessonsFor(r).length, 0, String(r));
console.log('PASS: the accountant gets the accountant lessons only, the SUPER_ADMIN all, anyone else none');

const l = g.lessonsFor('ACCOUNTANT')[0];
const html = g.playerHtml(l);
assert.equal(g.WEB_URL, 'https://fieldpulse-baolong.vercel.app');
assert.ok(html.includes(`src="https://fieldpulse-baolong.vercel.app${l.video}"`) && html.includes(`poster="https://fieldpulse-baolong.vercel.app${l.poster}"`));
assert.match(html, /<video id="v" controls playsinline preload="metadata"/);
assert.match(html, /addEventListener\('timeupdate'/);
assert.match(html, /window\.seekTo=function\(t\)/);
assert.ok(!g.playerHtml({ ...l, video: '/x"><script>bad()</script>.webm' }).includes('<script>bad()'), 'attribute values are escaped');
assert.equal(g.seekScript(19.8), 'window.seekTo && window.seekTo(19.8); true;');
assert.equal(g.seekScript('x'), 'window.seekTo && window.seekTo(0); true;');
assert.deepEqual(plain(g.parsePlayerMessage('{"type":"time","t":12.5}')), { type: 'time', t: 12.5 });
assert.deepEqual(plain(g.parsePlayerMessage('{"type":"error"}')), { type: 'error' });
assert.equal(g.parsePlayerMessage('{"type":"time","t":"x"}'), null);
assert.equal(g.parsePlayerMessage('not json'), null);
console.log('PASS: the player page loads the web video, reports its time and failures, and jumps when a step is tapped');

const steps = [{ text: 'a', at: 3.4 }, { text: 'b', at: 9 }];
assert.equal(g.activeStep(steps, 1), -1);
assert.equal(g.activeStep(steps, 3.4), 0);
assert.equal(g.activeStep(steps, 8.97), 1);
assert.equal(g.activeStep(steps, 60), 1);
assert.equal(g.clockLabel(72), '1:12');
console.log('PASS: the step playing follows the video time');

const nav = src('navigation/AppNavigator.tsx');
assert.match(nav, /<Stack\.Screen name="VideoGuide" component=\{VideoGuideScreen\} \/>/);
const fin = src('screens/FinanceScreen.tsx');
assert.ok(fin.includes('<Button title="Xem video hướng dẫn"') && fin.includes("onPress={() => go('VideoGuide', { role: me.role })}"));
const screen = src('screens/VideoGuideScreen.tsx');
assert.match(screen, /web\.current\?\.injectJavaScript\(seekScript\(at\)\)/);
assert.match(screen, /lessonsFor\(role\)/);
assert.match(screen, /Không tải được video/);
console.log('PASS: Kế toán opens Video hướng dẫn; the screen seeks on a step tap and says when the video cannot load');
