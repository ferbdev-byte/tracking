/**
 * Owner 09/11/2026 ("user vongoccuong luôn xác minh"): on production /dev/devices answers 404 "Snapshot storage disabled", and the
 * web treated every 401/403/404 from a developer endpoint as a lost flag, so a verified developer saw "Không có quyền" on /dev.
 * Now such an answer only makes the web ask /auth/me again: the server alone decides the flag.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const Module = require('module');
const originalRequire = Module.prototype.require;
let status = 404;
Module.prototype.require = function (id: string) {
  if (id === '@/lib/auth') return { getToken: () => 'tok', authFetch: async () => ({ ok: status < 400, status, json: async () => ({ error: 'Snapshot storage disabled' }) }) };
  return originalRequire.apply(this, arguments);
};
const { devFetch } = require('../src/components/providers/DeveloperAccessProvider');
Module.prototype.require = originalRequire;
const state = require('../src/lib/developerAccessState');

(async () => {
  state.resetDeveloperAccess();
  state.applyDeveloperAccess(true, state.getDeveloperGeneration());
  for (const s of [404, 403, 401]) {
    status = s;
    const res = await devFetch('http://api/api/v1/dev/devices?limit=20');
    assert.equal(res.status, s, 'the answer is handed back to the page');
    assert.equal(state.getDeveloperAccess(), true, `a ${s} from one endpoint does not drop a verified developer by itself`);
  }
  const provider = readFileSync(join(__dirname, '../src/components/providers/DeveloperAccessProvider.tsx'), 'utf8');
  const fetchBody = provider.slice(provider.indexOf('export async function devFetch'), provider.indexOf('export function DeveloperAccessProvider'));
  assert.ok(fetchBody.includes('recheckDeveloperAccess()') && !fetchBody.includes('resetDeveloperAccess()'), 'devFetch asks again instead of resetting');
  assert.match(provider, /recheckDeveloperAccess = \(\) => \{ void refresh\(\); \};/, 'asking again = the same /auth/me refresh');
  const page = readFileSync(join(__dirname, '../src/app/dev/page.tsx'), 'utf8');
  assert.match(page, /const snapshotsOff = overviewResponse\.ok && devicesResponse\.status === 404;/, 'snapshot storage off still shows the overview');
  assert.match(page, /Máy chủ đang tắt lưu snapshot/);
  console.log('PASS: a 401/403/404 from a developer endpoint asks /auth/me again instead of dropping the flag; /dev shows the overview when snapshots are off');
})().catch((e) => { console.error(e); process.exit(1); });
