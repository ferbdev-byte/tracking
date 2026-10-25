const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Exercise the real module against a counted OS boundary, without device/GPS access.
function harness() {
  let queries = 0, listeners = 0, notifications = 0, resolveQuery, rejectQuery;
  const handlers = [], cleanups = [];
  const native = {
    AccessibilityInfo: {
      isReduceMotionEnabled() {
        queries++;
        return new Promise((resolve, reject) => { resolveQuery = resolve; rejectQuery = reject; });
      },
      addEventListener(_name, handler) {
        listeners++; handlers.push(handler);
        return { remove() { handlers.splice(handlers.indexOf(handler), 1); } };
      },
    },
    Easing: { bezier() {}, out() {}, in() {}, cubic() {}, linear() {} },
  };
  const react = {
    useState: value => [value, () => {}],
    useEffect(effect) { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); },
    useSyncExternalStore(subscribe, snapshot) {
      cleanups.push(subscribe(() => notifications++));
      return snapshot();
    },
  };
  const source = fs.readFileSync(require.resolve('../src/theme/motion.ts'), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: name => name === 'react' ? react : native });
  return {
    api: exports,
    mount(count) { for (let i = 0; i < count; i++) exports.useReduceMotion(); },
    unmount() { cleanups.splice(0).forEach(cleanup => cleanup()); },
    emit(value) { [...handlers].forEach(handler => handler(value)); },
    resolve(value) { resolveQuery(value); }, reject() { rejectQuery(new Error('OS unavailable')); },
    counts: () => ({ queries, listeners, notifications }),
  };
}

async function run() {
  const sample = harness();
  sample.mount(50);
  if (process.argv.includes('--measure')) {
    console.log(JSON.stringify({ consumers: 50, ...sample.counts() }));
    sample.unmount(); return;
  }
  assert.equal(sample.counts().queries, 1, '50 consumers must share one initial OS query');
  assert.equal(sample.counts().listeners, 1, '50 consumers must share one OS listener');
  assert.equal(sample.api.isReduceMotionEnabled(), true, 'fail closed while query is pending');
  sample.resolve(false); await Promise.resolve(); await Promise.resolve();
  assert.equal(sample.api.isReduceMotionEnabled(), false);
  assert.equal(sample.counts().notifications, 50, 'initial result reaches every consumer');
  sample.emit(true);
  assert.equal(sample.api.getMotionDuration(380), 0);
  assert.equal(sample.counts().notifications, 100);
  sample.emit(true);
  assert.equal(sample.counts().notifications, 100, 'unchanged preference does not notify again');
  sample.unmount(); sample.emit(false);
  assert.equal(sample.counts().notifications, 100, 'unmounted consumers are released');
  assert.equal(sample.api.isReduceMotionEnabled(), false, 'imperative callers stay current');
  sample.mount(50);
  assert.equal(sample.counts().queries, 1, 'remounting does not repeat native work');
  assert.equal(sample.counts().listeners, 1);
  sample.unmount();
  const race = harness(); race.emit(false); race.emit(true); race.resolve(false);
  await Promise.resolve(); await Promise.resolve();
  assert.equal(race.api.isReduceMotionEnabled(), true, 'late initial result cannot undo a newer OS event');
  const failed = harness(); failed.reject(); await Promise.resolve(); await Promise.resolve();
  assert.equal(failed.api.isReduceMotionEnabled(), true, 'query failure remains reduced');
  console.log('PASS: one native motion query/listener for 50 consumers, updates, cleanup, race and failure');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
