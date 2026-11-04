import assert from 'assert';
import { resetDeveloperAccess, applyDeveloperUser, getDeveloperGeneration, getDeveloperAccess } from '../src/services/DeveloperAccessState';
const Module = require('module');
const originalRequire = Module.prototype.require;
const uploads: any[] = [];
let waitForSummary: (() => void) | null = null;
let delaySummary = false;
let denied = false;
const summary = { lastDropped: [{ reason: 'NO_USER_ID' }, { reason: 'UNKNOWN_SECRET' }], lastSyncAt: null,
  lastTaskRunAt: null, lastSyncResult: 'FAILED', lastSyncError: { status: 409, message: 'Private employee information' } };
Module.prototype.require = function(id: string) {
  if (id === '@react-native-async-storage/async-storage') return { getItem: async () => null, setItem: async () => {} };
  if (id === 'axios') return { isAxiosError: () => true, post: async (_url: string, body: any) => { if (denied) throw { response: { status: 403 } }; uploads.push(body); } };
  if (id === 'react-native-uuid') return { v4: () => '92000000-0000-4000-8000-000000000001' };
  if (id === 'expo-updates') return { runtimeVersion: '1.0', updateId: null, channel: null };
  if (id === 'expo-constants') return { expoConfig: { version: '1.0' } };
  if (id === './TokenStorage') return { getAuthToken: async () => 'test-token' };
  if (id === './DiagnosticHelper') return { getGpsDiagnostic: async () => {
    if (delaySummary) await new Promise<void>(resolve => { waitForSummary = resolve; }); return summary;
  }, getGpsDatabaseFullCounts: async () => ({ pending: 1, synced: 3, quarantined: 0 }), getOldestPendingTimestamp: async () => null };
  if (id === './BackgroundTasks') return { isBackgroundTrackingRunning: async () => true };
  if (id === './SyncService') return { getIsSyncing: () => false };
  return originalRequire.apply(this, arguments);
};
const { sendDeveloperSnapshot } = require('../src/services/DeveloperSnapshots');
Module.prototype.require = originalRequire;
async function run() {
  resetDeveloperAccess(); await sendDeveloperSnapshot(); assert.equal(uploads.length, 0, 'normal users do not upload');
  applyDeveloperUser({ id: 'dev', username: 'vongoccuong', role: 'IT', isDeveloper: true }, getDeveloperGeneration());
  await sendDeveloperSnapshot(); assert.equal(uploads.length, 1);
  assert.equal(JSON.stringify(uploads[0]).includes('Private'), false);
  assert.deepEqual(uploads[0].dropped, { NO_USER_ID: 1 });
  assert.equal('userId' in uploads[0], false); assert.equal('latitude' in uploads[0], false);
  await sendDeveloperSnapshot(); assert.equal(uploads.length, 1, 'upload throttled to once per minute');
  resetDeveloperAccess(); applyDeveloperUser({ id: 'dev', username: 'vongoccuong', role: 'IT', isDeveloper: true }, getDeveloperGeneration());
  delaySummary = true; const pending = sendDeveloperSnapshot();
  await Promise.resolve(); resetDeveloperAccess();
  assert.ok(waitForSummary); (waitForSummary as () => void)(); await pending;
  assert.equal(uploads.length, 1, 'logout during snapshot collection prevents upload');
  delaySummary = false; denied = true; applyDeveloperUser({ id: 'dev', username: 'vongoccuong', role: 'IT', isDeveloper: true }, getDeveloperGeneration());
  await sendDeveloperSnapshot(); assert.equal(getDeveloperAccess(), false, 'server denial immediately hides dev tools');
  console.log('Developer snapshot privacy/throttle/logout tests passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
