// The app's mark (the company's gold dragon holding a lime pearl, on ink): one drawing for the app and the icon files,
// the moving mark and the launch picture render and follow the motion rules, the icon files and app.config.js carry it.
// Run: node tests/brand-logo.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const mobile = path.resolve(__dirname, '..');
const repo = path.resolve(mobile, '../..');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const RN = require('react-native-web');
const Module = require('node:module');
const original = Module._load;
const tag = (name) => (props) => React.createElement(name, props);
Module._load = function (id, parent, main) {
  if (id === 'react') return React;
  if (id === 'react-native') return RN;
  if (id === 'react-native-svg') return { __esModule: true, default: ({ width, height, viewBox, children }) => React.createElement('svg', { width, height, viewBox }, children),
    Path: tag('path'), Circle: tag('circle'), Defs: tag('defs'), LinearGradient: tag('linearGradient'), Stop: tag('stop') };
  return original.call(this, id, parent, main);
};

const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');
const mark = JSON.parse(read(mobile, 'src/components/brand/logoMark.json'));
const shape = require('../src/components/brand/logoShape.ts');
const { fresh, theme } = require('../src/theme');
const Intro = require('../src/components/brand/LaunchIntro.tsx');

// 1. One drawing: the app and the icon generator both read logoMark.json; colours and launch sizes agree.
assert.equal(shape.LOGO_BOX, 64);
assert.equal(shape.LOGO_DRAGON, mark.dragon);
assert.deepEqual(shape.LOGO_PEARL, mark.pearl);
assert.deepEqual(shape.LOGO_DRAGON_BOX, mark.dragonBox);
const generator = read(repo, 'scripts/generate-mobile-brand.cjs');
assert.match(generator, /const mark = require\(path\.resolve\('apps\/mobile\/src\/components\/brand\/logoMark\.json'\)\);/, 'the generator draws the same file as the app');
const fromGenerator = (name) => {
  const line = generator.match(new RegExp(`^const ${name} = (.+?);(?:\\s*//.*)?$`, 'm'));
  assert.ok(line, `scripts/generate-mobile-brand.cjs declares ${name}`);
  return new Function(`return (${line[1]});`)();
};
assert.deepEqual(fromGenerator('GOLD'), [...shape.LOGO_GOLD], 'the same gold');
assert.equal(fromGenerator('LIME'), fresh.glow, 'the pearl is the app lime');
assert.equal(fromGenerator('INK'), fresh.dock, 'the ground is the app ink');
assert.match(generator, new RegExp(`const LAUNCH_MARK = ${Intro.LAUNCH_MARK_SIZE}, LAUNCH_DISC = ${Intro.LAUNCH_DISC_SIZE};`), 'the splash image has the proportions of the launch picture');
console.log('✓ 1. The app and scripts/generate-mobile-brand.cjs draw one file, logoMark.json');

// 2. The drawing: a closed dragon inside the box, the pearl in front of it, everything inside the adaptive-icon safe zone.
assert.match(mark.dragon, /^M[\d. ]+(L[\d. ]+)+Z$/, 'one closed ring of straight pieces');
const points = mark.dragon.slice(1, -1).split('L').map((p) => p.split(' ').map(Number));
assert.ok(points.length > 120, `the trace keeps its detail (${points.length} points)`);
assert.ok(points.every(([x, y]) => x >= 2 && x <= 62 && y >= 2 && y <= 62), 'the dragon stays inside the box with a margin');
const box = mark.dragonBox;
assert.ok(Math.abs(Math.min(...points.map((p) => p[0])) - box.x) < 0.02 && Math.abs(Math.max(...points.map((p) => p[0])) - (box.x + box.width)) < 0.02, 'dragonBox is the real width of the dragon');
const pearl = mark.pearl;
assert.ok(pearl.x > 32 && pearl.x + pearl.r <= 62 && pearl.y > 20 && pearl.y < 40, 'the pearl sits to the right, at the height of the mouth');
assert.ok(!points.some(([x, y]) => Math.hypot(x - pearl.x, y - pearl.y) < pearl.r + 0.6), 'the pearl touches no part of the dragon');
const reach = Math.max(...points.map(([x, y]) => Math.hypot(x - 32, y - 32)), Math.hypot(pearl.x - 32, pearl.y - 32) + pearl.r);
assert.ok(reach * 9.2 <= 313, `at 9.2 px per unit the mark stays inside the adaptive icon's safe zone (reach ${reach.toFixed(1)} units)`);
assert.match(generator, /const foreground = `\$\{open\}\$\{defs\}\$\{placed\(9\.2\)\}<\/svg>`;/);
console.log(`✓ 2. The dragon is one closed ring of ${points.length} points; the pearl is in front of its mouth; safe-zone reach ${reach.toFixed(1)} units`);

