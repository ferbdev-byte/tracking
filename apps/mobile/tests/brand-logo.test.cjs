// The app's mark: the BLS HUB dragon, idea 2 (the body closed into a ring), approved by the owner on 25/12/2026. Its
// motion is the approved demo's, it runs as Reanimated worklets on the UI thread, it draws only with props that
// react-native-svg passes through, it follows Giảm chuyển động, and it sits on the launch picture, Đăng nhập, Kéo để
// tải lại and Đã check-in. The icon files and app.config.js carry the approved set.
// Run: node tests/brand-logo.test.cjs
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const mobile = path.resolve(__dirname, '..');
const toCommonJs = (src) => ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(toCommonJs(fs.readFileSync(file, 'utf8')), file);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;
const tag = (name, extra) => ({ children, ...props }) => React.createElement(name, { ...extra, ...props }, children);
const sharedValues = [], frameCallbacks = [], animatedProps = [];
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'expo-haptics') return {};
  if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 30, bottom: 0, left: 0, right: 0 }) };
  if (id === 'react-native-reanimated') return { __esModule: true,
    default: { createAnimatedComponent: (C) => ({ animatedProps: live, ...rest }) => React.createElement(C, { ...rest, ...live }) },
    useSharedValue: (value) => { const sv = { value }; sharedValues.push(sv); return sv; },
    useAnimatedProps: (updater) => { const live = updater(); animatedProps.push(live); return live; },
    useFrameCallback: (cb) => { frameCallbacks.push(cb); } };
  if (id === 'react-native-svg') return { __esModule: true, default: tag('svg', { xmlns: 'http://www.w3.org/2000/svg' }), G: tag('g'), Path: tag('path'),
    Circle: tag('circle'), Defs: tag('defs'), LinearGradient: tag('linearGradient'), RadialGradient: tag('radialGradient'), Stop: tag('stop'), ClipPath: tag('clipPath') };
  return original.call(this, id, parent, main);
};
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');
const D = require('../src/components/brand/dragon.ts');
const steps = (s, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) D.stepRig(s, 1 / 60); return s; };

// 1. The motion is the approved demo's, step for step.
const TOUR = [[3, 'tap'], [4.5, 'checkIn'], [8, 'checkOut'], [11, 'offline'], [15, 'idle'], [17, 'loading'], [21, 'idle'], [23, 'tap']];
function tour(reduce, each) {
  const s = D.makeRig('intro', 'idle', reduce);
  for (let i = 1; i <= 26 * 60; i++) {
    for (const [when, name] of TOUR) if (i === Math.round(when * 60)) D.enterState(s, name);
    D.stepRig(s, 1 / 60);
    each(s, i);
  }
}
const fingerprint = (reduce) => {
  const h = crypto.createHash('sha256');
  tour(reduce, (s) => h.update(`${s.name}${D.CHANNELS.map((k) => String(s.v[k])).join(',')}|${[s.orbit, s.mane, s.burstK, s.burstAmt].map(String).join(',')}\n`));
  return h.digest('hex').slice(0, 16);
};
// Recorded from the approved demo (C:/Orca/_tam/b241/demo/rig.js, ring body) over this tour, and again for B240e (owner chose
// icon D with the launch animation, 26/12/2026 08:41): Mở app now starts on the system splash's picture instead of fading
// in and coiling along its ring; the rest moves as in the demo. A change here changes what the owner approved: re-record
// only with a new approval.
assert.equal(fingerprint(false), '63a4727f246c5835', 'every channel of every frame moves as approved');
assert.equal(fingerprint(true), '9cfe93acf8aa1bc6', 'under Giảm chuyển động too');
let rings = 0;
tour(false, (s) => { rings = Math.max(rings, s.rl.filter((l) => l > 0).length); });
assert.ok(rings < 5, `the ring pool (5) never fills on the tour, so no ring is cut short (at most ${rings} at once)`);
console.log(`✓ 1. The motion is the approved one (the B241 demo, Mở app starting on the splash; fingerprints match), at most ${rings} rings at once`);

