const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/lib/gfx.ts'), 'utf8');
function fixture() {
  let now = 0, id = 0, callbacks = 0, maxPending = 0;
  const frames = new Map(), storage = new Map(), events = new Map();
  class GL {}
  const document = { hidden: false, createElement: () => ({ getContext: () => new GL() }), addEventListener: (name, cb) => events.set(name, cb), removeEventListener: name => events.delete(name) };
  const module = { exports: {} };
  const context = { module, exports: module.exports, console, document, navigator: { hardwareConcurrency: 8, deviceMemory: 8 }, localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }, performance: { now: () => now }, WebGLRenderingContext: GL, WebGL2RenderingContext: GL, requestAnimationFrame: cb => { frames.set(++id, cb); maxPending = Math.max(maxPending, frames.size); return id; }, cancelAnimationFrame: id => frames.delete(id) };
  context.window = { WebGL2RenderingContext: GL, devicePixelRatio: 2 };
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, context);
  return { gfx: module.exports, step(count, fps = 30) { for (let i = 0; i < count; i++) { now += 1000 / fps; const batch = [...frames.values()]; frames.clear(); for (const cb of batch) { callbacks++; cb(now); } } }, hide(value) { document.hidden = value; events.get('visibilitychange')?.(); }, stats: () => ({ callbacks, maxPending, pending: frames.size, tier: module.exports.getGfxState().tier, dpr: module.exports.getGfxState().dpr }) };
}
const f = fixture(); f.gfx.getGfxState();
const stops = Array.from({ length: 5 }, () => f.gfx.createFpsWatchdog());
f.step(61);
const first = f.stats();
if (process.argv.includes('--measure')) { console.log(JSON.stringify(first)); process.exit(0); }
assert.equal(first.maxPending, 1, 'all consumers must share a single frame monitor');
assert.equal(first.tier, 'medium', 'effective tier must remain downgraded after reading state');
assert.equal(first.dpr, 1.5);
stops[0](); assert.equal(f.stats().pending, 1, 'one consumer cannot stop the others');
f.step(61); assert.equal(f.stats().tier, 'low');
f.step(61); assert.equal(f.stats().tier, 'off', 'sustained low FPS must reach the existing static fallback');
assert.equal(f.stats().pending, 0);
f.gfx.setGfxSetting('high'); assert.equal(f.stats().tier, 'high', 'explicit user quality choice is preserved');
assert.equal(f.stats().pending, 0, 'manual quality does not run automatic monitoring');
f.gfx.setGfxSetting('auto'); assert.equal(f.stats().pending, 1);
f.hide(true); assert.equal(f.stats().pending, 0, 'hidden tabs must not run the monitor');
f.step(100); f.hide(false); assert.equal(f.stats().pending, 1);
f.step(120, 60); assert.equal(f.stats().tier, 'high', 'hidden time must not trigger a false downgrade');
for (const stop of stops) stop(); assert.equal(f.stats().pending, 0);
const g = fixture(); g.gfx.getGfxState(); const cancel = g.gfx.createFpsWatchdog(); g.step(360, 60); assert.equal(g.stats().tier, 'high', 'smooth devices keep the full scene'); cancel();
console.log('PASS: shared FPS monitor, persistent adaptive quality, manual overrides, hidden-tab pause, cleanup and stable FPS');
