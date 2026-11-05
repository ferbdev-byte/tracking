// Cache-first reads: one request per key at a time, good answers kept in memory, failures never kept, forget by prefix.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, file);
const { peek, share, forget } = require('../src/api/cacheFirst.ts');

(async () => {
  let calls = 0;
  const load = () => new Promise(resolve => { calls++; setTimeout(() => resolve({ balance: '1000' }), 5); });
  const [a, b] = await Promise.all([share('acct:u1:balance', load), share('acct:u1:balance', load)]);
  assert.equal(calls, 1, 'two screens asking at once share one request');
  assert.equal(a, b);
  assert.deepEqual(peek('acct:u1:balance').value, { balance: '1000' });
  assert.ok(peek('acct:u1:balance').at <= Date.now());
  await share('acct:u1:balance', load);
  assert.equal(calls, 2, 'a later visit refreshes (the kept answer only shows while it runs)');

  await assert.rejects(share('acct:u1:tasks', () => Promise.reject(new Error('500'))));
  assert.equal(peek('acct:u1:tasks'), undefined, 'a failed request is never kept as if it were current');
  let retried = 0;
  await share('acct:u1:tasks', async () => { retried++; return []; });
  assert.equal(retried, 1, 'after a failure the next call runs again');

  assert.equal(peek('acct:u2:balance'), undefined, 'answers are per signed-in user');
  forget('acct:u1:');
  assert.equal(peek('acct:u1:balance'), undefined);
  assert.equal(peek('acct:u1:tasks'), undefined);
  assert.doesNotMatch(fs.readFileSync(require.resolve('../src/api/cacheFirst.ts'), 'utf8'), /AsyncStorage|SecureStore|FileSystem/, 'money figures stay in memory, never on disk');
  console.log('PASS cache-first: shared requests, kept answers per user, failures not kept, forget by prefix, memory only');
})().catch(e => { console.error(e); process.exit(1); });