// 2. States: one-shots go back to Nghỉ, the screen's state waits for a one-shot, taps, the two bridges, Giảm chuyển động.
for (const [name, length] of [['intro', 2.6], ['tap', 1.25], ['checkIn', 2.9], ['checkOut', 2.3]]) {
  const s = steps(D.makeRig(name, 'idle', false), length - 0.05);
  assert.equal(s.name, name, `${name} lasts ${length} s`);
  assert.equal(steps(s, 0.1).name, 'idle', `${name} ends in Nghỉ`);
}
assert.ok(D.INTRO_CAUGHT_MS < D.INTRO_MS && D.INTRO_MS === 2600);
const caught = steps(D.makeRig('intro', 'idle', false), D.INTRO_CAUGHT_MS / 1000);
assert.ok(Math.abs(caught.v.pearlY) < 5 && caught.v.light > 0.9 && caught.v.jaw < 0.05, 'Mở app: by INTRO_CAUGHT_MS the pearl is in the shut mouth and lit');
const s = D.makeRig('intro', 'idle', false);
D.tick(s, 16, 'loading', false, 0);
assert.equal(s.name, 'intro', 'a lasting state (Đang tải) waits for the entrance');
D.tick(s, 16, 'loading', false, 1);
assert.equal(s.name, 'intro', 'a touch does not cut the entrance short');
for (let i = 0; i < 170; i++) D.tick(s, 16, 'loading', false, 1);
assert.equal(s.name, 'loading', 'after the entrance the screen\'s state shows');
D.tick(s, 16, 'loading', false, 2);
assert.equal(s.name, 'tap', 'a touch makes the dragon hop');
for (let i = 0; i < 90; i++) D.tick(s, 16, 'loading', false, 2);
assert.equal(s.name, 'loading', 'and it goes back to the screen\'s state');
D.tick(s, 1000, 'checkIn', false, 2);
assert.equal(s.name, 'checkIn', 'a one-shot starts at once');
assert.ok(s.T < 5.5, 'a frame moves at most 50 ms, however long the phone stalled');
const loaded = steps(D.makeRig('loading', 'loading', false), 2.5);
assert.ok(loaded.v.orbitMix > 0.95, 'Đang tải: the pearl circles inside the coil');
D.enterState(loaded, 'idle');
assert.ok(steps(loaded, D.LOADED_MS / 1000).v.orbitMix < 0.02, 'Tải xong: within LOADED_MS the pearl is back in the mouth');
const back = steps(D.makeRig('offline', 'offline', false), 3);
assert.ok(back.v.light < 0.1 && back.v.sig > 0.99, 'Mất mạng: grey pearl, the signal arcs show');
D.enterState(back, 'idle');
let cheer = 0, ringed = false;
for (let i = 0; i < 54; i++) { D.stepRig(back, 1 / 60); cheer = Math.max(cheer, back.v.eyeHappy); ringed = ringed || back.rl.some((l) => l > 0); }
assert.ok(cheer > 0.9 && ringed && back.v.light > 0.95 && back.v.sig < 0.05, 'Có mạng lại: happy eyes, a ring, the pearl lit again, the arcs gone');
// Giảm chuyển động: no hop, turn, flight, ring or sparkle in any state; the pearl still lights and dims.
const MOVES = ['rootX', 'rootY', 'rootRot', 'pearlX', 'pearlY', 'orbitMix', 'orbitSpeed'];
for (const name of ['intro', 'idle', 'tap', 'checkIn', 'checkOut', 'offline', 'loading']) {
  const r = D.makeRig(name, 'idle', true);
  for (let i = 0; i < 180; i++) {
    D.stepRig(r, 1 / 60);
    // Mở app holds the splash's picture (the pearl still above) for its first 18 frames (0.3 s), then the pearl is in the mouth
    for (const k of MOVES) assert.equal(r.v[k], name === 'intro' && k === 'pearlY' && i < 18 ? -620 : 0, `Giảm chuyển động, ${name}: ${k} stays still`);
    assert.ok(r.v.swim === 1 && r.rl.every((l) => l === 0) && r.burstK === 1, `Giảm chuyển động, ${name}: coiled, no ring, no sparkle`);
    for (const k of D.CHANNELS) if (!['vis', 'light', 'glow', 'sig'].includes(k)) assert.equal(r.dv[k], 0, `Giảm chuyển động, ${name}: ${k} changes in one step, never in motion`);
  }
}
assert.ok(steps(D.makeRig('intro', 'idle', true), 2).v.light > 0.95 && steps(D.makeRig('offline', 'offline', true), 2).v.light < 0.1, 'Giảm chuyển động: the pearl still lights, and dims when offline');
// The app assumes Giảm chuyển động until the phone answers (src/theme/motion.ts): an entrance just begun then restarts with motion.
const late = D.makeRig('intro', 'idle', true);
for (let i = 0; i < 4; i++) {
  D.tick(late, 16, 'idle', true, 0);
  assert.ok(late.v.pearlY === -620 && late.v.eyeOpen === 0.3, 'until the phone answers, the splash\'s picture holds: the pearl never snaps into the mouth and back');
}
D.tick(late, 16, 'idle', false, 0);
assert.ok(late.name === 'intro' && late.t < 0.02 && late.v.pearlY < -600 && late.v.eyeOpen === 0.3, 'the entrance starts again from the splash\'s picture');
const later = steps(D.makeRig('intro', 'idle', true), 0.5);
D.tick(later, 16, 'idle', false, 0);
assert.ok(later.t > 0.45, 'an entrance well under way is not restarted');
console.log('✓ 2. One-shots end in Nghỉ, the screen\'s state waits for them, taps, Có mạng lại, Tải xong, Giảm chuyển động');

