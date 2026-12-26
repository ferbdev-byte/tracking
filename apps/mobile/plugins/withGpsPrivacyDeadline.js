const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

// Marker of this patch version (B251: the assigned shift's window end). A source patched by an older version must be reinstalled.
const MARK = 'fieldPulseShiftDeadline';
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
  // JS sends the end of the assigned shift's open window (B251: a shift with no lunch break runs through 11:30–13:00);
  // used when it is later than now and not past 22:00 today. Without it, the fixed day: 07:30–11:30 → 11:30;
  // 13:00–17:30 → 17:30; a shift that registered overtime (17:00–17:29) runs until its overtime deadline
  // (≤ 22:00 the same day). Anything else expires immediately.
  const duration = `
    // Provider-owned expiry works when the JS runtime is suspended.
    @Volatile var fieldPulseOvertimeDeadline: Long = 0L
    @Volatile var fieldPulseShiftDeadline: Long = 0L
    internal fun fieldPulsePrivacyDeadlineMillis(): Long {
      val now = System.currentTimeMillis()
      val day = Math.floorDiv(now + 25200000L, 86400000L) * 86400000L - 25200000L
      val offset = now - day
      val shift = fieldPulseShiftDeadline
      if (shift > now && shift <= day + 79200000L) return shift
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
// JS passes `fieldPulseShiftDeadline` (epoch ms, the open window's end) to startLocationUpdatesAsync, and
// `fieldPulseOvertimeDeadline` only for an overtime shift (older native builds read only that one).
function patchLocationArguments(source) {
  if (guard(source, 'fieldPulseOvertimeDeadline')) return source;
  const anchor = '  @Field var foregroundService: LocationTaskServiceOptions? = null\n) : LocationOptions() {';
  if (!source.includes(anchor)) throw new Error('Expo Location task options changed; review overtime privacy deadline.');
  return source.replace(anchor, '  @Field var foregroundService: LocationTaskServiceOptions? = null,\n  @Field var fieldPulseOvertimeDeadline: Double? = null,\n  @Field var fieldPulseShiftDeadline: Double? = null\n) : LocationOptions() {');
}
function patchLocationModule(source) {
  if (guard(source, 'fieldPulsePrivacyDeadline')) return source;
  const anchor = 'mTaskManager.registerTask(taskName, LocationTaskConsumer::class.java, options.toMutableMap())';
  if (!source.includes(anchor)) throw new Error('Expo Location registration changed; review privacy deadline persistence.');
  return source.replace(anchor, `LocationHelpers.fieldPulseOvertimeDeadline = options.fieldPulseOvertimeDeadline?.toLong() ?: 0L
      LocationHelpers.fieldPulseShiftDeadline = options.fieldPulseShiftDeadline?.toLong() ?: 0L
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
// B192d patches below work on LF text (node_modules on Windows can be CRLF); Kotlin does not mind either.
const lf = source => source.replace(/\r\n/g, '\n');
const once = (text, anchor) => text.split(anchor).length === 2;
// 09/10: expo-task-manager restores the task after a kill or a reboot (BOOT_COMPLETED), but the consumer starts its
// foreground service only while the app is open, so GPS stays throttled until someone opens the app.
function patchLocationRestore(source) {
  const text = lf(source);
  if (text.includes('fieldPulseMayRestoreInBackground')) return text;
  const gate = '    if (!AppForegroundedSingleton.isForegrounded) {';
  const start = '      context.startForegroundService(serviceIntent)\n';
  const bound = '            mService?.let {\n              it.setParentContext(context)\n              it.startForeground(serviceOptions)\n            }';
  const helper = '  private fun stopForegroundService() {';
  if (![gate, start, bound, helper].every(anchor => once(text, anchor))) throw new Error('Expo Location foreground service start changed; review GPS restore after kill/reboot.');
  return text
    .replace(gate, '    if (!AppForegroundedSingleton.isForegrounded && !fieldPulseMayRestoreInBackground()) {')
    .replace(start, `      try {
        context.startForegroundService(serviceIntent)
      } catch (e: Exception) {
        // Android 12+ refuses a background start unless exempt (boot, battery optimisation off): keep the throttled updates.
        Log.w(TAG, "Foreground service not allowed now: " + e.message)
        return
      }
`)
    .replace(bound, `            mService?.let {
              it.setParentContext(context)
              try {
                it.startForeground(serviceOptions)
              } catch (e: Exception) {
                Log.w(TAG, "startForeground refused: " + e.message)
                it.stop()
                mService = null
              }
            }`)
    .replace(helper, `  // A restored task with the app closed brings its service back only inside today's privacy window, with background location.
  private fun fieldPulseMayRestoreInBackground(): Boolean {
    val task = mTask ?: return false
    if (((task.options["fieldPulsePrivacyDeadline"] as? Number)?.toLong() ?: 0L) <= System.currentTimeMillis()) return false
    val granted = { permission: String -> context.checkSelfPermission(permission) == android.content.pm.PackageManager.PERMISSION_GRANTED }
    return (granted(android.Manifest.permission.ACCESS_FINE_LOCATION) || granted(android.Manifest.permission.ACCESS_COARSE_LOCATION)) &&
      (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || granted(android.Manifest.permission.ACCESS_BACKGROUND_LOCATION))
  }

  private fun stopForegroundService() {`);
}
// 11: duplicates were filtered on wall-clock time, which goes back when a wrong clock is corrected; then every new point
// looked older than the last and was dropped until the process restarted. The time since boot never goes back.
function patchLocationClock(source) {
  const text = lf(source);
  const wall = '      val timestamp = location.time\n';
  const parts = text.split(wall).length - 1;
  if (parts === 0 && text.split('      val timestamp = location.elapsedRealtimeNanos\n').length === 3) return text;
  if (parts !== 2) throw new Error('Expo Location duplicate-location dedupe changed; review clock-jump handling.');
  return text.split(wall).join('      val timestamp = location.elapsedRealtimeNanos\n');
}
// 09: Android restarts the killed service (START_REDELIVER_INTENT) but nothing restores the task in the new process.
function patchLocationService(source) {
  const text = lf(source);
  if (text.includes('START_FLAG_REDELIVERY')) return text;
  const anchor = '      mKillService = extras.getBoolean("killService", false)\n    }\n    return START_REDELIVER_INTENT';
  if (!once(text, anchor)) throw new Error('Expo Location service restart changed; review GPS restore after a kill.');
  return text.replace(anchor, `      mKillService = extras.getBoolean("killService", false)
    }
    // Restarted after the process was killed: ask expo-task-manager (this app only) to restore the location task.
    if ((flags and START_FLAG_REDELIVERY) != 0) {
      sendBroadcast(Intent("expo.modules.taskManager.TaskBroadcastReceiver.INTENT_ACTION").setPackage(packageName))
    }
    return START_REDELIVER_INTENT`);
}
const PATCHES = [['LocationHelpers.kt', patchLocationHelpers], ['records/LocationArguments.kt', patchLocationArguments], ['LocationModule.kt', patchLocationModule], ['taskConsumers/LocationTaskConsumer.kt', patchLocationConsumer], ['taskConsumers/LocationTaskConsumer.kt', patchLocationRestore], ['taskConsumers/LocationTaskConsumer.kt', patchLocationClock], ['services/LocationTaskService.kt', patchLocationService]];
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
module.exports.patchLocationRestore = patchLocationRestore;
module.exports.patchLocationClock = patchLocationClock;
module.exports.patchLocationService = patchLocationService;
