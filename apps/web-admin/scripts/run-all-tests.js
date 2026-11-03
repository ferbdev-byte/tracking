#!/usr/bin/env node
/**
 * Chạy TOÀN BỘ tests/*.test.ts (qua `npx tsx`) và tests/*.test.cjs (qua `node`), không bỏ file nào,
 * không dừng khi một file fail; in bảng tổng kết và thoát mã ≠ 0 nếu có file fail.
 *
 *   npm run test:all            # tất cả
 *   npm run test:all -- calm    # chỉ các file có tên chứa "calm"
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const testsDir = path.join(root, 'tests');
const filter = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const isWin = process.platform === 'win32';

const files = fs
  .readdirSync(testsDir)
  .filter((f) => /\.test\.(ts|cjs)$/.test(f))
  .filter((f) => filter.length === 0 || filter.some((k) => f.includes(k)))
  .sort();

if (files.length === 0) {
  console.error('Không tìm thấy file test nào.');
  process.exit(2);
}

const results = [];
for (const file of files) {
  const rel = path.join('tests', file);
  const isTs = file.endsWith('.ts');
  const started = Date.now();
  const run = isTs
    ? spawnSync(isWin ? 'npx.cmd' : 'npx', ['tsx', rel], { cwd: root, encoding: 'utf8', shell: isWin })
    : spawnSync(process.execPath, [rel], { cwd: root, encoding: 'utf8' });
  const ms = Date.now() - started;
  const ok = run.status === 0 && !run.error;
  results.push({ file, ok, ms, status: run.status, error: run.error });
  const tail = (run.stderr || '').trim().split('\n').filter(Boolean).slice(-6).join('\n    ');
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${file}  (${ms} ms)${ok ? '' : `\n    ${tail || run.error || `exit ${run.status}`}`}`);
}

const failed = results.filter((r) => !r.ok);
console.log('\n' + '─'.repeat(72));
console.log(`Tổng: ${results.length} file · PASS ${results.length - failed.length} · FAIL ${failed.length}`);
if (failed.length > 0) {
  console.log('Fail:');
  for (const r of failed) console.log(`  - ${r.file}`);
  process.exit(1);
}