// 3. Frames: only props react-native-svg passes through (a settled value goes back through React), numbers finite, paths well formed.
const PASS = new Set(['d', 'opacity', 'cx', 'cy', 'r', 'strokeWidth']);
const PATH = /^(?:[MLQCAZ](?:-?\d+(?:\.\d+)?(?:[ ,]-?\d+(?:\.\d+)?)*)?)+$/;
let parts = null, frames = 0, prev = null, kept = 0;
for (const reduce of [false, true]) {
  tour(reduce, (r) => {
    const f = D.rigFrame(r, prev);
    if (!parts) parts = Object.keys(f).sort();
    assert.deepEqual(Object.keys(f).sort(), parts, 'every frame has every part');
    for (const [part, props] of Object.entries(f)) {
      for (const [k, v] of Object.entries(props)) {
        assert.ok(PASS.has(k), `${part}.${k}: not a pass-through prop`);
        if (k === 'd') assert.match(v, PATH, `${part}.d`);
        else assert.ok(Number.isFinite(v), `${part}.${k} = ${v}`);
      }
      if (prev && prev[part] === props) kept += 1;
    }
    if (reduce) assert.ok(D.RING_KEYS.every((k) => f[k].opacity === 0) && f.sparkG.opacity === 0 && f.orbitG.opacity === 0, `Giảm chuyển động (${r.name}, from ${r.from}): no ring, sparkle or trail is drawn`);
    prev = f;
    frames += 1;
  });
}
assert.ok(kept > frames * 4, `hidden parts keep their props object, so Reanimated sends no update for them (${kept} kept)`);
console.log(`✓ 3. ${frames} frames of ${parts.length} parts: pass-through props only, finite numbers, well-formed paths`);

// 4. Worklets: built by the app's Babel plugin, dragon.ts loads (no worklet calls one declared after it), every function a
// worklet calls is a worklet, captured data is never written, and on a separate runtime it moves exactly as on JS.
const babel = require('@babel/core');
const file = path.join(mobile, 'src/components/brand/dragon.ts');
const built = babel.transformSync(read(file), { filename: file, babelrc: false, configFile: false, presets: [require.resolve('@babel/preset-typescript')],
  plugins: [require.resolve('react-native-reanimated/plugin'), require.resolve('@babel/plugin-transform-modules-commonjs')] }).code;
