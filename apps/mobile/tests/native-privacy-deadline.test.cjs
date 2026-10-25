const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { patchLocationHelpers, patchLocationModule, patchLocationConsumer } = require('../plugins/withGpsPrivacyDeadline');
const packageRoot = path.dirname(require.resolve('expo-location/package.json'));
const source = fs.readFileSync(path.join(packageRoot, 'android/src/main/java/expo/modules/location/LocationHelpers.kt'), 'utf8');
const patched = patchLocationHelpers(source);
assert.match(patched, /setDurationMillis\(fieldPulsePrivacyDurationMillis\(\)\)/);
assert.match(patched, /setDurationMillis\(fieldPulsePrivacyDurationMillis\(\)\.coerceAtMost\(30000L\)\)/);
assert.match(patched, /offset >= 27000000L && offset < 41400000L/);
assert.match(patched, /offset >= 46800000L && offset < 63000000L/);
assert.equal(patchLocationHelpers(patched), patched, 'repeated prebuild is idempotent');
assert.throws(() => patchLocationHelpers('changed upstream implementation'), /source changed/);
for (const [file, patch] of [['LocationModule.kt', patchLocationModule], ['taskConsumers/LocationTaskConsumer.kt', patchLocationConsumer]]) {
  const code = patch(fs.readFileSync(path.join(packageRoot, 'android/src/main/java/expo/modules/location', file), 'utf8'));
  assert.match(code, /fieldPulsePrivacyDeadline/);
  assert.equal(patch(code), code);
}
console.log('PASS: native request expiry for morning/afternoon, one-shot cap, idempotency and upstream-change guard');
