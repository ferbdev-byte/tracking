const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
let updates = 0;
const react = { useState: initial => [initial, () => updates++], useRef: current => ({current}), useEffect() {} };
const noop = () => null;
const source = fs.readFileSync(path.join(__dirname, '../src/app/login/page.tsx'), 'utf8');
const mod = {exports: {}};
vm.runInNewContext(ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}}).outputText, {
 module: mod, exports: mod.exports, process: {env: {}}, require(id) {
  if (id === 'react') return react;
  if (id === 'react/jsx-runtime') return require(id);
  if (id === 'next/navigation') return {useRouter: () => ({push() {}})};
  if (id.endsWith('useGfxQuality')) return {useGfxQuality: () => ({tier: 'high'})};
  if (id.endsWith('useReducedMotion')) return {useReducedMotion: () => false};
  return new Proxy(noop, {get: () => noop});
 }
});
const tree = mod.exports.default();
for (let i = 0; i < 1000; i++) tree.props.onMouseMove({clientX: i % 800, clientY: i % 600, currentTarget: {getBoundingClientRect: () => ({left: 0, top: 0, width: 800, height: 600})}});
console.log(JSON.stringify({pointerEvents: 1000, formStateUpdates: updates}));
assert.equal(updates, 0, 'pointer animation must not rerender the login form');
const scene = fs.readFileSync(path.join(__dirname, '../src/components/three/scenes/CommandCenterGlobe.tsx'), 'utf8');
assert.ok(!scene.includes('new THREE.BufferGeometry()'), 'arc geometries must use managed stable buffers');
console.log('PASS: pointer render budget and managed arc buffers');
// Exercise the actual logo effect: pointer remains live without React rendering.
const ticker = new Set(), calls = [], effects = [];
const pointer = {current: {x: 0, y: 0}};
const logoReact = {useState: () => [false, () => {}], useRef: () => ({current: value => calls.push(value)}), useEffect(fn, deps) { if (deps?.[0] === pointer) effects.push(fn); }};
const logoMod = {exports: {}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/components/login/AnimatedLogo.tsx'), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}}).outputText, {
 module: logoMod, exports: logoMod.exports, document: {hidden: false}, require(id) {
  if (id === 'react') return logoReact;
  if (id === 'react/jsx-runtime') return require(id);
  if (id === 'gsap') return {__esModule: true, default: {ticker: {add: fn => ticker.add(fn), remove: fn => ticker.delete(fn)}}};
  if (id.endsWith('useGfxQuality')) return {useGfxQuality: () => ({tier: 'high'})};
  if (id.endsWith('useReducedMotion')) return {useReducedMotion: () => false};
  return new Proxy(noop, {get: () => noop});
 }
});
logoMod.exports.default({mousePosRef: pointer});
assert.equal(effects.length, 1);
const cleanup = effects[0]();
assert.equal(ticker.size, 1);
for (const fn of ticker) fn();
assert.equal(calls.length, 4);
for (const fn of ticker) fn();
assert.equal(calls.length, 4, 'idle pointer must not restart tilt tweens');
pointer.current = {x: .5, y: -.25};
for (const fn of ticker) fn();
assert.deepEqual(calls.slice(-4), [3, 6, -1.75, .875]);
cleanup(); assert.equal(ticker.size, 0, 'unmount must remove the animation listener');
console.log('PASS: live logo tilt, idle coalescing and ticker cleanup');