const W = { exports: {} };
new Function('module', 'exports', 'require', built)(W, W.exports, require);
for (const name of ['tick', 'rigFrame', 'enterState', 'substep', 'stepRig']) assert.ok(W.exports[name].__workletHash, `${name} is a worklet`);
const ui = vm.createContext({});
const freeze = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
const made = new Map();
function onUi(fn, by) {
  assert.equal(typeof fn, 'function', `${by} captures something that is not there yet (declared later?)`);
  assert.ok(fn.__workletHash && fn.__initData, `${by} calls ${fn.name || 'a function'}, which is not a worklet: the UI thread cannot run it`);
  if (made.has(fn.__workletHash)) return made.get(fn.__workletHash);
  const closure = {};
  const f = vm.runInContext(`"use strict"; (${fn.__initData.code})`, ui).bind({ __closure: closure });
  made.set(fn.__workletHash, f);
  for (const [k, v] of Object.entries(fn.__closure || {})) {
    closure[k] = typeof v === 'function' ? onUi(v, fn.name) : v === undefined ? assert.fail(`${fn.name}: captures ${k} before it is set`) : freeze(vm.runInContext(`(${JSON.stringify(v)})`, ui));
  }
  return f;
}
const uiTick = onUi(W.exports.tick, 'LogoMotion'), uiFrame = onUi(W.exports.rigFrame, 'LogoMotion');
for (const reduce of [false, true]) {
  const js = D.makeRig('intro', 'idle', reduce), there = vm.runInContext(`(${JSON.stringify(D.makeRig('intro', 'idle', reduce))})`, ui);
  let jsFrame = null, uiFrameNow = null, want = 'idle', taps = 0;
  for (let i = 1; i <= 26 * 60; i++) {
    for (const [when, name] of TOUR) if (i === Math.round(when * 60)) { if (name === 'tap') taps += 1; else want = name; }
    D.tick(js, 1000 / 60, want, reduce, taps);
    jsFrame = D.rigFrame(js, jsFrame);
    uiTick(there, 1000 / 60, want, reduce, taps);
    uiFrameNow = uiFrame(there, uiFrameNow);
    if (i % 30 === 0) assert.equal(JSON.stringify(uiFrameNow), JSON.stringify(jsFrame), `worklet run = JS run at frame ${i}`);
  }
}
console.log(`✓ 4. ${made.size} worklets from the Reanimated plugin load, call only worklets, never write captured data, and draw as on JS`);

