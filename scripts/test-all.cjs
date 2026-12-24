#!/usr/bin/env node
/**
 * One command for every test of the three apps (api-server, web-admin, mobile): `npm run test:all` at the repo root.
 *
 * - tests/*.test.ts run with tsx, tests/*.test.cjs|mjs|js with node, one process per file, cwd = the app folder.
 * - Files written for Jest (global jest./expect) run in one Jest call per app.
 * - Tests that need a database are skipped, with the reason, when their variable is missing:
 *   P0_REALDB_URL (local database named *p0test*), TEST_DATABASE_URL (requireTestDb) or, for payroll-system (Supabase dev),
 *   both PAYROLL_DEV_PROJECT_REF and ALLOW_PAYROLL_TEST.
 * - DATABASE_URL and DIRECT_URL are replaced by a dead local address for every child, so a half-mocked test can never
 *   reach the database named in apps/api-server/.env (production).
 * - A file that fails does not stop the run; the exit code is 1 when any file failed.
 *
 *   npm run test:all                 # everything
 *   npm run test:all -- payroll      # only files whose name contains "payroll"
 *   npm run test:all -- --app=web-admin
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const args = process.argv.slice(2);
const onlyApps = args.filter((a) => a.startsWith('--app=')).map((a) => a.slice(6));
const filter = args.filter((a) => !a.startsWith('-'));
const APPS = ['api-server', 'web-admin', 'mobile'].filter((a) => onlyApps.length === 0 || onlyApps.includes(a));
const TIMEOUT_MS = Number(process.env.TEST_ALL_TIMEOUT_MS || 180000);
const DEAD_DB = 'postgresql://test-all:unused@127.0.0.1:1/test_all_no_database';

const childEnv = { ...process.env, DATABASE_URL: DEAD_DB, DIRECT_URL: DEAD_DB, CI: process.env.CI || '1' };

// Test-only tools that are not in package-lock.json: PGlite (docs/accounting/SPEC.md, "Kiểm thử lặp lại") and
// lucide-react (mobile tests swap lucide-react-native for it). Give them through ACCOUNTING_TEST_PGLITE / NODE_PATH.
const PROBES = {
  sqlite: "new (require('better-sqlite3'))(':memory:').close()",
  pglite: "require.resolve(process.env.ACCOUNTING_TEST_PGLITE || '@electric-sql/pglite')",
  lucide: "require.resolve('lucide-react')",
};

/** Why a file cannot run here: { why, tool } or null. `tool` = a missing test tool, not a missing database. */
function skipReason(text, env, canLoad) {
  if (/P0_REALDB_URL/.test(text) && !env.P0_REALDB_URL) return { why: 'cần P0_REALDB_URL (Postgres cục bộ tên chứa p0test)', tool: false };
  if (/requireTestDb|TEST_DATABASE_URL/.test(text) && !env.TEST_DATABASE_URL) return { why: 'cần TEST_DATABASE_URL (Postgres thử nghiệm)', tool: false };
  // Same condition as the file's own skip: it would exit 0 without running a check, which must not count as PASS.
  if (/PAYROLL_DEV_PROJECT_REF/.test(text) && !env.PAYROLL_DEV_PROJECT_REF?.trim() && env.ALLOW_PAYROLL_TEST !== '1') return { why: 'cần DB Supabase dev (PAYROLL_DEV_PROJECT_REF và ALLOW_PAYROLL_TEST=1)', tool: false };
  if (/['"]better-sqlite3['"]/.test(text) && !canLoad('sqlite')) return { why: 'thiếu better-sqlite3 đã biên dịch', tool: true };
  if (/accounting-fixture|@electric-sql\/pglite/.test(text) && !canLoad('pglite')) return { why: 'thiếu PGlite (đặt ACCOUNTING_TEST_PGLITE)', tool: true };
  if (/['"]lucide-react['"]/.test(text) && !canLoad('lucide')) return { why: 'thiếu lucide-react (đặt NODE_PATH tới thư mục công cụ kiểm)', tool: true };
  return null;
}
const isJest = (text) => /\bjest\.\w+|\bexpect\(/.test(text);

function canLoadFrom(dir, env) {
  const cache = {};
  return (name) => {
    if (!(name in cache)) cache[name] = spawnSync(process.execPath, ['-e', PROBES[name]], { cwd: dir, env, encoding: 'utf8' }).status === 0;
    return cache[name];
  };
}

function tail(run) {
  const out = `${run.stdout || ''}\n${run.stderr || ''}`.trim().split('\n').filter(Boolean).slice(-8).join('\n    ');
  if (run.error && run.error.code === 'ETIMEDOUT') return `quá ${TIMEOUT_MS / 1000} s\n    ${out}`;
  return out || String(run.error || `exit ${run.status}`);
}

// Self-check of the skip rules, every run: a wrong rule would silently skip real tests.
function selfCheck() {
  const assert = require('node:assert/strict');
  const yes = () => true, no = () => false;
  assert.equal(skipReason("process.env.P0_REALDB_URL", {}, yes).tool, false);
  assert.equal(skipReason("process.env.P0_REALDB_URL", { P0_REALDB_URL: 'x' }, yes), null);
  assert.equal(skipReason("import './helpers/requireTestDb'", {}, yes).tool, false);
  assert.equal(skipReason("process.env.PAYROLL_DEV_PROJECT_REF", {}, yes).tool, false);
  assert.equal(skipReason("process.env.PAYROLL_DEV_PROJECT_REF", { PAYROLL_DEV_PROJECT_REF: 'ref' }, yes), null); // half set: runs and fails loudly
  assert.equal(skipReason("require('./accounting-fixture.cjs')", {}, no).tool, true);
  assert.equal(skipReason("require('./accounting-fixture.cjs')", {}, yes), null);
  assert.equal(skipReason("import Database from 'better-sqlite3'", {}, no).tool, true);
  assert.equal(skipReason("const x = 1", {}, no), null);
  assert.equal(isJest("expect(res.status).toBe(200)"), true);
  assert.equal(isJest("assert.equal(a, b)"), false);
}

function main() {
  selfCheck();
  const results = [];
  const started = Date.now();
  for (const app of APPS) {
    const appDir = path.join(root, 'apps', app);
    const testsDir = path.join(appDir, 'tests');
    const canLoad = canLoadFrom(appDir, childEnv);
    const files = fs.readdirSync(testsDir)
      .filter((f) => /\.test\.(ts|cjs|mjs|js)$/.test(f))
      .filter((f) => filter.length === 0 || filter.some((k) => f.includes(k)))
      .sort();
    const jestFiles = [];
    for (const file of files) {
      const text = fs.readFileSync(path.join(testsDir, file), 'utf8');
      const name = `${app}/${file}`;
      const skip = skipReason(text, process.env, canLoad);
      if (skip) {
        // On CI the tools are installed, so a missing one is a broken setup, not a reason to skip (TEST_ALL_REQUIRE_TOOLS=1).
        const state = skip.tool && process.env.TEST_ALL_REQUIRE_TOOLS === '1' ? 'FAIL' : 'SKIP';
        results.push({ name, state });
        console.log(`${state}  ${name}  (${skip.why})`);
        continue;
      }
      if (isJest(text)) { jestFiles.push(file); continue; }
      const rel = path.join('tests', file);
      const t0 = Date.now();
      // tsx is not a dependency of the repo: `npx tsx`, the same way apps/web-admin/package.json runs it.
      const opts = { cwd: appDir, env: childEnv, encoding: 'utf8', timeout: TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 };
      const run = file.endsWith('.ts')
        ? (isWin ? spawnSync(`npx --yes tsx "${rel}"`, { ...opts, shell: true }) : spawnSync('npx', ['--yes', 'tsx', rel], opts))
        : spawnSync(process.execPath, [rel], opts);
      const ok = run.status === 0 && !run.error;
      results.push({ name, state: ok ? 'PASS' : 'FAIL' });
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${Date.now() - t0} ms)${ok ? '' : `\n    ${tail(run)}`}`);
    }
    if (jestFiles.length > 0) {
      const name = `${app}/jest (${jestFiles.length} file)`;
      const jestBin = require.resolve('jest/bin/jest', { paths: [appDir] });
      const t0 = Date.now();
      const run = spawnSync(process.execPath, [jestBin, '--ci', '--runTestsByPath', ...jestFiles.map((f) => path.join('tests', f))], { cwd: appDir, env: childEnv, encoding: 'utf8', timeout: TIMEOUT_MS * 3, maxBuffer: 64 * 1024 * 1024 });
      const ok = run.status === 0 && !run.error;
      results.push({ name, state: ok ? 'PASS' : 'FAIL' });
      const failedSuites = `${run.stderr || ''}`.split('\n').filter((l) => /^FAIL /.test(l)).join('\n    ');
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${Date.now() - t0} ms)${ok ? '' : `\n    ${failedSuites}\n    ${tail(run)}`}`);
    }
  }

  const count = (s) => results.filter((r) => r.state === s).length;
  console.log('\n' + '─'.repeat(72));
  console.log(`Tổng: ${results.length} mục · PASS ${count('PASS')} · FAIL ${count('FAIL')} · SKIP ${count('SKIP')} · ${Math.round((Date.now() - started) / 1000)} s`);
  if (count('SKIP') > 0) console.log('SKIP là bài cần thứ máy này không có (xem lý do ở từng dòng); đặt biến tương ứng để chạy cả chúng.');
  if (count('FAIL') > 0) {
    console.log('Fail:');
    for (const r of results.filter((x) => x.state === 'FAIL')) console.log(`  - ${r.name}`);
    process.exit(1);
  }
}

if (require.main === module) main();
module.exports = { skipReason, isJest, DEAD_DB };
