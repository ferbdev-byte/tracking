import assert from 'assert';
import { applyDeveloperUser, getDeveloperAccess, getDeveloperGeneration, resetDeveloperAccess } from '../src/services/DeveloperAccessState';
const Module = require('module');
const original = Module.prototype.require;
const requests: { url: string; signal: AbortSignal }[] = [];
let deny = false, delay = false, release: (() => void) | undefined;
const deviceReads: string[] = [];
// DeveloperTools loads the probe with a dynamic import(), which skips Module.prototype.require; both loaders read require.cache.
const probePath = require.resolve('../src/services/DeveloperDeviceProbe');
require.cache[probePath] = { id: probePath, filename: probePath, loaded: true, exports: { readDeveloperDeviceProbe: async (kind: string) => { deviceReads.push(kind); return [['Probe', kind]]; } } } as unknown as NodeModule;
Module.prototype.require = function(id: string) {
  if (id === './TokenStorage') return { getAuthToken: async () => 'test-token' };
  if (id === 'axios') return { isAxiosError: (error: any) => !!error?.response, get: async (url: string, options: any) => {
    requests.push({ url, signal: options.signal });
    if (delay) await new Promise<void>(resolve => { release = resolve; });
    if (deny) throw { response: { status: 403 } };
    return { data: { uptimeSeconds: 42, memory: { rssMB: 100 }, database: { status: 'healthy', avgLatencyMs: 4 }, fullName: 'PRIVATE', latitude: 10, token: 'SECRET' } };
  } };
  return original.apply(this, arguments);
};
const { runDeveloperProbe } = require('../src/services/DeveloperTools');
const grant = () => applyDeveloperUser({ id: 'dev', username: 'vongoccuong', role: 'IT', isDeveloper: true }, getDeveloperGeneration());
async function run() {
  resetDeveloperAccess();
  await assert.rejects(runDeveloperProbe('server', new AbortController()), /ACCESS_REVOKED/);
  assert.equal(requests.length, 0, 'ordinary users do not make technical requests');
  grant();
  const server = await runDeveloperProbe('server', new AbortController());
  assert.ok(server.rows.some(([label, value]: string[]) => label === 'Server uptime' && value === '42 s'));
  assert.doesNotMatch(JSON.stringify(server), /PRIVATE|SECRET|latitude|test-token/, 'only selected aggregate fields reach the panel');
  await runDeveloperProbe('database', new AbortController());
  assert.ok(requests.at(-1)!.url.endsWith('/dev/overview?probe=1'));
  const timer = await runDeveloperProbe('js', new AbortController());
  assert.equal(timer.rows.length, 2);
  assert.equal(requests.length, 2, 'JS timing test does not access the network or GPS');
  for (const kind of ['gps', 'network', 'sync']) {
    const result = await runDeveloperProbe(kind, new AbortController());
    assert.equal(result.rows[0][1], kind);
    assert.ok(requests.at(-1)!.url.endsWith('/dev/overview'), 'local technical read first verifies server authority');
  }
  assert.equal(deviceReads.length, 3);
  deny = true;
  await assert.rejects(runDeveloperProbe('gps', new AbortController()));
  assert.equal(deviceReads.length, 3, 'server rejection prevents even local device probe');
  deny = false; grant();
  delay = true;
  const controller = new AbortController();
  const pending = runDeveloperProbe('server', controller);
  await Promise.resolve(); await Promise.resolve();
  resetDeveloperAccess(); assert.equal(controller.signal.aborted, true);
  assert.ok(release); release!(); await assert.rejects(pending, /ACCESS_REVOKED/);
  delay = false; grant(); deny = true;
  await assert.rejects(runDeveloperProbe('server', new AbortController()));
  assert.equal(getDeveloperAccess(), false, 'server rejection closes developer access');
  grant();
  const pendingTimer = runDeveloperProbe('js', new AbortController());
  resetDeveloperAccess(); await assert.rejects(pendingTimer, /ACCESS_REVOKED/);
  Module.prototype.require = original;
  console.log('Developer tools authority, aggregate-only results, read-only probes and logout cancellation passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