// 5. LogoMotion: the drawing animates every part of the frame through animatedProps, and the frame callback drives the rig.
const LogoMotion = require('../src/components/brand/LogoMotion.tsx').default;
const motionSrc = read(mobile, 'src/components/brand/LogoMotion.tsx');
const count = (html, needle) => html.split(needle).length - 1;
sharedValues.length = frameCallbacks.length = animatedProps.length = 0;
const html = renderToStaticMarkup(React.createElement(LogoMotion, { size: 64 }));
const frameSv = sharedValues.find((sv) => sv.value && sv.value.body), rigSv = sharedValues.find((sv) => sv.value && sv.value.v);
assert.ok(frameSv && rigSv && frameCallbacks.length === 1);
const used = new Set(animatedProps.map((live) => Object.keys(frameSv.value).find((k) => frameSv.value[k] === live)));
assert.deepEqual([...used].sort(), parts, 'each part of the frame is drawn, and nothing else is animated');
assert.ok(count(html, '<path') > 40 && html.includes('width="64"') && html.includes('viewBox="0 0 1024 1024"'));
assert.match(motionSrc, /<View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style=\{box\}>/, 'decorative: hidden from TalkBack and VoiceOver');
assert.match(motionSrc, /<Pressable accessible=\{false\} importantForAccessibility="no-hide-descendants"/, 'the tappable one too: a touch is a treat, never the only way to do something');
assert.doesNotMatch(motionSrc, /\bmatrix\b|transform:|useAnimatedStyle/, 'no animated transform: React would drop it once the value settles');
const first = frameSv.value;
sharedValues.find((sv) => sv.value === true).value = false; // a phone without Giảm chuyển động (a server render assumes it on)
for (let i = 0; i < 60; i++) frameCallbacks[0]({ timeSincePreviousFrame: 1000 / 60 });
assert.ok(rigSv.value.T > 0.95 && frameSv.value !== first && frameSv.value.body.d !== first.body.d, 'the frame callback steps the rig and draws a new frame');
rigSv.value.v = null;
assert.doesNotThrow(() => frameCallbacks[0]({ timeSincePreviousFrame: 16 }), 'a fault in the rig does not escape the frame callback');
assert.equal(rigSv.value.dead, true, 'it stops the motion where it is');
assert.match(motionSrc, /A\.useFrameCallback\(\(info\) => \{\s*'worklet';\s*const s = rig\.value;\s*if \(s\.dead\) return;\s*try \{\s*tick\(s, info\.timeSincePreviousFrame \?\? 1000 \/ 60, want\.value, calm\.value, taps\.value\);\s*frame\.value = rigFrame\(s, frame\.value\);/,
  'the UI-thread callback calls only the rig\'s worklets');
assert.match(motionSrc, /const reduce = useReduceMotion\(\);/, 'it follows Giảm chuyển động');
assert.match(motionSrc, /export default memo\(LogoMotion\);/);
assert.match(motionSrc, /void hapticFeedback\.touch\(\);/, 'a touch is felt');
console.log(`✓ 5. LogoMotion animates the ${parts.length} parts through animatedProps; the frame callback steps the rig and survives a fault`);

// 6. Launch picture: the system splash hands over at the same size, Mở app plays, a slow start shows Đang tải, never stuck.
const Intro = require('../src/components/brand/LaunchIntro.tsx');
const introSrc = read(mobile, 'src/components/brand/LaunchIntro.tsx');
assert.equal(Intro.LAUNCH_MARK_SIZE, Math.round((112 * 0.996) / D.DRAGON_FIT), 'the dragon keeps the size it had on the B241 splash disc');
assert.equal(Intro.LAUNCH_MARK_SIZE, 97);
// B240e: the system splash (assets/splash-icon.png) is Mở app's first frame, the same with or without Giảm chuyển động.
for (const reduce of [false, true]) {
  const v = D.makeRig('intro', 'idle', reduce).v;
  assert.ok(v.vis === 1 && v.swim === 1 && v.eyeOpen === 0.3 && v.pearlY === -620, 'Mở app starts on the splash\'s picture: coiled, in full view, eyes half open, the pearl still above');
}
assert.equal(JSON.stringify(D.rigFrame(D.makeRig('intro', 'idle', true), null)), JSON.stringify(D.rigFrame(D.makeRig('intro', 'idle', false), null)));
assert.ok(D.INTRO_CAUGHT_MS + Intro.LAUNCH_FADE_MS <= 2000, 'a fast start: the picture is gone within 2 s');
assert.ok(Intro.LAUNCH_MIN_MS <= 800, 'under Giảm chuyển động a fast start is held for less than a second');
assert.ok(Intro.LAUNCH_GIVE_UP_MS >= D.LOADED_MS + Intro.LAUNCH_FADE_MS + 2000 && Intro.LAUNCH_GIVE_UP_MS <= 8000, 'the last resort stays out of the way and is short');
assert.match(introSrc, /setTimeout\(\(\) => setHeld\(true\), reduce \? LAUNCH_MIN_MS : INTRO_CAUGHT_MS\)/, 'the picture stays until the pearl is caught');
assert.match(introSrc, /if \(ready\) return;\s*const timer = setTimeout\(\(\) => setLate\(true\), INTRO_MS\);/, 'a start slower than Mở app turns into Đang tải');
assert.match(introSrc, /<LogoMotion size=\{LAUNCH_MARK_SIZE\} intro state=\{late && !ready \? 'loading' : 'idle'\} \/>/);
assert.match(introSrc, /if \(!ready \|\| !drawn \|\| !held \|\| leaving\) return;\s*const timer = setTimeout\(\(\) => setLeaving\(true\), late \? LOADED_MS : 0\);/, 'after Đang tải the pearl goes back first (Tải xong)');
assert.match(introSrc, /const tick = \(\) => \{ left -= 1; if \(left <= 0\) setDrawn\(true\); else frame = requestAnimationFrame\(tick\); \};/, 'it leaves once the first screen has drawn');
assert.ok(Intro.LAUNCH_SETTLE_FRAMES >= 2 && Intro.LAUNCH_SETTLE_FRAMES <= 6);
assert.match(introSrc, /launchPictureLeaving\(\);\s*const run = Animated\.timing\(fade, \{ toValue: 0, duration: LAUNCH_FADE_MS, useNativeDriver: true \}\);/, 'the first screen\'s entrance starts as the fade starts');
assert.match(introSrc, /if \(!ready\) return;\s*const timer = setTimeout\(\(\) => done\.current\(\), LAUNCH_GIVE_UP_MS\);/, 'last resort: a plain timer removes the picture');
assert.match(introSrc, /pointerEvents=\{leaving \? 'none' : 'auto'\}/, 'while it fades, touches go to the screen underneath');
assert.match(introSrc, /useEffect\(\(\) => \{ launchPictureShown\(\); return launchPictureLeaving; \}, \[\]\);/, 'unmounting always releases waiting entrances');
const launch = require('../src/components/brand/launchState.ts');
const ran = [];
launch.afterLaunchPicture(() => ran.push('no picture'));
launch.launchPictureShown();
launch.afterLaunchPicture(() => ran.push('waited'));
launch.afterLaunchPicture(() => ran.push('cancelled'))();
launch.launchPictureLeaving();
launch.launchPictureLeaving();
assert.deepEqual(ran, ['no picture', 'waited'], 'an entrance under the picture waits for it once; a cancelled one never runs');
sharedValues.length = 0;
const intro = renderToStaticMarkup(React.createElement(Intro.default, { ready: false, onDone() {} }));
assert.match(intro, /aria-label="Đang khởi động BLS HUB…"/);
assert.ok(intro.includes(`width="${Intro.LAUNCH_MARK_SIZE}"`), 'the dragon is drawn at the splash image\'s width');
assert.equal(sharedValues.find((sv) => sv.value && sv.value.v).value.name, 'intro', 'the launch picture opens with Mở app');
// B240e (owner chose icon D, 26/12/2026 08:41): the picture is the system splash's, the dragon with no disc on kiểu C's mist.
assert.match(introSrc, /screen: \{ zIndex: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: FRESH\.c\.ground \}/);
assert.doesNotMatch(introSrc, /LAUNCH_DISC_SIZE|borderRadius|FRESH\['hien-tai'\]/, 'no disc and no paper behind the dragon');
const app = read(mobile, 'App.tsx');
assert.match(app, /\{!introDone && <LaunchIntro ready=\{bootStatus === 'ready'\} onShown=\{hideSystemSplash\} onDone=\{\(\) => setIntroDone\(true\)\} \/>\}/);
assert.match(app, /const hideSystemSplash = React\.useCallback\(\(\) => \{ SplashScreen\.hideAsync\(\)\.catch\(\(\) => \{\}\); \}, \[\]\);/, 'the system splash goes as soon as the launch picture is laid out');
assert.doesNotMatch(app, /ActivityIndicator|FieldPulseLogo|boot\.mark/, 'the dragon is the loader');
assert.ok(app.indexOf("if (bootStatus === 'error')") < app.indexOf('<LaunchIntro'), 'a boot error shows its own screen, without the launch picture');
assert.equal(count(app, 'SplashScreen.hideAsync()'), 3, 'error path, ready path and the launch picture');
console.log(`✓ 6. Launch picture: the ${Intro.LAUNCH_MARK_SIZE} px dragon on the mist, starting on the splash's picture, Mở app, Đang tải and Tải xong, a last resort at ${Intro.LAUNCH_GIVE_UP_MS} ms`);

// 7. The other places: Đăng nhập, Kéo để tải lại on Hôm nay, Đã check-in. Drawing only: no logic or API change around them.
const loginSrc = read(mobile, 'src/components/login/LoginHeader.tsx');
assert.match(loginSrc, /<View style=\{s\.mark\}>\{mode !== 'wait' && <LogoMotion size=\{52\} intro=\{mode === 'intro'\} state=\{online \? 'idle' : 'offline'\} tappable \/>\}<\/View>/, 'Đăng nhập: the dragon fills the ink tile, worried when offline, hops when touched');
assert.match(loginSrc, /const cancel = afterLaunchPicture\(\(\) => setMode\(waited \? 'idle' : 'intro'\)\);/, 'after the launch picture (which played Mở app) it rests; opened straight here it plays Mở app');
assert.match(loginSrc, /require\('@react-native-community\/netinfo'\)\.default;\s*return NetInfo\.addEventListener\(/, 'it follows the network and stops listening on unmount');
const login = renderToStaticMarkup(React.createElement(require('../src/components/login/LoginHeader.tsx').default));
assert.ok(login.indexOf('BLS HUB') < login.indexOf('Chào ngày mới') && !login.includes('<svg'), 'before the launch picture clears, the tile waits empty');
const tracking = read(mobile, 'src/screens/TrackingScreen.tsx');
assert.match(tracking, /<View style=\{\[styles\.successCircle, \{ backgroundColor: successSending \? c\.successTint : c\.warningTint \}\]\}>\s*<LogoMotion size=\{112\} state=\{successSending \? 'checkIn' : 'offline'\} \/>/, 'Đã check-in: Vào ca thành công, or Mất mạng when the photo waits for the network');
assert.doesNotMatch(tracking, /CheckCircle2/);
const home = read(mobile, 'src/screens/HomeScreen.tsx');
assert.match(home, /<\/(?:Animated\.)?ScrollView>\s*(?:\{\/\* Đề xuất B240[\s\S]*?<\/View>\s*)?<RefreshMark refreshing=\{refreshing\} \/>\s*<\/SafeAreaView>;/, 'Hôm nay: the dragon over the pull-to-refresh spinner, last on screen (the ticket stub of the B240 proposal may sit before it; B240b scrolls an Animated.ScrollView)');
assert.match(home, /refreshControl=\{<RefreshControl refreshing=\{refreshing\} onRefresh=\{refresh\}/, 'pull to refresh itself is unchanged');
const RefreshMark = require('../src/components/brand/RefreshMark.tsx');
assert.equal(renderToStaticMarkup(React.createElement(RefreshMark.default, { refreshing: false })), '', 'nothing on screen until a refresh starts');
sharedValues.length = 0;
const pulling = renderToStaticMarkup(React.createElement(RefreshMark.default, { refreshing: true }));
assert.ok(pulling.includes(`width="${RefreshMark.REFRESH_DISC}"`) && sharedValues.find((sv) => sv.value && sv.value.v).value.name === 'loading', 'while refreshing: Đang tải');
assert.ok(RefreshMark.REFRESH_DISC > 40, 'the disc covers Android\'s 40 dp spinner');
console.log('✓ 7. Đăng nhập, Kéo để tải lại and Đã check-in show the dragon; the screens\' logic is unchanged');

// 8. Icon files (the approved set) and app.config.js. B240e icon D: the y2 foreground and monochrome kept; the ground, icon.png
// and splash-icon.png made by C:/Orca/_tam/b240/tools/b240e-anh.cjs (splash-icon.png is Mở app's first frame drawn by
// LogoMotion, so a change to that frame needs a new splash and a new APK).
const ICONS = {
  'icon.png': '5df724178ffc1e9e', 'android-icon-foreground.png': '0bdccc39c9df796b', 'android-icon-background.png': 'e7b18d615688b415',
  'android-icon-monochrome.png': '93c2c7b94d76bbbb', 'splash-icon.png': 'a2fbdb74403b531f',
};
for (const [name, sha] of Object.entries(ICONS)) {
  const b = fs.readFileSync(path.join(mobile, 'assets', name));
  assert.equal(b.toString('latin1', 1, 4), 'PNG', name);
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1024, 1024], name);
  assert.equal(crypto.createHash('sha256').update(b).digest('hex').slice(0, 16), sha, `${name} is the approved file`);
}
const mist = require('../src/theme').FRESH.c.ground; // B240e icon D: kiểu C's mist behind the icon and the splash
const cfg = read(mobile, 'app.config.js');
assert.match(cfg, new RegExp(`adaptiveIcon: \\{\\s*backgroundColor: "${mist}"`), 'adaptive icon ground: the mist');
assert.match(cfg, new RegExp(`\\["expo-splash-screen", \\{ backgroundColor: "${mist}", image: "\\./assets/splash-icon\\.png", imageWidth: ${Intro.LAUNCH_MARK_SIZE} \\}\\]`), 'system splash: Mở app\'s first frame on the mist, as wide as the launch picture\'s dragon');
assert.match(cfg, /version: "1\.0\.8"/, 'B240d: the icons ship in the 1.0.8 APK; the motion and kiểu C reached 1.0.7 phones as an update first');
console.log('✓ 8. Icon files are the approved set; app.config.js has the mist icon ground and the mist splash at the launch picture\'s size');

console.log('\nPASS brand-logo: approved motion, worklets, pass-through props, launch picture, Đăng nhập, Kéo để tải lại, Đã check-in, icons');
