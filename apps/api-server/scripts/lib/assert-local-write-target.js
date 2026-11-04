'use strict';
/**
 * Refuses to let a maintenance/seed/cleanup script write to a database that is not local.
 * Scripts that create a PrismaClient pick DATABASE_URL from the process environment or, failing
 * that, from `.env` (which on this machine points at production). This guard resolves the URL the
 * same way and stops the script BEFORE any query when the target is remote or a known production ref.
 *
 *   require('./lib/assert-local-write-target')(__filename);   // first line of a writing script
 *
 * There is intentionally no override flag for production. Read-only audit scripts do not need it.
 */
const fs = require('node:fs');
const path = require('node:path');
const { classify, mask, parse } = require('./db-target-guard');

function readEnvFile(file, name) {
  try {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*"?([^"\r\n]*)"?\s*$/.exec(line);
      if (m && m[1] === name) return m[2];
    }
  } catch { /* file missing */ }
  return undefined;
}

/** The value Prisma would end up using: process env first, then api-server/.env, then repo-root .env. */
function effectiveUrl(name, env = process.env, roots = [path.resolve(__dirname, '../..'), path.resolve(__dirname, '../../../..')]) {
  if (env[name] && String(env[name]).trim()) return { value: env[name], source: 'environment' };
  for (const root of roots) {
    const v = readEnvFile(path.join(root, '.env'), name);
    if (v) return { value: v, source: path.relative(path.resolve(__dirname, '../../../..'), path.join(root, '.env')) || '.env' };
  }
  return null;
}

/** @returns {{allowed:boolean, reason:string, masked?:string, source?:string}} */
function evaluateScriptTarget(env = process.env, roots) {
  const found = effectiveUrl('DATABASE_URL', env, roots);
  if (!found) return { allowed: false, reason: 'DATABASE_URL không được cấp (không từ môi trường, không từ .env)' };
  const t = parse(found.value);
  const c = classify('DATABASE_URL', found.value, env);
  const masked = mask(found.value);
  if (c.kind === 'production' || c.kind === 'remote' || c.kind === 'unknown') {
    return { allowed: false, reason: c.reason.replace(/^DATABASE_URL: /, ''), masked, source: found.source };
  }
  // Local database (any name): scripts are developer tools; only local targets are acceptable here.
  if (!t || !['localhost', '127.0.0.1', '::1', '[::1]'].includes(t.host)) {
    return { allowed: false, reason: 'máy chủ không phải localhost', masked, source: found.source };
  }
  return { allowed: true, reason: 'CSDL cục bộ', masked, source: found.source };
}

module.exports = function assertLocalWriteTarget(scriptName = 'script') {
  const d = evaluateScriptTarget();
  if (d.allowed) return d;
  console.error(`\n🛑 [${path.basename(scriptName)}] TỪ CHỐI chạy: script này ghi dữ liệu nhưng đích CSDL không phải cục bộ.`);
  console.error(`   - Đích: ${d.masked || '(không xác định)'}  (nguồn: ${d.source || '—'})`);
  console.error(`   - Lý do: ${d.reason}`);
  console.error('   - Không có tùy chọn bỏ qua cho production. Đặt DATABASE_URL tới CSDL cục bộ rồi chạy lại.\n');
  process.exit(3);
};
module.exports.evaluateScriptTarget = evaluateScriptTarget;
module.exports.effectiveUrl = effectiveUrl;