// 3. Still picture and moving mark render.
const Logo = require('../src/components/FieldPulseLogo.tsx');
const LogoMotion = require('../src/components/brand/LogoMotion.tsx');
const count = (html, needle) => html.split(needle).length - 1;
const still = renderToStaticMarkup(React.createElement(Logo.default, { size: 64 }));
assert.ok(still.includes(`d="${mark.dragon}"`) && still.includes('linearGradient') && count(still, '<circle') === 1, 'the still mark: the gold dragon and the pearl');
for (const play of ['enter', 'wait', 'done']) {
  const moving = renderToStaticMarkup(React.createElement(LogoMotion.default, { size: 64, play }));
  assert.equal(count(moving, `d="${mark.dragon}"`), play === 'enter' ? 2 : 3, `${play}: the dragon, and a lighter copy per light`);
}
console.log('✓ 3. FieldPulseLogo and LogoMotion render in every play mode');

// 4. Motion rules: native driver only, one timeline per move, Reduce Motion, a short launch picture that never blocks touches.
const motionSrc = read(mobile, 'src/components/brand/LogoMotion.tsx');
const introSrc = read(mobile, 'src/components/brand/LaunchIntro.tsx');
for (const [name, src] of [['LogoMotion', motionSrc], ['LaunchIntro', introSrc]]) {
  assert.doesNotMatch(src, /useNativeDriver:\s*false/, `${name}: nothing runs on the JS thread`);
  assert.doesNotMatch(src, /react-native-reanimated|createAnimatedComponent/, `${name}: transforms and opacity only`);
}
assert.match(motionSrc, /useReduceMotion\(\)/, 'the mark follows Reduce Motion');
assert.match(motionSrc, /if \(reduceMotion\) \{\s*v\.live\.setValue\(0\);\s*v\.line\.setValue\(play === 'wait' \? 0 : 1\);/, 'Reduce Motion: no loops, the timeline jumps to its end');
assert.doesNotMatch(introSrc, /Animated\.(timing|spring|loop)\(/, 'the launch picture has no animation of its own: it reads the mark\'s timeline');
assert.match(motionSrc, /const native = \{ useNativeDriver: true, isInteraction: false \} as const;/);
assert.match(motionSrc, /const run = \(value: Animated\.Value, duration: number\) => Animated\.timing\(value, \{ toValue: 1, duration, easing: Easing\.linear, \.\.\.native \}\);/);
assert.match(motionSrc, /const cycle = \(value: Animated\.Value, period: number\) => Animated\.loop\(run\(value, period\)\);/, 'each loop is one native timing, so it keeps running while JS is busy');
assert.doesNotMatch(motionSrc, /Animated\.(delay|sequence|parallel|spring|stagger)\(/, 'no step of the mark waits on a JS timer or callback: one timeline per move');
const M = LogoMotion.LOGO_MOTION;
for (const keys of [['wipeFrom', 'wipeTo'], ['shineFrom', 'shineTo'], ['pearlFrom', 'pearlPeak', 'pearlTo'], ['wipeFrom', 'shineFrom', 'pearlFrom', 'ringFrom'], ['glintFrom', 'glintTo', 'waitTravelTo'], ['fadeTo', 'doneFrom', 'doneShineTo', 'leaveFrom', 'donePulseTo']]) {
  const at = keys.map((k) => M[k]);
  assert.ok(at.every((n, i) => n > 0 && n <= 1 && (i === 0 || n > at[i - 1])), `timeline stops in order: ${keys.join(' < ')}`);
}
assert.ok(Intro.LAUNCH_MIN_MS <= 800, 'a fast start is held for less than a second');
assert.ok(M.doneTotal <= 800, `once the first screen is drawn the launch picture is gone in ${M.doneTotal} ms (budget 800)`);
assert.match(introSrc, /const tick = \(\) => \{ left -= 1; if \(left <= 0\) setDrawn\(true\); else frame = requestAnimationFrame\(tick\); \};/, 'the last move waits until the screen draws again after the first screen is mounted');
assert.ok(Intro.LAUNCH_SETTLE_FRAMES >= 2 && Intro.LAUNCH_SETTLE_FRAMES <= 6);
assert.match(introSrc, /const finishing = ready && drawn && held;/);
assert.match(introSrc, /if \(!ready\) return;\s*const timer = setTimeout\(leave, LAUNCH_GIVE_UP_MS\);\s*return \(\) => clearTimeout\(timer\);/, 'last resort: the picture leaves on a plain timer even if no frame or animation ever comes');
assert.ok(Intro.LAUNCH_GIVE_UP_MS >= LogoMotion.LOGO_MOTION.doneTotal + 2000 && Intro.LAUNCH_GIVE_UP_MS <= 8000, 'the last resort stays out of the way of a normal start and is still short');
assert.match(introSrc, /<LogoMotion size=\{LAUNCH_MARK_SIZE\} play=\{finishing \? 'done' : 'wait'\} timeline=\{line\} onSettled=\{finishing \? leave : undefined\} \/>/, 'the picture fades on the mark\'s own timeline');
assert.match(introSrc, /line\.interpolate\(\{ inputRange: \[LOGO_MOTION\.leaveFrom, 1\], outputRange: \[0, 1\], extrapolate: 'clamp' \}\)/);
assert.ok(theme.motion.durations.livePulse >= 2400 && theme.motion.durations.livePulse <= 4000, 'the resting ring keeps the live-sign rhythm');
assert.match(motionSrc, /cycle\(v\.loop, theme\.motion\.durations\.livePulse\)/);
assert.match(motionSrc, /if \(!made\.current\) made\.current = build\(size, play === 'enter', timeline\);/, 'animated styles are built once per instance');
assert.match(motionSrc, /export default memo\(LogoMotion\);/, 'a parent re-render does not touch a running loop');
assert.match(introSrc, /pointerEvents=\{finishing \? 'none' : 'auto'\}/, 'while it fades, touches go to the screen underneath');
// hand-over to the first screen: an entrance mounted under the launch picture waits until the picture starts to clear
const launch = require('../src/components/brand/launchState.ts');
const ran = [];
launch.afterLaunchPicture(() => ran.push('no picture'));
assert.deepEqual(ran, ['no picture'], 'with no launch picture up, an entrance starts at once');
launch.launchPictureShown();
launch.afterLaunchPicture(() => ran.push('waited'));
const cancel = launch.afterLaunchPicture(() => ran.push('cancelled'));
cancel();
assert.deepEqual(ran, ['no picture'], 'under the launch picture it waits');
launch.launchPictureLeaving();
launch.launchPictureLeaving();
assert.deepEqual(ran, ['no picture', 'waited'], 'released once when the picture clears; an unmounted entrance is not started');
launch.afterLaunchPicture(() => ran.push('later visit'));
assert.equal(ran.at(-1), 'later visit');
assert.match(motionSrc, /const cancel = afterLaunchPicture\(\(\) => entrance\.start\(/);
assert.match(introSrc, /useEffect\(\(\) => \{ launchPictureShown\(\); return launchPictureLeaving; \}, \[\]\);/, 'unmounting the launch picture always releases waiting entrances');
const handOver = M.doneTotal * M.leaveFrom - M.enterTotal * M.wipeFrom;
assert.ok(handOver > 0 && handOver < M.doneTotal, `the dragon on Đăng nhập starts to sweep in as the picture starts to clear (released ${handOver} ms into the last move)`);
const intro = renderToStaticMarkup(React.createElement(Intro.default, { ready: false, onDone() {} }));
assert.match(intro, /aria-label="Đang khởi động BLS HUB…"/);
assert.ok(intro.includes(`height="${Intro.LAUNCH_MARK_SIZE}"`) && Intro.LAUNCH_MARK_SIZE < Intro.LAUNCH_DISC_SIZE, 'the launch mark sits inside its ink disc');
assert.match(introSrc, /disc: \{ width: LAUNCH_DISC_SIZE, height: LAUNCH_DISC_SIZE, borderRadius: LAUNCH_DISC_SIZE \/ 2, backgroundColor: fresh\.dock,/);
console.log(`✓ 4. Native-driver motion, one timeline per move, Reduce Motion; the launch picture leaves ${M.doneTotal} ms after the first screen is drawn`);

// 5. App.tsx: the launch picture is on screen (not behind the system splash), boot logic untouched.
const app = read(mobile, 'App.tsx');
assert.match(app, /\{!introDone && <LaunchIntro ready=\{bootStatus === 'ready'\} onShown=\{hideSystemSplash\} onDone=\{\(\) => setIntroDone\(true\)\} \/>\}/);
assert.match(app, /const hideSystemSplash = React\.useCallback\(\(\) => \{ SplashScreen\.hideAsync\(\)\.catch\(\(\) => \{\}\); \}, \[\]\);/, 'the system splash goes as soon as the launch picture is laid out');
assert.doesNotMatch(app, /ActivityIndicator|FieldPulseLogo|boot\.mark/, 'the moving mark is the loader');
assert.ok(app.indexOf("if (bootStatus === 'error')") < app.indexOf('<LaunchIntro'), 'a boot error shows its own screen, without the launch picture');
assert.ok(app.includes('// Keep the splash screen visible') && app.includes('SplashScreen.preventAutoHideAsync()'));
assert.equal(count(app, 'SplashScreen.hideAsync()'), 3, 'error path, ready path and the launch picture');
console.log('✓ 5. App.tsx shows the launch picture over the first screen and keeps the boot sequence');

// 6. Đăng nhập: the moving mark sits in the brand row, before (never over) the title.
const login = renderToStaticMarkup(React.createElement(require('../src/components/login/LoginHeader.tsx').default));
assert.ok(login.includes(`d="${mark.dragon}"`) && login.indexOf(mark.dragon) < login.indexOf('BLS HUB') && login.indexOf('BLS HUB') < login.indexOf('Chào ngày mới'));
console.log('✓ 6. Đăng nhập shows the moving mark in the brand row');

// 7. Icon files and app.config.js.
const png = (name) => { const b = fs.readFileSync(path.join(mobile, 'assets', name)); assert.equal(b.toString('latin1', 1, 4), 'PNG', name); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
for (const name of ['icon.png', 'android-icon-foreground.png', 'android-icon-background.png', 'android-icon-monochrome.png', 'splash-icon.png']) assert.deepEqual(png(name), [1024, 1024], name);
assert.deepEqual(png('notification-icon.png'), [96, 96]);
assert.deepEqual(png('favicon.png'), [64, 64]);
for (const name of ['fieldpulse-logo.svg', 'fieldpulse-foreground.svg']) assert.ok(read(mobile, 'assets', name).includes(mark.dragon), `${name} is the dragon`);
const cfg = read(mobile, 'app.config.js');
assert.match(cfg, new RegExp(`adaptiveIcon: \\{\\s*backgroundColor: "${fresh.dock}"`), 'adaptive icon ground: the app ink');
assert.match(cfg, new RegExp(`\\["expo-splash-screen", \\{ backgroundColor: "${fresh.ground}", image: "\\./assets/splash-icon\\.png", imageWidth: ${Intro.LAUNCH_DISC_SIZE} \\}\\]`), 'system splash: the ink disc on the app paper, as wide as the launch picture\'s disc');
assert.match(cfg, /version: "1\.0\.7"/, 'same runtime: the moving mark goes out as an update, the icon with a new APK');
console.log('✓ 7. Icon files regenerated from the dragon; app.config.js has the ink icon ground and the paper splash');

console.log('\nPASS brand-logo: one drawing for app and icons, native-driver motion, launch picture, login header');
