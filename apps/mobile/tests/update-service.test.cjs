const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript'), path = require('node:path');
let checks = 0, downloads = 0, fail = false, release;
const updates = { isEnabled: true, checkForUpdateAsync: async () => { checks++; if (release) await new Promise(resolve => { release = resolve; }); if (fail) throw Error('offline'); return { isAvailable: true }; }, fetchUpdateAsync: async () => { downloads++; } };
const output = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/services/UpdateService.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: output, exports: output.exports, __DEV__: false, Date, console: { log() {}, error() {} }, require: id => { assert.equal(id, 'expo-updates'); return updates; } });
(async () => {
  await output.exports.prefetchUpdate(true); assert.equal(checks, 1); assert.equal(downloads, 1);
  await output.exports.prefetchUpdate(false); assert.equal(checks, 1, 'automatic checks are throttled');
  fail = true; await output.exports.prefetchUpdate(true); assert.equal(checks, 2);
  fail = false; await output.exports.prefetchUpdate(false); assert.equal(checks, 3, 'failed check stays retryable');
  release = true;
  const a = output.exports.prefetchUpdate(true), b = output.exports.prefetchUpdate(true);
  assert.equal(checks, 4, 'overlapping calls share one download'); release(); await Promise.all([a, b]);
  updates.isEnabled = false; await output.exports.prefetchUpdate(true); assert.equal(checks, 4);
  console.log('PASS: OTA download, retry after failure, throttle, deduplication and disabled runtime');
})().catch(error => { console.error(error); process.exitCode = 1; });
