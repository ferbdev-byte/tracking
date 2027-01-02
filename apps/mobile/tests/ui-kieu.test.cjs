// Đề xuất B240b (25/12/2026, chưa duyệt): the two proposed looks picked by theme/uiKieu.ts — 'a' Expressive đậm and 'b' Kính
// nổi tiết chế — beside today's 'hien-tai'. Each look resolves its tokens and draws the tab bar, Hôm nay's action stub (A:
// hold-to-start shape, else the slide) and the newest payslip (B: the bars, empty while the amount is hidden), rendered with
// react-native-web. Every StyleSheet reads the look once at load, so each look runs in its own child process.
// Run: node tests/ui-kieu.test.cjs
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const KIEU = process.env.B240B_KIEU;
// B270: kiểu D · Vòng Ngọc runs twice, in the light and in the dark (theme/uiSac.ts, stubbed below like theme/uiKieu.ts).
const SAC = process.env.B270_SAC === 'toi' ? 'toi' : 'sang';
// B270o: the owner approved hướng H (02/01/2027 13:16), so the build draws it (theme/uiHuong.ts, stubbed below as well); the
// looks before it still run with 'd', so their checks keep their meaning, and H runs in the light and in the dark.
const HUONG = process.env.B270_HUONG === 'h' ? 'h' : 'd';
if (!KIEU) {
  assert.match(require('node:fs').readFileSync(`${__dirname}/../src/theme/uiHuong.ts`, 'utf8'), /^export const UI_HUONG = 'h' as UiHuong;$/m, 'the build draws hướng H');
  for (const [k, sac, huong] of [['hien-tai'], ['a'], ['b'], ['c'], ['d'], ['d', 'toi'], ['d', '', 'h'], ['d', 'toi', 'h']]) process.stdout.write(execFileSync(process.execPath, [__filename], { env: { ...process.env, B240B_KIEU: k, B270_SAC: sac || '', B270_HUONG: huong || '' }, encoding: 'utf8' }));
  console.log('PASS ui-kieu: tokens per look, cookie shape, tab bar, Hôm nay stub (hold in A, C and D, slide otherwise), payslip bars in B hidden until shown, kiểu C fonts and contrast, kiểu D fonts and contrast in the light and in the dark, hướng H the same in the light and in the dark');
  return;
}

