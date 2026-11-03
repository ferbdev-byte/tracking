#!/usr/bin/env node
'use strict';
/**
 * Guarded Prisma runner for schema/migration commands on a developer machine.
 *
 *   node scripts/safe-prisma.js db push
 *   node scripts/safe-prisma.js --check-only db push      (decide only, never run)
 *   node scripts/safe-prisma.js --audit-env               (classify the URLs found in .env, masked)
 *
 * It never prints credentials, never reads `.env` itself for the decision (only the process
 * environment that Prisma will actually receive), and never runs when the target is unknown.
 * Production deploys (render.yaml `prisma migrate deploy`) deliberately do NOT use this script.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { evaluate, classify, mask } = require('./lib/db-target-guard');

const root = path.resolve(__dirname, '..');
const schemaPath = path.join(root, 'prisma', 'schema.prisma');
const argv = process.argv.slice(2);
const checkOnly = argv.includes('--check-only');
const audit = argv.includes('--audit-env');
const args = argv.filter((a) => a !== '--check-only' && a !== '--audit-env');

function fail(lines) {
  console.error('\n🛑 [safe-prisma] TỪ CHỐI thực thi — không có lệnh nào được chạy.');
  for (const line of lines) console.error('   - ' + line);
  console.error('\n   Cách chạy đúng (ví dụ, CSDL thử cục bộ):');
  console.error('   DATABASE_URL=<url thử> DIRECT_URL=<cùng url thử> npm run db:push');
  console.error('   Kiểm tra trước: npm run db:check-target\n');
  process.exit(3);
}

if (audit) {
  // Report only: read .env values for classification, print masked targets, never the secrets.
  const file = path.join(root, '.env');
  const out = [];
  if (fs.existsSync(file)) {
    for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = /^\s*(DATABASE_URL|DIRECT_URL|SHADOW_DATABASE_URL)\s*=\s*"?([^"\s]+)"?/.exec(raw);
      if (!m) continue;
      const c = classify(m[1], m[2], process.env);
      out.push(`${m[1].padEnd(20)} ${mask(m[2]).padEnd(70)} ${c.ok ? 'an toàn cho lệnh schema' : 'BỊ CHẶN: ' + c.reason.replace(/^[A-Z_]+: /, '')}`);
    }
  }
  console.log(out.length ? out.join('\n') : 'Không có biến URL CSDL trong .env');
  process.exit(0);
}

const decision = evaluate({ args, env: process.env, schemaText: fs.readFileSync(schemaPath, 'utf8') });
if (!decision.allowed) fail(decision.reasons);

for (const t of decision.targets) console.error(`[safe-prisma] ${t.name} → ${t.masked}  (${t.kind})`);
if (checkOnly) {
  console.error('[safe-prisma] Đích hợp lệ. (--check-only: không chạy lệnh)');
  process.exit(0);
}
const bin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(bin, ['prisma', ...args], { cwd: root, stdio: 'inherit', env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: '1' }, shell: process.platform === 'win32' });
process.exit(result.status === null ? 1 : result.status);
