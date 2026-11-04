const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
function harness(pending = false, active = true) {
  let slots = [], cursor = 0, effects = [], dirty = true, tree, checks = 0, fetches = 0, reloads = 0; const marks = [];
  const events = new Map(), appListeners = new Set();
  const createElement = (type, props, ...children) => ({ type, props: { ...props, children } });
  const react = { createElement,
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; dirty = true; }]; },
    useRef(initial) { const i = cursor++; return slots[i] ||= { current: initial }; },
    useCallback(fn, deps) { const i = cursor++, old = slots[i]; if (!old || deps.some((v, j) => !Object.is(v, old.deps[j]))) slots[i] = { deps, fn }; return slots[i].fn; },
    useEffect(fn, deps) { const i = cursor++, old = slots[i]; if (!old || deps.some((v, j) => !Object.is(v, old.deps[j]))) { slots[i] = { deps, cleanup: old?.cleanup }; effects.push(() => { slots[i].cleanup?.(); slots[i].cleanup = fn(); }); } },
  };
  const state = { isUpdatePending: pending, isChecking: false, isDownloading: false, isRestarting: false, downloadProgress: 0.5 };
  const updates = { isEnabled: true, useUpdates: () => state,
    checkForUpdateAsync: async () => { checks++; return updates.checkResult(); },
    fetchUpdateAsync: async () => { fetches++; return updates.fetchResult(); },
    reloadAsync: async () => { reloads++; if (updates.reloadError) throw Error('restart'); },
    checkResult: async () => ({ isAvailable: false }), fetchResult: async () => ({ isNew: true }),
  };
  const app = { currentState: active ? 'active' : 'background', addEventListener: (_, fn) => { appListeners.add(fn); return { remove: () => appListeners.delete(fn) }; } };
  const colors = new Proxy({}, { get: () => '#FF986A' });
  const native = { useWindowDimensions: () => ({ height: 720, width: 360 }), AppState: app, DeviceEventEmitter: { addListener: (name, fn) => { events.set(name, fn); return { remove: () => events.delete(name) }; }, emit: name => events.get(name)?.() }, ScrollView: 'ScrollView', Text: 'Text', View: 'View', TouchableOpacity: 'Touch', StyleSheet: { create: x => x } };
  const mocks = { react, 'react-native': native, 'expo-updates': updates,
    '@react-native-async-storage/async-storage': { getItem: async () => 'ACTIVE' },
    'lucide-react-native': { ArrowDownToLine: 'Download', Check: 'Check', RefreshCw: 'Refresh', ShieldCheck: 'Shield' },
    '../services/TokenStorage': { markInAppReload: async on => { marks.push(on); } },
    './ui/Sheet': 'Sheet', './FieldButton': 'FieldButton', '../theme': { theme: { colors, spacing: { sm: 8, md: 16, lg: 20 }, typography: {}, radius: {}, touchTarget: { minHeight: 48 } } },
  };
  const output = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/components/AppUpdateNotice.tsx'), 'utf8'), { compilerOptions: { esModuleInterop: true, jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: output, exports: output.exports, console, require: id => { assert.ok(id in mocks, id); return mocks[id]; } });
  function render() { let limit = 20; while (dirty && --limit) { dirty = false; cursor = 0; tree = output.exports.default(); const run = effects; effects = []; run.forEach(fn => fn()); } assert.ok(limit, 'render loop'); return tree; }
  async function flush() { for (let i = 0; i < 12; i++) { await Promise.resolve(); render(); } return tree; }
  function nodes(node = tree) { return !node || typeof node !== 'object' ? [] : [node, ...(node.props?.children || []).flat(Infinity).flatMap(child => nodes(child))]; }
  const text = () => nodes().filter(n => n.type === 'Text').map(n => n.props.children.flat(Infinity).join('')).join('\n');
  render();
  return { updates, state, render, marks, flush, nodes, text, get tree() { return tree; }, get checks() { return checks; }, get fetches() { return fetches; }, get reloads() { return reloads; },
    manual() { native.DeviceEventEmitter.emit('fieldpulse:check-update'); render(); }, foreground() { app.currentState = 'active'; appListeners.forEach(fn => fn('active')); render(); },
    button(title) { return nodes().find(n => n.type === 'FieldButton' && n.props.title === title); },
  };
}
(async () => {
  let h = harness(); assert.equal(h.tree.props.visible, false);
  let resolve; h.updates.checkResult = () => new Promise(done => { resolve = done; });
  h.manual(); h.manual(); assert.equal(h.checks, 1, 'double tap shares a check');
  assert.match(h.text(), /Đang kiểm tra bản mới/); resolve({ isAvailable: false }); await h.flush();
  assert.match(h.text(), /Chưa có bản cập nhật mới cho phiên bản bạn đang dùng/);
  assert.doesNotMatch(h.text(), /native|APK|runtime/);
  h = harness(true); await h.flush(); assert.match(h.text(), /Bạn đang có ca làm/);
  h.tree.props.onClose(); h.render(); h.foreground(); assert.equal(h.tree.props.visible, false, 'defer does not reopen on foreground');
  h.manual(); await h.flush(); assert.ok(h.button('Cập nhật ngay')); assert.equal(h.checks, 0);
  assert.ok(h.button('Để sau'), 'ready offers defer next to install');
  h.updates.reloadError = true; await h.button('Cập nhật ngay').props.onPress(); await h.flush(); assert.equal(h.reloads, 1); assert.match(h.text(), /Chưa cập nhật được/);
  assert.deepEqual(h.marks, [true, false], 'session kept across the update restart; marker cleared when restart fails');
  assert.match(h.text(), /Giữ đăng nhập và dữ liệu chờ đồng bộ/);
  h = harness(true, false); assert.equal(h.tree.props.visible, false); h.foreground(); await h.flush(); assert.equal(h.tree.props.visible, true);
  h = harness(); h.updates.checkResult = async () => ({ isAvailable: true });
  h.updates.fetchResult = () => new Promise(done => { resolve = done; }); h.manual(); await h.flush();
  assert.equal(h.fetches, 1); assert.match(h.text(), /Đã tải 50%/);
  resolve({ isNew: true }); await h.flush(); assert.ok(h.button('Cập nhật ngay')); assert.equal(h.reloads, 0, 'download never auto reloads');
  await h.button('Cập nhật ngay').props.onPress(); assert.equal(h.reloads, 1);
  h = harness(); h.updates.checkResult = async () => { throw Error('offline'); }; h.manual(); await h.flush(); assert.ok(h.button('Thử lại'));
  h.updates.checkResult = async () => ({ isAvailable: false }); await h.button('Thử lại').props.onPress(); await h.flush(); assert.equal(h.checks, 2);
  h = harness(); h.updates.isEnabled = false; h.manual(); await h.flush(); assert.equal(h.checks, 0); assert.match(h.text(), /chưa hỗ trợ cập nhật/);
  const source = fs.readFileSync(path.join(__dirname, '../src/components/DiagnosticModal.tsx'), 'utf8');
  assert.match(source, /<ScrollView nestedScrollEnabled style=\{styles\.logScroll\}/);
  assert.match(source, /logTerminal:\s*\{[^}]*overflow: 'hidden'/);
  assert.match(source, /logScroll:\s*\{[^}]*maxHeight: 250/);
  assert.match(source, /<Text key=\{index\} selectable style=\{styles\.logLine\}/);
  assert.match(source, /<View style=\{styles\.logHeader\}>/);
  console.log('PASS: update sheet check/download/progress/defer/active shift/reload/retry/disabled/dedup; bounded nested diagnostic log');
})().catch(error => { console.error(error); process.exitCode = 1; });

