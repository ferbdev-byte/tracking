// App cho người mới (B116, cấu trúc lại app): reading text and button words ≥ 16 px, the A+ size kept on the phone, a
// "Màn này để …" line with "Xem cách làm" on every screen (B240f: drawn on none, UI_GON is on; every quoted button name real), and the one-minute first-run
// tour by role, skippable. Rendered with react-native-web; no Expo or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
global.__DEV__ = false;
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;
const anim = { duration() { return anim; }, delay() { return anim; } };
let nativeOS = null, secure = null;
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return nativeOS ? { ...RN, Platform: { ...RN.Platform, OS: nativeOS } } : RN;
  if (id === 'expo-secure-store') { if (!secure) throw new Error('no native module'); return secure; }
  if (id === 'expo-haptics') return {};
  if (id === 'expo-blur') return { BlurView: ({ children }) => children };
  if (id === 'expo-location') return { getLastKnownPositionAsync: async () => null };
  if (id === 'react-native-svg') { const el = tag => ({ children, ...p }) => React.createElement(tag, p, children); return { __esModule: true, default: el('svg'), Path: el('path'), Circle: el('circle'), G: el('g'), Rect: el('rect'), Line: el('line'), Polyline: el('polyline') }; }
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children }) => React.createElement('div', null, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-reanimated') return { __esModule: true, default: { View: RN.View }, FadeInDown: anim };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  return original.call(this, id, parent, main);
};
const h = React.createElement;
const root = path.join(__dirname, '..');
const src = f => path.join(root, 'src', f);
const read = f => fs.readFileSync(src(f), 'utf8');
const words = s => s.trim().split(/\s+/).length;
let passed = 0;
const ok = name => { passed++; console.log(`✓ ${name}`); };

