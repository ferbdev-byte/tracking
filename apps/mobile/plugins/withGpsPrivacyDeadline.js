const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

function patchLocationHelpers(source) {
  if (source.includes('fieldPulsePrivacyDurationMillis')) return source;
  const anchor = 'return LocationRequest.Builder(locationParams.interval)';
  const companion = '  companion object {';
  if (!source.includes(anchor) || !source.includes(companion) || !source.includes('return CurrentLocationRequest.Builder().apply {')) {
    throw new Error('Expo Location source changed; review native privacy expiry before building.');
  }
  const duration = `
    // Provider-owned expiry works when the JS runtime is suspended.
    internal fun fieldPulsePrivacyDeadlineMillis(): Long {
      val now = System.currentTimeMillis()
      val day = Math.floorDiv(now + 25200000L, 86400000L) * 86400000L - 25200000L
      val offset = now - day
      val deadline = when {
        offset >= 27000000L && offset < 41400000L -> day + 41400000L
        offset >= 46800000L && offset < 63000000L -> day + 63000000L
        else -> now + 1L
      }
      return deadline
    }
    private fun fieldPulsePrivacyDurationMillis(): Long = (fieldPulsePrivacyDeadlineMillis() - System.currentTimeMillis()).coerceAtLeast(1L)
`;
  return source.replace(companion, companion + duration)
    .replace(anchor, anchor + '\n        .setDurationMillis(fieldPulsePrivacyDurationMillis())')
    .replace('return CurrentLocationRequest.Builder().apply {', 'return CurrentLocationRequest.Builder().apply {\n        setDurationMillis(fieldPulsePrivacyDurationMillis().coerceAtMost(30000L))');
}
function patchLocationModule(source) {
  if (source.includes('fieldPulsePrivacyDeadline')) return source;
  const anchor = 'mTaskManager.registerTask(taskName, LocationTaskConsumer::class.java, options.toMutableMap())';
  if (!source.includes(anchor)) throw new Error('Expo Location registration changed; review privacy deadline persistence.');
  return source.replace(anchor, 'val privacyOptions = options.toMutableMap()\n      privacyOptions["fieldPulsePrivacyDeadline"] = LocationHelpers.fieldPulsePrivacyDeadlineMillis()\n      mTaskManager.registerTask(taskName, LocationTaskConsumer::class.java, privacyOptions)');
}
function patchLocationConsumer(source) {
  if (source.includes('fieldPulsePrivacyDeadline')) return source;
  const anchor = 'mLocationRequest = LocationHelpers.prepareLocationRequest(LocationOptions(task.options))';
  if (!source.includes(anchor)) throw new Error('Expo Location consumer changed; review privacy expiry on restore.');
  return source.replace(anchor, `val privacyDeadline = (task.options["fieldPulsePrivacyDeadline"] as? Number)?.toLong() ?: 0L
    if (System.currentTimeMillis() >= privacyDeadline) {
      stopLocationUpdates()
      stopForegroundService()
      return
    }
    val baseRequest = LocationHelpers.prepareLocationRequest(LocationOptions(task.options))
    mLocationRequest = LocationRequest.Builder(baseRequest)
      .setDurationMillis((privacyDeadline - System.currentTimeMillis()).coerceAtLeast(1L))
      .build()`);
}
module.exports = config => withDangerousMod(config, ['android', async mod => {
  const dependency = require.resolve('expo-location/package.json', { paths: [mod.modRequest.projectRoot] });
  const base = path.join(path.dirname(dependency), 'android/src/main/java/expo/modules/location');
  for (const [relative, patch] of [['LocationHelpers.kt', patchLocationHelpers], ['LocationModule.kt', patchLocationModule], ['taskConsumers/LocationTaskConsumer.kt', patchLocationConsumer]]) {
    const file = path.join(base, relative);
    await fs.writeFile(file, patch(await fs.readFile(file, 'utf8')));
  }
  return mod;
}]);
module.exports.patchLocationHelpers = patchLocationHelpers;
module.exports.patchLocationModule = patchLocationModule;
module.exports.patchLocationConsumer = patchLocationConsumer;
