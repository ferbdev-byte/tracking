// B192d: native GPS faults from the emulator runs (C:\Orca\_tam\gps-ngoai-duong\kich-ban).
// 09/10: after the process is killed or the phone restarts, expo-task-manager restores the location task but the
//        consumer refuses its foreground service while the app is not open, so points stop until someone opens the app.
// 11:    the consumer drops a location whose wall-clock time is not after the last one; after the clock is set forward
//        and back, every new point is "older" and none reaches JS until the process restarts.
// 12a:   the 13:00 reminder alarm is inexact (window +1h) without an exact-alarm permission.
// Checks the plugin's patches on the installed expo-location sources (pristine or already patched by a previous prebuild).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const plugin = require('../plugins/withGpsPrivacyDeadline');
const base = path.join(path.dirname(require.resolve('expo-location/package.json')), 'android/src/main/java/expo/modules/location');
const read = file => fs.readFileSync(path.join(base, file), 'utf8');
const count = (text, needle) => text.split(needle).length - 1;

// The consumer goes through every patch of the plugin, in the plugin's order.
const consumer = [plugin.patchLocationConsumer, plugin.patchLocationRestore, plugin.patchLocationClock].reduce((source, patch) => patch(source), read('taskConsumers/LocationTaskConsumer.kt'));

// 11: duplicates are filtered on the monotonic clock, which a clock change does not move.
assert.equal(count(consumer, 'val timestamp = location.time'), 0, 'no wall-clock dedupe left');
assert.equal(count(consumer, 'val timestamp = location.elapsedRealtimeNanos'), 2, 'immediate and deferred reports both use the monotonic clock');
assert.equal(plugin.patchLocationClock(consumer), consumer, 'clock patch is idempotent');
assert.throws(() => plugin.patchLocationClock('changed upstream'), /dedupe changed/);

// 09/10: a restored task brings its foreground service back from the background, only inside the privacy window and
// only with background location granted; Android refusing the start never crashes the app.
assert.match(consumer, /if \(!AppForegroundedSingleton\.isForegrounded && !fieldPulseMayRestoreInBackground\(\)\) \{/);
assert.match(consumer, /private fun fieldPulseMayRestoreInBackground\(\): Boolean \{/);
assert.match(consumer, /task\.options\["fieldPulsePrivacyDeadline"\] as\? Number\)\?\.toLong\(\) \?: 0L\) <= System\.currentTimeMillis\(\)\) return false/, 'past the privacy deadline nothing restarts');
assert.match(consumer, /Manifest\.permission\.ACCESS_BACKGROUND_LOCATION/);
assert.match(consumer, /Manifest\.permission\.ACCESS_FINE_LOCATION/);
assert.match(consumer, /try \{\n\s+context\.startForegroundService\(serviceIntent\)\n\s+\} catch \(e: Exception\) \{[^}]*return\n\s+\}/, 'a refused start (ForegroundServiceStartNotAllowedException) is caught before binding');
assert.match(consumer, /try \{\n\s+it\.startForeground\(serviceOptions\)\n\s+\} catch \(e: Exception\) \{/, 'a refused startForeground is caught');
assert.equal(plugin.patchLocationRestore(consumer), consumer, 'restore patch is idempotent');
assert.throws(() => plugin.patchLocationRestore('changed upstream'), /foreground service start changed/);

// 09: when Android restarts the killed service (START_REDELIVER_INTENT), it asks expo-task-manager to restore the task,
// which runs the consumer above. The restore broadcast goes to this app only.
const service = plugin.patchLocationService(read('services/LocationTaskService.kt'));
assert.match(service, /if \(\(flags and START_FLAG_REDELIVERY\) != 0\) \{/, 'Kotlin `and` binds looser than !=');
assert.match(service, /sendBroadcast\(Intent\("expo\.modules\.taskManager\.TaskBroadcastReceiver\.INTENT_ACTION"\)\.setPackage\(packageName\)\)/);
assert.match(service, /return START_REDELIVER_INTENT/);
assert.equal(plugin.patchLocationService(service), service, 'service patch is idempotent');
assert.throws(() => plugin.patchLocationService('changed upstream'), /service restart changed/);

// The plugin applies all of them at prebuild.
const pluginSource = fs.readFileSync(path.join(__dirname, '../plugins/withGpsPrivacyDeadline.js'), 'utf8');
assert.match(pluginSource, /\['taskConsumers\/LocationTaskConsumer\.kt', patchLocationRestore\], \['taskConsumers\/LocationTaskConsumer\.kt', patchLocationClock\], \['services\/LocationTaskService\.kt', patchLocationService\]/);

// Expo 57 links expo-location as a prebuilt AAR (local-maven-repo) unless told otherwise; then none of the source patches
// above (nor the privacy deadline) reach the APK. Found by B192d: the built dex had the stock strings only.
assert.deepEqual(require('../package.json').expo?.autolinking?.android?.buildFromSource, ['expo-location']);

// 12a: exact alarms for the 13:00 reminder (expo-notifications uses setExactAndAllowWhileIdle when canScheduleExactAlarms()).
const config = require('../app.config.js')({ config: {} });
assert.ok(config.android.permissions.includes('SCHEDULE_EXACT_ALARM'), 'Android 12–13');
assert.ok(config.android.permissions.includes('USE_EXACT_ALARM'), 'Android 13+, granted at install');
assert.ok(config.android.permissions.includes('RECEIVE_BOOT_COMPLETED'), 'boot restore needs the boot broadcast');

console.log('PASS: GPS service comes back after kill/restart inside the shift window, survives clock jumps, exact 13:00 alarm');
