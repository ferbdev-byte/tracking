/**
 * B266-2 (owner 31/12/2026 12:24): the Host contract reader's test runs use the test key only. With the test key file missing it
 * stops before any call, even when the operating key file is there. Fake key files in a temp folder; nothing is called.
 *   npx tsx tests/contract-reader-host-key.test.ts
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-key-'));
const gate = path.join(dir, 'gate.key');
const operating = path.join(dir, 'operating.env');
fs.writeFileSync(gate, 'g'.repeat(48));
fs.writeFileSync(operating, `ANTHROPIC_API_KEY=${'o'.repeat(40)}\n`);
const script = path.join(__dirname, '..', 'scripts', 'contract-reader-host.ts');
const run = (env: Record<string, string>, args: string[] = []) =>
  spawnSync(process.execPath, [...process.execArgv, script, ...args], {
    env: { ...process.env, READER_GATE_KEY_FILE: gate, READER_CLAUDE_ENV: operating, READER_LEDGER_DIR: dir, READER_TEST_KEY_FILE: path.join(dir, 'missing.key'), READER_TEST_URL_FILE: path.join(dir, 'missing.url'), READER_TEST_BASE_URL: '', ...env },
    encoding: 'utf8', timeout: 60_000,
  });

const cases: [string, Record<string, string>, string[]][] = [
  ['READER_KEY=thu', { READER_API: 'http://localhost:9', READER_KEY: 'thu' }, []],
  ['--once', { READER_API: 'http://localhost:9' }, ['--once']],
  ['a local API', { READER_API: 'http://127.0.0.1:9' }, []],
];
for (const [name, env, args] of cases) {
  const r = run(env, args);
  assert.equal(r.status, 2, `${name}: exit 2, got ${r.status} ${r.stderr}`);
  assert.match(r.stderr, /test key file is missing; not using the operating key/, name);
  assert.doesNotMatch(r.stdout, /reader up/, `${name}: never started`);
  console.log(`✅ PASS: ${name}: no test key, stops; the operating key is not used`);
}
// the test key there: it still needs its own endpoint, and takes Sonnet and Haiku only
const testKey = path.join(dir, 'test.key');
fs.writeFileSync(testKey, 't'.repeat(40));
const base = { READER_API: 'http://127.0.0.1:9', READER_TEST_KEY_FILE: testKey };
let r = run(base);
assert.equal(r.status, 2, r.stderr);
assert.match(r.stderr, /no test key address/);
r = run({ ...base, READER_TEST_BASE_URL: 'https://example.invalid' });
assert.equal(r.status, 2, r.stderr);
assert.match(r.stderr, /Sonnet and Haiku only/, 'Opus is the default second reading: refused on the test key');
console.log('✅ PASS: test key: no endpoint set, or an Opus reading, stops before any call');
// the operating key copied into the test key file: stopped, even with an address and Sonnet set
const copied = path.join(dir, 'copied.key');
fs.writeFileSync(copied, 'o'.repeat(40));
r = run({ READER_API: 'http://127.0.0.1:9', READER_TEST_KEY_FILE: copied, READER_TEST_BASE_URL: 'https://example.invalid', CONTRACT_SECOND_MODEL: 'claude-sonnet-5-5' });
assert.equal(r.status, 2, r.stderr);
assert.match(r.stderr, /holds the operating key; stopped/);
console.log('✅ PASS: a test run that finds the operating key stops');
// owner 31/12 12:58: a test run never takes real uploads: against the production API it stops, test key and all
for (const extra of [{ READER_KEY: 'thu' }, {}] as Record<string, string>[]) {
  r = run({ READER_API: 'https://tracking-sg.onrender.com', READER_TEST_KEY_FILE: testKey, READER_TEST_BASE_URL: 'https://example.invalid', CONTRACT_SECOND_MODEL: 'claude-sonnet-5-5', ...extra }, extra.READER_KEY ? [] : ['--once']);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /only against a local API/);
}
console.log('✅ PASS: a test run against the production API stops before taking any file');
fs.rmSync(dir, { recursive: true, force: true });
console.log('\n6/6 passed');