// ---------- text sizes ----------
const typeSource = read('theme/typography.ts');
const role = key => { const m = typeSource.match(new RegExp(`^\\s+${key}: f\\(FONT\\.\\w+, (\\d+), (\\d+)`, 'm')); assert.ok(m, key); return { size: +m[1], line: +m[2] }; };
for (const key of ['body', 'bodyStrong', 'dense', 'bodyLg']) assert.ok(role(key).size >= 16, `${key} is reading text: at least 16 px`);
for (const key of ['caption', 'captionBold', 'overline', 'subtitle']) assert.ok(role(key).size >= 14, `${key}: labels at least 14 px`);
assert.match(typeSource, /\.\.\.scaled\(fontSize, lineHeight\)/, 'every type role grows with A+');
const buttonSource = read('components/ui/Button.tsx');
const sizes = [...buttonSource.matchAll(/textSize_(sm|md|lg): scaled\((\d+), (\d+)\)/g)].map(m => +m[2]);
assert.equal(sizes.length, 3, 'the three button sizes');
assert.ok(sizes.every(n => n >= 16), 'button words at least 16 px');
const { theme } = require(src('theme/index.ts'));
assert.ok(theme.typography.body.fontSize >= 16 && theme.typography.body.lineHeight >= 22);
assert.ok(theme.touchTarget.minHeight >= 44, 'every button keeps a 44 px target');
assert.match(buttonSource, /size_sm: \{ minHeight: theme\.touchTarget\.minHeight/);
ok('reading text and button words are 16 px or more; buttons stay 44 px tall');

// ---------- A+ ----------
const scalePath = src('theme/textScale.ts');
const fresh = () => { delete require.cache[scalePath]; return require(scalePath); };
let S = fresh();
assert.equal(S.TEXT_SIZE, 'md', 'web and tests read Vừa');
assert.deepEqual(S.scaled(16, 24, 1.3), { fontSize: 21, lineHeight: 31 });
assert.deepEqual(S.scaled(46, 56, 1.3), { fontSize: 46, lineHeight: 56 }, 'the clock and big totals keep their size so they fit');
assert.deepEqual(S.TEXT_SIZES.map(z => z.title), ['Chữ vừa', 'Chữ lớn (A+)', 'Chữ rất lớn (A++)']);
nativeOS = 'android';
secure = { getItem: k => (k === 'text_size_v1' ? 'lg' : null), setItemAsync: async (k, v) => { secure.saved = [k, v]; } };
S = fresh();
assert.equal(S.TEXT_SIZE, 'lg', 'the size kept on the phone is read at start');
assert.deepEqual(S.scaled(16, 24), { fontSize: 18, lineHeight: 28 });
(async () => {
  assert.equal(await S.saveTextSize('xl'), true); assert.deepEqual(secure.saved, ['text_size_v1', 'xl']);
  secure = { getItem: () => 'huge' }; assert.equal(fresh().TEXT_SIZE, 'md', 'an unknown value falls back to Vừa');
  secure = { getItem: () => { throw new Error('locked'); } }; assert.equal(fresh().TEXT_SIZE, 'md', 'a read error never stops the app');
  secure = null; S = fresh(); assert.equal(S.TEXT_SIZE, 'md', 'an old build without SecureStore');
  assert.equal(await S.saveTextSize('lg'), false);
  nativeOS = null; fresh();
  const service = read('services/TextSizeService.ts');
  assert.match(service, /markInAppReload\(true\);\s*await Updates\.reloadAsync\(\)/, 'the restart keeps the session, as for an update');
  ok('A+: Vừa, Lớn, Rất lớn kept on this phone; bad or missing storage reads Vừa');

  // ---------- Màn này để … / Xem cách làm ----------
  const { SCREEN_GUIDES, guidePages } = require(src('utils/screenGuides.ts'));
  const allSrc = [];
  const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|json)$/.test(e.name) && !/screenGuides\.ts$|\.backup\./.test(e.name)) allSrc.push([p, fs.readFileSync(p, 'utf8')]); } };
  walk(src(''));
  const everything = allSrc.map(([, t]) => t).join('\n');
  const used = new Set([...everything.matchAll(/guide="(\w+)"/g)].map(m => m[1]));
  for (const key of Object.keys(SCREEN_GUIDES)) assert.ok(used.has(key), `guide ${key} is shown on its screen`);
  for (const key of used) assert.ok(key in SCREEN_GUIDES, `guide="${key}" has text`);
  for (const [file, text] of allSrc) if (/[\\/]screens[\\/]\w+Screen\.tsx$/.test(file) && text.includes('<ScreenHeader')) assert.match(text, /<ScreenHeader guide="\w+"/, `${path.basename(file)}: its header says what the screen is for`);
  assert.match(read('screens/TrackingScreen.tsx'), /<ScreenPurpose guide="Tracking"/);
  assert.match(read('components/home/HomeDashboard.tsx'), /<ScreenPurpose guide="Home"/);
  const quoted = s => [...s.matchAll(/“([^”]+)”/g)].map(m => m[1]);
  const lines = [];
  for (const [key, g] of Object.entries(SCREEN_GUIDES)) {
    assert.ok(words(g.purpose) <= 14, `${key}: purpose short (${words(g.purpose)} words)`);
    assert.ok(g.steps.length >= 2 && g.steps.length <= 4, `${key}: 2 to 4 steps`);
    for (const step of g.steps) { assert.ok(words(step) <= 20, `${key}: "${step}" is over 20 words`); lines.push(step); }
    lines.push(g.purpose);
  }
  for (const r of ['USER', 'ACCOUNTANT', 'MANAGER', 'SUPER_ADMIN']) for (const p of guidePages(r)) lines.push(p.title, ...p.lines);
  for (const line of lines) {
    assert.doesNotMatch(line, /[—–]|sếp/i, `plain words: ${line}`);
    for (const name of quoted(line)) assert.ok(everything.includes(name), `“${name}” is not a real button or tab in the app`);
  }
  const header = renderToStaticMarkup(h(require(src('components/ui/ScreenHeader.tsx')).default, { title: 'Công việc', guide: 'Tasks' }));
  // B240f (owner approved 26/12 12:48, order item 1): UI_GON is on, so no screen draws the line or "Xem cách làm", for any role;
  // the purposes and steps above stay for the web demo's full UI, and the tour below is the help left
  assert.match(header, /Công việc/);
  assert.doesNotMatch(header, /Màn này để|Xem cách làm/);
  assert.doesNotMatch(renderToStaticMarkup(h(require(src('components/ui/ScreenHeader.tsx')).default, { title: 'Lương' })), /Màn này để/, 'no guide, no line');
  // Chụp hóa đơn had its own line before B116: now one line, from the shared text (receipt-capture-mobile renders it)
  const receipt = read('screens/ReceiptCaptureScreen.tsx');
  assert.match(receipt, /export const PURPOSE = `Màn này để \$\{SCREEN_GUIDES\.ReceiptCapture\.purpose\}\.`;/);
  assert.doesNotMatch(receipt, /\{PURPOSE\}/, 'the old second line is gone');
  assert.equal(`Màn này để ${SCREEN_GUIDES.ReceiptCapture.purpose}.`, 'Màn này để chụp hóa đơn. Máy tự đọc số tiền và tìm dòng ACB khớp.');
  const Dash = require(src('components/home/HomeDashboard.tsx')).default;
  const home = renderToStaticMarkup(h(Dash, { name: 'Lê Văn A', status: 'NO_SHIFT', elapsed: '00h 00m', online: true, pending: 0, locationPermission: true, loading: false, canStart: false,
    salaryUnread: false, payrollUnread: false, showStaff: false, notices: [], todos: [], onStart() {}, onRefresh() {}, onNavigate() {}, now: Date.parse('2026-12-15T03:00:00Z') }));
  assert.doesNotMatch(home, /Màn này để|Xem cách làm/);
  ok('the screen guides keep 2 to 4 short steps and real button names; no screen draws the line (UI_GON on)');

  // ---------- Hướng dẫn 1 phút ----------
  for (const r of ['USER', 'ACCOUNTANT', 'MANAGER', 'SUPER_ADMIN', null]) {
    const pages = guidePages(r);
    assert.equal(pages.length, 4, `four pages for ${r}`);
    assert.equal(pages[0].title, 'Mở app là vào Hôm nay');
    assert.ok(pages.every(p => p.lines.length >= 1 && p.lines.every(l => words(l) <= 20)));
  }
  const own = r => guidePages(r)[2].lines.join(' ');
  // B240f: staff and the accountant get the slimmed tabs' tour (ui-gon checks it); quản lý and the owner keep theirs
  assert.match(own('USER'), /Tab Việc/); assert.doesNotMatch(own('USER'), /Kế toán|Đội|Tab Lương/);
  assert.match(own('ACCOUNTANT'), /Tab Dòng tiền/); assert.doesNotMatch(own('ACCOUNTANT'), /Đội|việc bạn giao/);
  assert.match(own('MANAGER'), /Tab Đội/);
  assert.match(own('SUPER_ADMIN'), /Tab Kế toán[\s\S]*“Mở Đội”/, 'the owner holds two roles and gets both, Đội from Hôm nay');
  const tour = read('components/FirstRunGuide.tsx');
  assert.match(tour, /guide_seen_v1:\$\{userId\}/, 'seen once per person on this phone');
  assert.match(tour, /title="Bỏ qua" onPress=\{close\}/, 'skippable on every page but the last');
  assert.match(tour, /'Bắt đầu dùng' : 'Tiếp'/);
  assert.match(tour, /onClose=\{close\}/, 'closing the sheet also ends it');
  assert.match(read('navigation/AppNavigator.tsx'), /<AppLockGate><TabNavigator \/><\/AppLockGate><FirstRunGuide \/><\/TermsGate>/, 'after the terms are accepted');
  assert.match(read('screens/ProfileScreen.tsx'), /title="Xem lại hướng dẫn"[^\n]*onPress=\{openFirstRunGuide\}/, 'opens again from Tôi');
  ok('the one-minute tour: four pages by role, merged for the owner, skippable, again from Tôi');

  console.log(`${passed} new-user checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
