import assert from 'assert';
const Module = require('module'); const original = Module.prototype.require;
const values = new Map<string, string>();
Module.prototype.require = function(id: string) {
  if (id === '@react-native-async-storage/async-storage') return { getItem: async (key: string) => values.get(key) || null, setItem: async (key: string, value: string) => { values.set(key, value); } };
  if (id === './Database') return { initDatabase: async () => ({ getAllAsync: async () => [] }) };
  return original.apply(this, arguments);
};
const { recordDiagnosticTaskRun, getGpsDiagnostic } = require('../src/services/DiagnosticHelper');
Module.prototype.require = original;
async function run() {
  const dropped = Array.from({ length: 25 }, () => ({ reason: 'POLICY_AFTER_WORK', timestamp: new Date().toISOString() }));
  await recordDiagnosticTaskRun({ received: 30, valid: 5, inserted: 5, dropped });
  const summary = await getGpsDiagnostic();
  assert.equal(summary.lastDropped.length, 20, 'bounded detail buffer preserved');
  assert.equal(summary.lastDroppedCounts.POLICY_AFTER_WORK, 25, 'reason counts include all dropped points');
  assert.equal(summary.lastReceived, 30);
  console.log('Full diagnostic drop counts with bounded detail buffer passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
