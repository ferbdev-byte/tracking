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
