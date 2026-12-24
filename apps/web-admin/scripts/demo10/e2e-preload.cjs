// B239d load test: preload for apps/api-server/scripts/dev-e2e-local.cjs (setup, seed, start). Local only.
// Own database and port so the main B239 worker's p0test_b239* databases and ports 4239/3239 stay untouched, and ten
// simulated employees "NV Demo 01".."NV Demo 10" (copies of seed nv01, no real names). The tracked seed JSON is not edited.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const DB = process.env.DEMO10_DB || 'p0test_b239d_e2e', API_PORT = Number(process.env.DEMO10_API_PORT || 4240);
if (!DB.includes('p0test')) throw new Error('DEMO10_DB must contain p0test');
// DEMO10_SKIP_GENERATE=1: `setup` must not run `prisma generate`, node_modules is shared with other worktrees (the schema
// of the API under test equals the one already generated there; check before using this).
if (process.env.DEMO10_SKIP_GENERATE === '1') {
  const childProcess = require('node:child_process');
  const realSpawnSync = childProcess.spawnSync;
  childProcess.spawnSync = function guarded(command, ...rest) {
    if (typeof command === 'string' && /prisma(\.cmd)?\s+generate/.test(command)) { console.error('[demo10] prisma generate skipped'); return { status: 0, signal: null }; }
    return realSpawnSync.call(this, command, ...rest);
  };
}
const original = fs.readFileSync;
fs.readFileSync = function patched(file, ...rest) {
  const name = typeof file === 'string' ? file : file && file.toString ? file.toString() : '';
  if (name && path.basename(name) === 'e2e-local.seed.example.json') {
    const cfg = JSON.parse(original.call(fs, file, 'utf8'));
    cfg.database = { ...cfg.database, port: 55433, name: DB, url: `postgresql://${cfg.database.user}:${cfg.database.password}@127.0.0.1:55433/${DB}` };
    cfg.api = { ...cfg.api, port: API_PORT };
    const template = cfg.accounts.find((a) => a.username === 'nv01');
    for (let i = 1; i <= 10; i++) {
      const nn = String(i).padStart(2, '0');
      if (!cfg.accounts.some((a) => a.username === `demo10-${nn}`)) {
        cfg.accounts.push({ ...template, id: `e2e-user-demo10-${nn}`, username: `demo10-${nn}`, fullName: `NV Demo ${nn}`, employeeCode: `E2E-D10${nn}` });
      }
    }
    const out = JSON.stringify(cfg);
    const encoding = rest[0] && (typeof rest[0] === 'string' ? rest[0] : rest[0].encoding);
    return encoding ? out : Buffer.from(out, 'utf8');
  }
  return original.call(fs, file, ...rest);
};
