// B244b: the check-in photo preview of TrackingScreen renders with a fake camera file, and the camera, the preview and
// the main view call the same hooks (B244's blank app was a hook under an early return). Fake React, imports mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');

let source = fs.readFileSync(path.join(__dirname, '../src/screens/TrackingScreen.tsx'), 'utf8');
// Both live in the screen's local state: seed them the way "Check-in ảnh" and "Chụp ảnh" leave them.
for (const [from, to] of [
  ['const [capturedImageUri, setCapturedImageUri] = useState<string | null>(null);', 'const [capturedImageUri, setCapturedImageUri] = useState<string | null>(SEED.uri);'],
  ['const [isCheckingIn, setIsCheckingIn] = useState(false);', 'const [isCheckingIn, setIsCheckingIn] = useState(SEED.checkingIn);'],
]) { assert.equal(source.split(from).length, 2, `anchor found once: ${from}`); source = source.replace(from, to); }
const js = ts.transpileModule(source, { compilerOptions: { esModuleInterop: true, jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

const named = name => Object.assign(function () {}, { displayName: name });
// What the render does not depend on: components and classes by name, CONSTANTS as strings, functions as no-ops.
const generic = id => new Proxy({}, { get: (_, key) => {
  if (key === '__esModule') return true;
  if (typeof key !== 'string') return undefined;
  if (key === 'default') return named(id.split('/').pop());
  if (/^[A-Z][A-Z0-9_]+$/.test(key)) return new Proxy({}, { get: (__, k) => typeof k === 'string' ? k : undefined });
  return /^[A-Z]/.test(key) ? named(key) : () => undefined;
} });

function render(seed) {
  let hooks = 0; const slots = [];
  const R = {
    Fragment: 'Fragment',
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState: init => { const i = hooks++; if (!(i in slots)) slots[i] = typeof init === 'function' ? init() : init; return [slots[i], () => {}]; },
    useRef: init => { const i = hooks++; return slots[i] ||= { current: init }; },
    useEffect: () => { hooks++; },
    useCallback: fn => { hooks++; return fn; },
    useMemo: fn => { hooks++; return fn(); },
  };
  const RN = new Proxy({ Platform: { OS: 'android', select: o => o.android ?? o.default }, StyleSheet: { create: s => s, absoluteFill: {} }, UIManager: {},
    LayoutAnimation: { configureNext() {}, Presets: {} } }, { get: (target, key) => key in target ? target[key] : typeof key === 'string' && /^[A-Z]/.test(key) ? key : undefined });
  const mocks = {
    react: { __esModule: true, default: R, ...R },
    'react-native': RN,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }) },
    'expo-camera': { CameraView: 'CameraView', useCameraPermissions: () => [{ granted: true }, async () => ({ granted: true })] },
    '../theme': { theme: { colors: new Proxy({}, { get: () => '#123456' }), typography: new Proxy({}, { get: () => ({}) }), spacing: new Proxy({}, { get: () => 8 }), radius: new Proxy({}, { get: () => 8 }) } },
    '../navigation/AppNavigator': { CUSTOM_TAB_BAR_HEIGHT: 72 },
  };
  const out = { exports: {} };
  vm.runInNewContext(js, { module: out, exports: out.exports, console, process: { env: {} }, __DEV__: false, setTimeout, clearTimeout,
    SEED: { uri: null, checkingIn: false, ...seed }, require: id => mocks[id] || generic(id) });
  const tree = out.exports.default({ navigation: { navigate() {}, setParams() {}, addListener: () => () => {} }, route: { params: {} } });
  return { tree, hooks };
}

const typeName = n => typeof n.type === 'string' ? n.type : n.type?.displayName;
const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
const find = (tree, name) => nodes(tree).filter(n => typeName(n) === name);
const texts = tree => find(tree, 'Text').map(n => [n.props.children].flat(Infinity).filter(x => typeof x === 'string').join('')).join('\n');
// React Native refuses ("Text strings must be rendered within a <Text> component") a non-empty string or a number outside Text.
function bareText(tree) {
  const bad = [];
  (function walk(node, inText) {
    if (node == null || typeof node === 'boolean') return;
    if (typeof node === 'string' || typeof node === 'number') { if (!inText && node !== '') bad.push(node); return; }
    if (Array.isArray(node)) { node.forEach(child => walk(child, inText)); return; }
    walk(node.props?.children, inText || typeName(node) === 'Text');
  })(tree, false);
  return bad;
}

const FAKE = 'file:///data/user/0/com.tracking.mobile/cache/Camera/b244b-fake.jpg';
const main = render({}), camera = render({ checkingIn: true }), preview = render({ uri: FAKE });

assert.equal(typeName(preview.tree), 'Modal'); assert.equal(preview.tree.props.visible, true);
const photos = find(preview.tree, 'Image');
assert.equal(photos.length, 1); assert.equal(photos[0].props.source.uri, FAKE, 'the preview shows the photo just taken');
for (const title of ['Tải lên', 'Chụp lại', 'Hủy']) assert.ok(find(preview.tree, 'Button').some(b => b.props.title === title), title);
assert.match(texts(preview.tree), /XÁC NHẬN CHECK-IN/);
assert.deepEqual(bareText(preview.tree), [], 'preview: no text outside <Text>');

assert.equal(find(camera.tree, 'CameraView').length, 1);
assert.ok(find(camera.tree, 'Button').some(b => b.props.title === 'Chụp ảnh'));
assert.deepEqual(bareText(camera.tree), [], 'camera: no text outside <Text>');
assert.equal(find(main.tree, 'ShiftStartPanel').length, 1, 'no shift yet: the start panel');
assert.deepEqual(bareText(main.tree), [], 'main view: no text outside <Text>');

// React needs the same hooks on every render of one component; B244 broke this when the camera opened.
assert.equal(camera.hooks, main.hooks, 'opening the camera keeps the same hooks');
assert.equal(preview.hooks, main.hooks, 'the photo preview keeps the same hooks');
console.log(`PASS checkin-preview-render: preview with a fake photo, camera and main view; ${main.hooks} hooks on each`);
