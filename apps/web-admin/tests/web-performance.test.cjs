const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const vm = require('node:vm'); const ts = require('typescript');
function fixture(hidden = false) {
  const effects = [], warnings = [], frames = new Map(), listeners = new Map();
  let now = 10, frameId = 0, observer;
  class Element { closest() { return { origin: 'https://example.test', pathname: '/other' }; } }
  const document = { hidden, addEventListener: (name, cb) => listeners.set(name, cb), removeEventListener: name => listeners.delete(name) };
  class PerformanceObserver { constructor(cb) { this.cb = cb; observer = this; } observe() {} disconnect() { this.disconnected = true; } }
  const module = { exports: {} };
  const context = { module, exports: module.exports, Element, document, PerformanceObserver, performance: { now: () => now }, location: { origin: 'https://example.test', pathname: '/' }, console: { warn: (...args) => warnings.push(args) }, requestAnimationFrame: cb => { frames.set(++frameId, cb); return frameId; }, cancelAnimationFrame: id => frames.delete(id), require(name) { if (name === 'react') return { useEffect: fn => effects.push(fn), useRef: value => ({ current: value }) }; if (name === 'next/navigation') return { usePathname: () => '/' }; if (name === 'next/web-vitals') return { useReportWebVitals: () => {} }; throw Error(name); } };
  const source = fs.readFileSync(path.join(__dirname, '../src/components/WebPerformance.tsx'), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, context);
  module.exports.default(); const cleanupClick = effects[0](); let cleanupSample = effects[1]();
  return { warnings, frames, document, listeners, restart() { cleanupSample?.(); listeners.get('click')?.({ target: new Element() }); cleanupSample = effects[1](); }, task(duration) { observer.cb({ getEntries: () => [{ duration }] }); }, run(count) { for (let i = 0; i < count; i++) { now += 1000 / 60; const batch = [...frames.values()]; frames.clear(); for (const cb of batch) cb(now); } }, cleanup() { cleanupSample?.(); cleanupClick(); } };
}
const f = fixture(); f.restart(); f.task(120); f.run(125);
assert.equal(f.frames.size, 0, 'sampling must stop after the fixed window');
const result = JSON.parse(f.warnings.find(row => row[0] === '[PERF] route-window')[1]);
assert.ok(result.p95FrameMs < 17 && result.p95FrameMs > 16);
assert.ok(result.clickToFrameMs > 16 && result.clickToFrameMs < 17);
assert.equal(result.longTasks, 1); assert.equal(result.longestTaskMs, 120);
assert.equal(Object.values(result).every(value => value === null || typeof value === 'number'), true, 'diagnostics must contain only numeric timings');
f.cleanup(); assert.equal(f.listeners.size, 0);
const paused = fixture(true); assert.equal(paused.frames.size, 0); paused.cleanup();
const canceled = fixture(); canceled.cleanup(); assert.equal(canceled.frames.size, 0);
console.log('PASS: bounded navigation sampling, click-to-frame timing, long tasks, numeric-only output, hidden tab and cleanup');