const fs = require('node:fs');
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
const h = React.createElement;
const stub = new Proxy({}, { get: (_, key) => key === '__esModule' ? true : key === 'default' ? stub : async () => [] });
const chain = () => new Proxy(function () {}, { get: () => chain, apply: () => chain() });
// SVG parts as custom elements that keep their string and number attributes (the cookie's outline is checked by its `d`)
const svgPart = (tag) => React.forwardRef(({ children, ...props }, ref) => h(tag, Object.fromEntries(Object.entries(props).filter(([, v]) => typeof v === 'string' || typeof v === 'number')), children));
const SVG = { __esModule: true, default: svgPart('svg-root') };
for (const name of ['G', 'Path', 'Rect', 'Circle', 'Defs', 'LinearGradient', 'RadialGradient', 'Stop']) SVG[name] = svgPart(`svg-${name.toLowerCase()}`);
Module._load = function (id, parent, main) {
  if (/(^|\/)uiKieu$/.test(id)) return { UI_KIEU: KIEU };
  if (/(^|\/)uiSac$/.test(id)) return { UI_SAC: SAC };
  if (/(^|\/)uiHuong$/.test(id)) return { UI_HUONG: HUONG };
  if (/\.ttf$/.test(id)) return id;
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'react-native-svg') return SVG;
  if (id === 'expo-blur') return { BlurView: ({ children }) => h('blur-view', null, children) };
  if (['expo-haptics', 'expo-location', 'expo-notifications', 'axios', '@react-native-community/netinfo'].includes(id)) return stub;
  if (id === '@react-native-async-storage/async-storage') return { __esModule: true, default: { getItem: async () => null, setItem: async () => {} } };
  if (id === 'expo-constants') return { __esModule: true, default: { expoConfig: {} } };
  if (id === 'react-native-safe-area-context') return { SafeAreaView: ({ children, style }) => h(RN.View, { style }, children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-gesture-handler') return { Gesture: chain(), GestureDetector: ({ children }) => children, GestureHandlerRootView: ({ children }) => children };
  if (id === '@react-navigation/native') return { useIsFocused: () => true, useFocusEffect: () => {} };
  if (id === '../navigation/AppNavigator') return { CUSTOM_TAB_BAR_HEIGHT: 72 };
  if (/^\.\.?\/services\/(?!ShiftPrivacy|DeveloperGpsPrivacyState)/.test(id) || /^\.\.\/\.\.\/services\//.test(id)) return stub;
  if (id === 'lucide-react-native') return original.call(this, require.resolve('lucide-react'), parent, main);
  if (id === '../utils/haptics' || id === '../../utils/haptics') return { hapticFeedback: { touch() {}, action() {}, selection() {}, success() {} } };
  return original.call(this, id, parent, main);
};

const { theme, fresh, FRESH, FRESH_TOI, TOI, palette, DOCK_HEIGHT, TAB_BAR_HEIGHT, UI_KIEU } = require('../src/theme/index.ts');
const H = KIEU === 'd' && HUONG === 'h';
const tag = `[${KIEU}${SAC === 'toi' ? ' tối' : ''}${H ? ' H' : ''}]`;
assert.equal(UI_KIEU, KIEU, `${tag} the look comes from theme/uiKieu`);
assert.equal(TOI, KIEU === 'd' && SAC === 'toi', `${tag} only kiểu D has a dark scheme`);

// 1. Tokens: same key names, the look's own values.
const want = TOI ? FRESH_TOI : FRESH[KIEU];
// H: kiểu D's keys (light or dark) under hướng H's values (theme/bloom bloomFresh)
if (H) assert.deepEqual(fresh, { ...want, ...require('../src/theme/bloom.ts').bloomFresh }, `${tag} the palette of the look`);
else assert.equal(fresh, want, `${tag} the palette of the look`);
assert.deepEqual(Object.keys(FRESH_TOI), Object.keys(FRESH.d), `${tag} the dark palette has every key of the light one, in order`);
assert.equal(palette.canvas, fresh.ground, `${tag} the ground`);
assert.equal(palette.screenGround, KIEU === 'b' || H ? 'transparent' : palette.canvas, `${tag} screens are clear only in B and H (the sky shows)`);
const r = theme.radius;
if (KIEU === 'hien-tai') assert.deepEqual([r.pill, r.card, r.sheet, r.control], [12, 16, 22, 12], `${tag} today's ticket corners`);
if (KIEU === 'a') assert.ok(r.card >= 28 && r.xl === 32 && r.pill === 9999, `${tag} cards rounded 28 to 32, pills round (${r.card}, ${r.xl})`);
if (KIEU === 'b') assert.ok(r.card === 24 && r.sheet === 30 && r.pill === 9999, `${tag} soft cards and sheets (${r.card}, ${r.sheet})`);
if (KIEU === 'c') assert.ok(r.card === 22 && r.sheet === 28 && r.control === 16 && r.pill === 16, `${tag} sign plates: cards 22, sheets 28, controls 16 (${r.card}, ${r.sheet}, ${r.control})`);
if (KIEU === 'd' && !H) assert.deepEqual([r.pill, r.card, r.sheet, r.control, r.tile, r.xl], [9999, 28, 32, 20, 24, 36], `${tag} concentric corners: pills, cards 28, sheets 32, inputs 20, tiles 24, the state block 36`);
if (H) assert.deepEqual([r.pill, r.card, r.sheet, r.control, r.tile, r.xl], [9999, 32, 40, 22, 28, 40], `${tag} rounder still: pills, cards 32, sheets 40, inputs 22, tiles 28, the block 40`);
assert.equal(DOCK_HEIGHT, KIEU === 'a' || KIEU === 'd' ? 72 : KIEU === 'c' ? 68 : 66, `${tag} dock height`);
assert.equal(TAB_BAR_HEIGHT - DOCK_HEIGHT, (RN.Platform.OS === 'ios' ? 104 : 92) - 66, `${tag} the room under the content follows the dock`);
assert.ok(theme.typography.heroFigureXl.fontSize === (KIEU === 'c' ? 144 : H ? 80 : KIEU === 'd' ? 72 : 84) && theme.typography.body.fontSize >= 16, `${tag} the block figure and body text sizes`);
const lum = (hex) => hex.slice(1).match(/../g).map((v) => { const s = parseInt(v, 16) / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

// 1b. Đề xuất B240c kiểu C · Bảng hiệu ngoài trời: its own fonts (OFL, shipped), the forest slab and gold plate, the status
// tints and sign colours, every word on its ground at 4.5:1 (the brief: outdoors, strong sun), edges and idle marks 3:1.
if (KIEU === 'c') {
  const { FONT, fontFiles, slab, hero, tints } = require('../src/theme/index.ts');
  assert.deepEqual(Object.values(FONT), ['WorkSans-Regular', 'WorkSans-Regular', 'WorkSans-Bold', 'WorkSans-Bold', 'BigShoulders-Bold'], `${tag} Work Sans reads, Big Shoulders signs`);
  assert.deepEqual(Object.keys(fontFiles()).sort(), ['BigShoulders-Bold', 'WorkSans-Bold', 'WorkSans-Regular'], `${tag} only C's three files load`);
  for (const file of ['BigShoulders-Bold', 'WorkSans-Bold', 'WorkSans-Regular']) assert.ok(fs.statSync(`${__dirname}/../assets/fonts/${file}.ttf`).size > 80000, `${file} shipped`);
  for (const file of ['BigShoulders-OFL', 'WorkSans-OFL']) assert.match(fs.readFileSync(`${__dirname}/../assets/fonts/${file}.txt`, 'utf8'), /SIL Open Font License/, `${file}: the licence ships with the font`);
  const c = theme.colors;
  const words = [[c.ink, c.canvas], [c.inkMuted, c.canvas], [c.ink, c.surface], [c.inkMuted, c.surface], [c.inkMuted, c.surfaceSunken], [c.navy, c.navyTint], [c.onNavy, c.navy],
    [slab.on, slab.bg], [slab.onMuted, slab.bg], [slab.onPlate, slab.plate], [slab.onPlate, slab.plateDeep],
    [c.successText, c.successTint], [c.warningText, c.warningTint], [c.dangerText, c.dangerTint], [c.onNavy, fresh.badge],
    ...[c.successText, c.warningText, c.dangerText].flatMap((fg) => [[fg, c.canvas], [fg, c.surface]]),
    ...Object.values(tints).flatMap((tn) => [[tn.fg, tn.bg], [tn.fg, tn.tile]]),
    ...[hero.ground, hero.chip].flatMap((bg) => [hero.ink, hero.inkMuted, hero.live, hero.pause, hero.overtime].map((fg) => [fg, bg]))];
  words.forEach(([fg, bg], i) => assert.ok(/^#[0-9A-F]{6}$/i.test(fg) && /^#[0-9A-F]{6}$/i.test(bg), `${tag} pair ${i} is two solid colours (${fg}, ${bg})`));
  for (const [fg, bg] of words) assert.ok(ratio(fg, bg) >= 4.5, `${tag} ${fg} on ${bg}: ${ratio(fg, bg).toFixed(2)}:1`);
  for (const [fg, bg] of [[c.borderControl, c.surface], [c.borderControl, c.canvas], [hero.idle, hero.ground], [slab.plate, slab.bg]]) assert.ok(ratio(fg, bg) >= 3, `${tag} shape ${fg} on ${bg}: ${ratio(fg, bg).toFixed(2)}:1`);
  assert.ok(ratio(slab.plate, c.canvas) < 3, `${tag} gold on the light ground is too faint (${ratio(slab.plate, c.canvas).toFixed(2)}:1): gold only sits on forest`);
}

// 1c. B270 kiểu D · Vòng Ngọc, in the light and in the dark: its five Google Sans Flex cuts (OFL, shipped); every word on its
// ground at 4.5:1 — reading text, the action colour and its words, the lime and the pearl, the dock, the status words and
// tints, the figure tiles, the forest band, the four state blocks and their chips; edges, rings and dots 3:1.
if (KIEU === 'd' && !H) {
  const { FONT, fontFiles, hero, tints, stateBlocks, brand, holdTones } = require('../src/theme/index.ts');
  const cuts = ['GoogleSansFlex-Regular', 'GoogleSansFlex-Medium', 'GoogleSansFlex-SemiBold', 'GoogleSansFlex-Bold', 'GoogleSansFlex-RoundedExtraBold'];
  assert.deepEqual(Object.values(FONT), cuts, `${tag} one family: four text weights and the rounded ExtraBold`);
  assert.deepEqual(Object.keys(fontFiles()), cuts, `${tag} only D's five files load`);
  for (const file of cuts) assert.ok(fs.statSync(`${__dirname}/../assets/fonts/${file}.ttf`).size > 80000, `${file} shipped`);
  assert.match(fs.readFileSync(`${__dirname}/../assets/fonts/GoogleSansFlex-OFL.txt`, 'utf8'), /SIL Open Font License/, `${tag} the licence ships with the font`);
  const blend = (rgba, under) => {
    const [cr, cg, cb, a] = rgba.match(/[\d.]+/g).map(Number), u = under.slice(1).match(/../g).map((v) => parseInt(v, 16));
    return '#' + [cr, cg, cb].map((v, i) => Math.round(v * a + u[i] * (1 - a)).toString(16).padStart(2, '0')).join('').toUpperCase();
  };
  const c = theme.colors, f = fresh;
  // a hold tone as it is drawn: `band` is translucent, its pill over the forest block and its sweep over that pill
  const holds = Object.values(holdTones).map((t) => {
    const plate = t.plate.startsWith('rgba') ? blend(t.plate, stateBlocks.live.bg) : t.plate;
    return { ...t, plate, sweep: t.sweep.startsWith('rgba') ? blend(t.sweep, plate) : t.sweep };
  });
  const words = [[c.ink, c.canvas], [c.inkMuted, c.canvas], [c.ink, c.surface], [c.inkMuted, c.surface], [c.ink, c.surfaceSunken], [c.inkMuted, c.surfaceSunken],
    [c.navy, c.canvas], [c.navy, c.surface], [c.navy, c.surfaceSunken], [c.navy, c.navyTint], [c.onNavy, c.navy], [c.onNavy, c.navyHover], [brand.onCoral, brand.coral],
    [c.onGlow, c.glow], [c.onPearl, c.pearl], [c.pearl, c.navy], [c.onDock, c.dock], [c.onDockMuted, c.dock], [c.onGlow, c.glow],
    [c.ink, f.tealSoft], [c.inkMuted, f.tealSoft], [f.onTint, f.tealTint], [f.onTint, f.tealSoft], [f.onTeal, f.teal], [f.onTealMuted, f.teal], [f.sun, blend(f.glassDark, f.teal)],
    [c.successText, c.successTint], [c.warningText, c.warningTint], [c.dangerText, c.dangerTint], [c.onNavy, f.badge],
    ...[c.successText, c.warningText, c.dangerText, f.red].flatMap((fg) => [[fg, c.canvas], [fg, c.surface]]),
    [f.sky, f.skyTint], [f.violet, f.violetTint], [f.amber, f.amberTint], [f.rose, f.roseTint],
    ...Object.values(tints).flatMap((tn) => [[tn.fg, tn.bg], [tn.fg, tn.tile], [c.ink, tn.tile], [c.inkMuted, tn.tile]]),
    ...[hero.ground, hero.chip].flatMap((bg) => [hero.ink, hero.inkMuted, hero.live, hero.pause, hero.overtime].map((fg) => [fg, bg])),
    ...Object.values(stateBlocks).flatMap((b) => { const chip = blend(b.chip, b.bg); return [[b.on, b.bg], [b.onMuted, b.bg], [b.accent, b.bg], [b.on, chip], [b.onMuted, chip]]; }),
    // the pale lime tonal button; the hold pill (home/HoldPlate) at rest and under its sweep, and disabled on each state block
    [c.ink, c.navyTint], ...holds.flatMap((t) => [[t.label, t.plate], [t.label, t.sweep], [t.sub, t.plate], [t.sub, t.sweep], [t.onPearl, t.pearl]]),
    ...Object.values(stateBlocks).map((b) => [b.onMuted, blend(b.soft, b.bg)])];
  words.forEach(([fg, bg], i) => assert.ok(/^#[0-9A-F]{6}$/i.test(fg) && /^#[0-9A-F]{6}$/i.test(bg), `${tag} pair ${i} is two solid colours (${fg}, ${bg})`));
  for (const [fg, bg] of words) assert.ok(ratio(fg, bg) >= 4.5, `${tag} ${fg} on ${bg}: ${ratio(fg, bg).toFixed(2)}:1`);
  const shapes = [[c.borderControl, c.surface], [c.borderControl, c.canvas], [hero.idle, hero.ground], [c.glow, c.dock], [brand.badge, c.dock], [brand.badge, c.canvas], [brand.badge, c.surface],
    [f.ring, c.canvas], [f.ring, c.surface], [brand.dotBreak, c.surface], [brand.dotIdle, c.surface], ...Object.values(stateBlocks).map((b) => [b.accent, b.bg]),
    // the quiet `band` pill is a tone of its block on purpose: its white pearl is what marks it
    ...holds.flatMap((t) => [[t.pearl, t.plate], [t.pearl, t.sweep]]), [holdTones.ink.plate, stateBlocks.before.bg], [holdTones.lime.plate, stateBlocks.live.bg], [holdTones.band.pearl, stateBlocks.live.bg]];
  for (const [fg, bg] of shapes) assert.ok(ratio(fg, bg) >= 3, `${tag} shape ${fg} on ${bg}: ${ratio(fg, bg).toFixed(2)}:1`);
  // the lime is a fill that carries ink, never a word or a line on the light ground
  if (!TOI) assert.ok(ratio(c.glow, c.canvas) < 3, `${tag} lime on the white ground is too faint for a word or a line (${ratio(c.glow, c.canvas).toFixed(2)}:1)`);
}

// 1d. B270o hướng H · Liquid Glass ít màu, in the light and in the dark: D's five cuts; every word H draws (components/look/
// bloom.tsx, desk/desk.tsx) at 4.5:1: on the sky itself, on the glass wherever it floats on the sky (tests/glass-ground.cjs),
// on the fields, on the one violet key, the ink key, the lime hold and the refusal red; money in and errors on the glass.
if (H) {
  const { FONT, fontFiles } = require('../src/theme/index.ts');
  const { bloomLook: B, bloomSky: sky } = require('../src/theme/bloom.ts');
  const { worst, grounds } = require('./glass-ground.cjs');
  const cuts = ['GoogleSansFlex-Regular', 'GoogleSansFlex-Medium', 'GoogleSansFlex-SemiBold', 'GoogleSansFlex-Bold', 'GoogleSansFlex-RoundedExtraBold'];
  assert.deepEqual(Object.values(FONT), cuts, `${tag} one family: four text weights and the rounded ExtraBold`);
  assert.deepEqual(Object.keys(fontFiles()), cuts, `${tag} only D's five files load`);
  const onSky = grounds('rgba(0, 0, 0, 0)', sky); // clear glass: every solid ground of the sky itself
  // the good and bad words are measured on the glass they are set on (Note, Fig, the forms' error lines); on the bare sky's
  // densest blob they read 3.67 (bad) and 4.16:1 (good) in the light, reported to the owner (B270o, 02/01/2027), not asserted
  const words = [
    ...onSky.flatMap((g) => [[B.ink, g], [B.mute, g]]),
    ...Object.values(B.hue).flatMap((u) => [[u.on, u.bg], [u.mute, u.bg]]),
    [B.key.on, B.key.bg], [B.inkKey.on, B.inkKey.bg], [B.onBad, B.bad],
    ...[B.hue.plain.bg, B.float, B.field, B.tint].flatMap((bg) => [[B.ink, bg], [B.mute, bg]]),
    ...[B.hue.plain.bg, B.float].flatMap((bg) => [[B.good, bg], [B.bad, bg]]),
  ];
  for (const [fg, bg] of words) assert.ok(worst(fg, bg, sky) >= 4.5, `${tag} ${fg} on ${bg}: ${worst(fg, bg, sky).toFixed(2)}:1`);
}

// 2. The hold-to-start cookie: wave 0 is a circle of radius size/2, a wave stays inside it, same commands either way.
const { cookiePath } = require('../src/components/home/MorphStart.tsx');
const pts = (d) => [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(([, x, y]) => [+x, +y]);
const circle = pts(cookiePath(80, 0, 50)), cookie = pts(cookiePath(80, 0.09, 50));
assert.equal(circle.length, 108); assert.equal(cookie.length, 108, 'both outlines interpolate point by point');
assert.ok(circle.every(([x, y]) => Math.abs(Math.hypot(x - 50, y - 50) - 40) < 0.02), 'wave 0: a circle');
const reach = cookie.map(([x, y]) => Math.hypot(x - 50, y - 50));
assert.ok(Math.max(...reach) <= 40.02 && Math.max(...reach) - Math.min(...reach) > 6, `a wave: lobes inside the circle, cut more than 6 px deep (${Math.min(...reach).toFixed(1)}..${Math.max(...reach).toFixed(1)})`);
assert.match(cookiePath(80, 0.09), / Z$/, 'closed');

// 3. The tab bar: five tabs, one selected; glass only in B.
const { BottomTabBar } = require('../src/navigation/TabBar.tsx');
const names = [['HomeTab', 'Hôm nay'], ['TrackingTab', 'Ca làm'], ['TasksTab', 'Công việc'], ['PayTab', 'Lương'], ['ProfileTab', 'Tôi']];
const routes = names.map(([name]) => ({ key: `${name}-k`, name }));
const descriptors = Object.fromEntries(names.map(([name, title]) => [`${name}-k`, { options: { title } }]));
const bar = renderToStaticMarkup(h(BottomTabBar, { state: { index: 1, routes }, descriptors, navigation: { emit: () => ({}), navigate() {} } }));
assert.equal((bar.match(/role="tab"/g) || []).length, 5, `${tag} five tabs`);
assert.equal((bar.match(/aria-selected="true"/g) || []).length, 1, `${tag} one current tab`);
assert.equal(bar.includes('<blur-view>'), KIEU === 'b', `${tag} the bar is glass only in B`);

// 4. Hôm nay's action stub before the shift: A holds a shape, C the gold plate, D the pearl pill, the others slide; the same
// accessible "Bắt đầu ca" button.
const { HomeAction } = require('../src/components/home/HomeDashboard.tsx');
const stubProps = { status: 'NO_SHIFT', elapsed: '00:00:00', loading: false, canStart: true, shiftStart: null, breakMinutes: 0, onStart() {}, onCheckin() {}, onNavigate() {} };
const stubMarkup = renderToStaticMarkup(h(HomeAction, stubProps));
assert.match(stubMarkup, /aria-label="Bắt đầu ca"/, `${tag} one start button for screen readers`);
if (KIEU === 'a' || KIEU === 'c' || KIEU === 'd') {
  assert.match(stubMarkup, />Giữ để vào ca</, `${tag} hold to start`);
  assert.doesNotMatch(stubMarkup, /Trượt để vào ca/);
  if (KIEU === 'a') assert.match(stubMarkup, /<svg-path d="M[\d.]+ [\d.]+ L/, `${tag} the cookie is drawn`);
  else assert.doesNotMatch(stubMarkup, /<svg-path/, `${tag} the plate is a plain block, no drawn shape`);
  // D: the slimmed Hôm nay has no attendance card, so its stub (the one with the hours) carries the day ring and its pearl;
  // in the shift the check-in is the pearl button, and from the end of the shift the stub holds "Giữ để kết thúc ca"
  if (KIEU === 'd') {
    const slim = { ...stubProps, hours: '07:30 – 17:30' };
    // H: the keys stand in the page under the shift block, which carries the day ring, so HomeAction draws no head
    if (H) assert.doesNotMatch(renderToStaticMarkup(h(HomeAction, slim)), /<svg-path/, `${tag} no ring on the keys`);
    else assert.match(renderToStaticMarkup(h(HomeAction, slim)), /<svg-path d="M[\d.]+ [\d.]+ A/, `${tag} the day ring is drawn on the slimmed stub`);
    assert.match(renderToStaticMarkup(h(HomeAction, { ...slim, canStart: false })), /aria-disabled="true"/, `${tag} outside the start window the hold rests`);
    const live = { ...slim, status: 'ACTIVE', shiftStart: Date.now() - 3600000 };
    assert.match(renderToStaticMarkup(h(HomeAction, live)), />Chụp ảnh check-in</, `${tag} in shift: the check-in pearl button`);
    assert.match(renderToStaticMarkup(h(HomeAction, { ...live, endOpen: true, onEnd() {} })), />Giữ để kết thúc ca</, `${tag} end of shift: hold to end`);
  }
} else {
  assert.match(stubMarkup, /Trượt để vào ca/, `${tag} slide to start`);
  assert.doesNotMatch(stubMarkup, /Giữ để vào ca/);
}
assert.equal(stubMarkup.includes('<blur-view>'), KIEU === 'b', `${tag} the stub is glass only in B`);
assert.match(renderToStaticMarkup(h(HomeAction, { ...stubProps, status: 'ACTIVE', shiftStart: Date.now() - 3600000 })), /Check-in ảnh/, `${tag} in shift: check-in, same as today`);

// 5. The newest payslip: in B the bars across the card, every amount hidden (and the bars empty) until the eye is pressed.
const { SalaryCard } = require('../src/screens/SalaryListScreen.tsx');
const slip = { id: 's12', periodId: 'p12', periodName: 'Kỳ lương tháng 12/2026', month: 12, year: 2026, salaryStatus: 'PUBLISHED', salaryPublishedAt: '2027-01-05T02:00:00Z',
  totalIncome: 12345000, totalOther: 500000, totalDeduction: 1600000, netSalary: 11245000, actualWorkDays: 25, standardWorkDays: 26 };
const pay = renderToStaticMarkup(h(SalaryCard, { item: slip, isNew: true, index: 0, onPress() {} }));
for (const amount of ['12.345.000', '500.000', '1.600.000', '11.245.000']) assert.ok(!pay.includes(amount), `${tag} ${amount} stays hidden`);
assert.match(pay, /thực lĩnh đang ẩn/, `${tag} the card says the amount is hidden`);
if (KIEU === 'b') {
  assert.match(pay, /data-testid="pay-bars"/, `${tag} the bars are drawn`);
  assert.match(pay, /aria-label="Biểu đồ lương, số tiền đang ẩn"/, `${tag} the bars say they are hidden`);
  for (const label of ['Thu nhập', 'Phụ cấp khác', 'Khấu trừ', 'Thực lĩnh']) assert.match(pay, new RegExp(`>${label}<`), `${tag} bar ${label}`);
  assert.equal((pay.match(/width:0%/g) || []).length, 4, `${tag} hidden: all four bars empty, no proportions shown`);
  const noOther = renderToStaticMarkup(h(SalaryCard, { item: { ...slip, totalOther: 0 }, isNew: false, index: 0, onPress() {} }));
  assert.doesNotMatch(noOther, />Phụ cấp khác</, `${tag} no other pay: no empty bar for it`);
} else {
  assert.doesNotMatch(pay, /pay-bars/, `${tag} the bars belong to B`);
}
console.log(`ok ${KIEU}${H ? ' H' : ''}${TOI ? ' (tối)' : ''}: tokens, cookie, tab bar, Hôm nay stub, payslip`);
