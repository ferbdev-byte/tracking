const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

// Marker of this patch version. A source patched by the previous version (17:30 only) must be reinstalled.
const MARK = 'fieldPulseOvertimeDeadline';
function guard(source, oldMark) {
  if (source.includes(MARK)) return true;
  if (source.includes(oldMark)) throw new Error('expo-location was patched by an older privacy plugin; reinstall node_modules/expo-location before building.');
  return false;
}
function patchLocationHelpers(source) {
  if (guard(source, 'fieldPulsePrivacyDurationMillis')) return source;
  const anchor = 'return LocationRequest.Builder(locationParams.interval)';
  const companion = '  companion object {';
  if (!source.includes(anchor) || !source.includes(companion) || !source.includes('return CurrentLocationRequest.Builder().apply {')) {
    throw new Error('Expo Location source changed; review native privacy expiry before building.');
  }
  // 07:30–11:30 → 11:30; 13:00–17:30 → 17:30; a shift that registered overtime (17:00–17:29) runs until its
  // overtime deadline (≤ 22:00 the same day). Anything else expires immediately.
  const duration = `
    // Provider-owned expiry works when the JS runtime is suspended.
    @Volatile var fieldPulseOvertimeDeadline: Long = 0L
    internal fun fieldPulsePrivacyDeadlineMillis(): Long {
      val now = System.currentTimeMillis()
      val day = Math.floorDiv(now + 25200000L, 86400000L) * 86400000L - 25200000L
      val offset = now - day
      val overtime = fieldPulseOvertimeDeadline
      val overtimeOk = overtime > now && overtime > day + 63000000L && overtime <= day + 79200000L
      val deadline = when {
        offset >= 27000000L && offset < 41400000L -> day + 41400000L
        offset >= 46800000L && offset < 63000000L -> if (overtimeOk) overtime else day + 63000000L
        offset >= 63000000L && offset < 79200000L && overtimeOk -> overtime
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
// JS passes `fieldPulseOvertimeDeadline` (epoch ms) to startLocationUpdatesAsync only for an overtime shift.
function patchLocationArguments(source) {
  if (source.includes(MARK)) return source;
  const anchor = '  @Field var foregroundService: LocationTaskServiceOptions? = null\n) : LocationOptions() {';
  if (!source.includes(anchor)) throw new Error('Expo Location task options changed; review overtime privacy deadline.');
  return source.replace(anchor, '  @Field var foregroundService: LocationTaskServiceOptions? = null,\n  @Field var fieldPulseOvertimeDeadline: Double? = null\n) : LocationOptions() {');
}
function patchLocationModule(source) {
  if (guard(source, 'fieldPulsePrivacyDeadline')) return source;
  const anchor = 'mTaskManager.registerTask(taskName, LocationTaskConsumer::class.java, options.toMutableMap())';
  if (!source.includes(anchor)) throw new Error('Expo Location registration changed; review privacy deadline persistence.');
  return source.replace(anchor, `LocationHelpers.fieldPulseOvertimeDeadline = options.fieldPulseOvertimeDeadline?.toLong() ?: 0L
      val privacyOptions = options.toMutableMap()
      privacyOptions["fieldPulsePrivacyDeadline"] = LocationHelpers.fieldPulsePrivacyDeadlineMillis()
      mTaskManager.registerTask(taskName, LocationTaskConsumer::class.java, privacyOptions)`);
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
const PATCHES = [['LocationHelpers.kt', patchLocationHelpers], ['records/LocationArguments.kt', patchLocationArguments], ['LocationModule.kt', patchLocationModule], ['taskConsumers/LocationTaskConsumer.kt', patchLocationConsumer]];
module.exports = config => withDangerousMod(config, ['android', async mod => {
  const dependency = require.resolve('expo-location/package.json', { paths: [mod.modRequest.projectRoot] });
  const base = path.join(path.dirname(dependency), 'android/src/main/java/expo/modules/location');
  for (const [relative, patch] of PATCHES) {
    const file = path.join(base, relative);
    await fs.writeFile(file, patch(await fs.readFile(file, 'utf8')));
  }
  return mod;
}]);
module.exports.patchLocationHelpers = patchLocationHelpers;
module.exports.patchLocationArguments = patchLocationArguments;
module.exports.patchLocationModule = patchLocationModule;
module.exports.patchLocationConsumer = patchLocationConsumer;
