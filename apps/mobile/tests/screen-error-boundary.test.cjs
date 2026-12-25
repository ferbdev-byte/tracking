// B244b: a render error shows the error card instead of a blank app, reports itself to IT once (POST /support/report,
// which writes AuditLog), and "Thử lại" / "Chép lỗi" work. Same harness style as update-notice-ui (transpile + fake React).
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');

const sent = [], copied = [], shared = [];
let sendResult = async () => ({ receivedAt: '2026-12-25T04:00:00.000Z' }), clipboardThrows = false;
class Component { constructor(props) { this.props = props; } setState(patch) { this.state = { ...this.state, ...patch }; } }
const createElement = (type, props, ...children) => ({ type, props: { ...props, children } });
const mocks = {
  react: { __esModule: true, default: { createElement, Component }, Component },
  'react-native': { ScrollView: 'ScrollView', Text: 'Text', StyleSheet: { create: x => x },
    Clipboard: { setString: text => { if (clipboardThrows) throw new Error('Clipboard native module missing'); copied.push(text); } },
    Share: { share: async ({ message }) => { shared.push(message); return {}; } } },
  'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
  './ui/Button': { __esModule: true, default: 'Button' },
  '../theme': { theme: { colors: new Proxy({}, { get: () => '#123456' }), spacing: { md: 16, s3: 12, sm: 8 }, typography: {}, radius: { control: 8 } } },
  '../screens/SupportModal': { sendSupportReport: (category, message) => { sent.push({ category, message }); return sendResult(); } },
  '../services/UpdateService': { runningUpdate: () => ({ install: '1.0.7', update: '1a2b3c4d' }) },
};
const out = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/components/ScreenErrorBoundary.tsx'), 'utf8'), {
  compilerOptions: { esModuleInterop: true, jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { module: out, exports: out.exports, console, Error, String, Map, Promise, require: id => { assert.ok(id in mocks, `unexpected import ${id}`); return mocks[id]; } });
const Boundary = out.exports.default;

const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
const text = tree => nodes(tree).filter(n => n.type === 'Text').map(n => [n.props.children].flat(Infinity).join('')).join('\n');
const button = (tree, title) => nodes(tree).find(n => n.type === 'Button' && n.props.title === title);
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const COMPONENTS = '\n    at TrackingScreen (address at index.android.bundle:1:2455743)\n    at SafeTrackingScreen\n    at ScreenErrorBoundary';
// What React does when a child throws while rendering: derive the error state, render the fallback, then componentDidCatch.
function crash(boundary, error) {
  boundary.setState(Boundary.getDerivedStateFromError(error));
  boundary.componentDidCatch(error, { componentStack: COMPONENTS });
  return boundary;
}
function typeError(message) {
  const e = new TypeError(message);
  e.stack = `TypeError: ${message}\n` + Array.from({ length: 10 }, (_, i) => `    at fn${i} (address at index.android.bundle:1:${1000 + i})`).join('\n');
  return e;
}

(async () => {
  const b = new Boundary({ name: 'Ca làm', children: 'màn Ca làm' });
  assert.equal(b.render(), 'màn Ca làm', 'no error: the screen itself');

  crash(b, typeError("Cannot read property 'uri' of null"));
  let card = b.render(), shown = text(card);
  assert.match(shown, /^Màn này gặp lỗi$/m);
  assert.match(shown, /Bấm Thử lại để mở lại màn này\. Dữ liệu đã lưu trên máy vẫn còn\./);
  assert.match(shown, /Nơi lỗi: Ca làm · Bản cài 1\.0\.7 · Bản cập nhật 1a2b3c4d/, 'the card says which JS the phone runs');
  assert.match(shown, /TypeError: Cannot read property 'uri' of null/);
  assert.equal((shown.match(/at fn\d/g) || []).length, 6, 'error name + the first 6 stack lines');
  assert.match(shown, /at fn0 [\s\S]*at fn5 /); assert.doesNotMatch(shown, /at fn6/);
  assert.match(shown, /at TrackingScreen \(address/, 'component lines show which screen failed');
  assert.ok(button(card, 'Thử lại') && button(card, 'Chép lỗi'));
  assert.match(shown, /Đang gửi lỗi cho bộ phận IT\.\.\./);

  assert.equal(sent.length, 1, 'one automatic report');
  assert.equal(sent[0].category, 'BUG');
  assert.ok(sent[0].message.startsWith('App tự gửi khi màn gặp lỗi.\nNơi lỗi: Ca làm'), sent[0].message);
  assert.ok(sent[0].message.length <= 2000, 'server limit');
  await flush();
  assert.match(text(b.render()), /Đã gửi lỗi cho bộ phận IT\./, 'shown only after the server answered');

  b.copy();
  assert.equal(copied.length, 1); assert.match(copied[0], /TypeError: Cannot read property 'uri' of null/);
  assert.match(text(b.render()), /Đã chép lỗi\. Dán vào tin nhắn gửi IT\./);
  clipboardThrows = true; b.copy(); await flush();
  assert.equal(shared.length, 1, 'no clipboard module: the share sheet, and the card stays up');
  clipboardThrows = false;

  b.retry();
  assert.equal(b.render(), 'màn Ca làm', '"Thử lại" mounts the screen again');

  crash(b, typeError("Cannot read property 'uri' of null")); await flush();
  assert.equal(sent.length, 1, 'the same error is not reported twice in one run');
  assert.match(text(b.render()), /Đã gửi lỗi cho bộ phận IT\./);

  sendResult = async () => { throw Object.assign(new Error('Network Error'), { response: undefined }); };
  const other = new Boundary({ name: 'Ứng dụng', children: 'app' });
  crash(other, 'chuỗi lạ'); await flush();
  assert.equal(sent.length, 2);
  shown = text(other.render());
  assert.match(shown, /Error: chuỗi lạ/, 'a thrown string still shows as an error');
  assert.match(shown, /Chưa gửi được lỗi cho bộ phận IT\. Bấm Chép lỗi rồi nhắn cho IT\./, 'a failed send is not shown as sent');
  sendResult = async () => ({});
  other.retry(); crash(other, 'chuỗi lạ'); await flush();
  assert.equal(sent.length, 3, 'a failed report is sent again the next time');
  assert.match(text(other.render()), /Đã gửi lỗi cho bộ phận IT\./);

  const long = new Boundary({ name: 'Ca làm', children: null });
  crash(long, typeError('x'.repeat(3000))); await flush();
  assert.ok(sent.at(-1).message.length === 2000, 'long errors are cut to the server limit');

  console.log('PASS screen-error-boundary: card, 6 stack lines, one report per error, retry, copy');
})().catch(error => { console.error(error); process.exit(1); });
