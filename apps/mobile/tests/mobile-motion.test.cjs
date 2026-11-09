const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, file);
const Module = require('node:module');
const original = Module._load;
let focused = true, reduced = false, active = 'active', starts = 0, stops = 0, removals = 0;
let cleanups = [];
const configs = [];
const react = { memo: component => component, useCallback: callback => callback, useRef: value => ({ current: value }), useState: value => [value, () => {}], useEffect: effect => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); } };
const native = { AppState: { get currentState() { return active; }, addEventListener: () => ({ remove: () => removals++ }) },
  Easing: { linear: value => value, out: easing => easing, back: () => value => value }, View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity', Platform: { OS: 'android' }, StyleSheet: { create: styles => styles, absoluteFill: {} },
  Animated: { Value: class { setValue() {} interpolate() { return 0; } }, View: 'AnimatedView',
    timing: (_value, config) => { configs.push(config); return { start: () => starts++, stop: () => stops++ }; }, sequence: steps => steps, loop: () => ({ start: () => starts++, stop: () => stops++ }) } };
Module._load = function(id, parent, main) {
  if (id === 'react') return react;
  if (id === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  if (id === 'react-native') return native;
  if (id === 'lucide-react-native') return new Proxy({}, { get: (_target, key) => String(key) });
  if (id === '@react-navigation/native') return { useIsFocused: () => focused, useFocusEffect: callback => { const cleanup = callback(); if (cleanup) cleanups.push(cleanup); } };
  if (id === '../../theme/motion' || id === '../theme/motion') return { useReduceMotion: () => reduced };
  if (id === '../../theme' || id === '../theme') return { motionSpec: { tabDuration: 260 }, theme: { colors: { border: '#E1E5EB', primary: '#1B2F5B', primaryGlow: '#E8EDF7', background: '#F6F7F9', skeletonBase: '#EEF0F4' },
    radius: { sm: 6 }, shadows: { float: {} }, motion: { durations: { shimmer: 1200 }, easing: { linear: value => value } } } };
  // Navigator dependencies that the tab icon does not use.
  if (/^@react-navigation\/(native-stack|bottom-tabs)$/.test(id)) return { createNativeStackNavigator: () => ({}), createBottomTabNavigator: () => ({}) };
  if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ bottom: 0 }) };
  if (id === '@react-native-async-storage/async-storage' || /^\.\.\/(screens|services|api|components|utils)\//.test(id)) return { __esModule: true, default: () => null };
  return original.call(this, id, parent, main);
};
const Orbit = require('../src/components/ui/PulseOrbit.tsx').default;
function mount(props = {}) { cleanups = []; Orbit(props); }
function unmount() { cleanups.forEach(cleanup => cleanup()); }
mount(); assert.equal(starts, 1); unmount(); assert.equal(stops, 1); assert.equal(removals, 1);
assert.ok(configs.every(config => config.useNativeDriver === true && config.isInteraction === false));
for (const mode of ['reduced', 'background', 'unfocused', 'muted']) {
  reduced = mode === 'reduced'; active = mode === 'background' ? 'background' : 'active'; focused = mode !== 'unfocused';
  const before = starts; mount({ muted: mode === 'muted' }); assert.equal(starts, before, mode); unmount();
}
const Reveal = require('../src/components/ui/ScreenReveal.tsx').default;
reduced = false; active = 'active'; focused = true; cleanups = [];
let before = starts;
Reveal({ children: 'content', fill: false, delay: 100 });
assert.equal(starts, before + 1);
assert.equal(configs.at(-1).delay, 100);
assert.equal(configs.at(-1).useNativeDriver, true);
assert.equal(configs.at(-1).isInteraction, false);
before = stops; unmount(); assert.equal(stops, before + 1, 'stop reveal on blur/unmount');
reduced = true; cleanups = []; before = starts;
Reveal({ children: 'content', delay: 100 });
assert.equal(starts, before, 'reduced motion skips entrance and stagger delay');
const Skeleton = require('../src/components/ui/Skeleton.tsx').default;
reduced = false; cleanups = []; before = starts; let firstConfig = configs.length;
Skeleton({});
assert.equal(starts, before + 1, 'skeleton shimmer runs when motion is allowed');
assert.ok(configs.slice(firstConfig).every(config => config.useNativeDriver === true && config.isInteraction === false));
before = stops; unmount(); assert.equal(stops, before + 1, 'skeleton shimmer stops on unmount');
reduced = true; cleanups = []; before = starts;
Skeleton({});
assert.equal(starts, before, 'reduced motion: skeleton is static');
const { TabIcon } = require('../src/navigation/AppNavigator.tsx');
reduced = false; cleanups = []; before = starts; firstConfig = configs.length;
TabIcon({ focused: true, children: 'icon' });
assert.equal(starts, before + 1, 'selected tab settles with motion allowed');
// Tab bar (09/11/2026): the current tab's pill stretches open with a small overshoot in 240 ms, native driver.
assert.deepEqual([configs.at(-1).duration, configs.at(-1).useNativeDriver, configs.at(-1).isInteraction], [240, true, false]);
before = stops; unmount(); assert.equal(stops, before + 1, 'tab motion stops on change/unmount');
reduced = true; cleanups = []; before = starts;
TabIcon({ focused: true, children: 'icon' });
assert.equal(starts, before, 'reduced motion: tab selection is static');
Module._load = original;
console.log('PASS: floating icon lifecycle, native-driver stagger cleanup, skeleton shimmer, tab selection and reduced motion');
