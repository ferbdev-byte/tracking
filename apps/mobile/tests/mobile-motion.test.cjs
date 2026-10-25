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
  Easing: { linear: value => value }, View: 'View', StyleSheet: { create: styles => styles, absoluteFill: {} },
  Animated: { Value: class { setValue() {} interpolate() { return 0; } }, View: 'AnimatedView',
    timing: (_value, config) => { configs.push(config); return { start: () => starts++, stop: () => stops++ }; }, loop: () => ({ start: () => starts++, stop: () => stops++ }) } };
Module._load = function(id, parent, main) {
  if (id === 'react') return react;
  if (id === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  if (id === 'react-native') return native;
  if (id === 'lucide-react-native') return { MapPin: 'MapPin', Check: 'Check' };
  if (id === '@react-navigation/native') return { useIsFocused: () => focused, useFocusEffect: callback => { const cleanup = callback(); if (cleanup) cleanups.push(cleanup); } };
  if (id === '../../theme/motion') return { useReduceMotion: () => reduced };
  if (id === '../../theme') return { theme: { colors: { border: '#293447', primary: '#FF8248', primaryLight: '#FFAE86', background: '#0B0E14' } } };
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
Module._load = original;
console.log('PASS: floating icon lifecycle, native-driver stagger cleanup and reduced motion');
