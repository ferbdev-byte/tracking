import * as Updates from 'expo-updates';

/** Which JS this phone runs: install version and the first 8 characters of the update id; null update = the JS inside
 * the APK (an embedded launch has an id of its own, which would pass for an update). */
export function runningUpdate(): { install: string; update: string | null } {
  return { install: Updates.runtimeVersion || '?', update: !Updates.isEmbeddedLaunch && Updates.updateId ? Updates.updateId.slice(0, 8) : null };
}

let lastCheckTime = 0;
const ONE_HOUR = 60 * 60 * 1000;
let inFlight: Promise<void> | null = null;

export const prefetchUpdate = async (force: boolean = false) => {
  if (inFlight) return inFlight;
  if (__DEV__ || !Updates.isEnabled) {
    return;
  }

  const now = Date.now();
  if (!force && now - lastCheckTime < ONE_HOUR) {
    return; // Throttle checks to max 1 per hour unless forced (e.g. on mount)
  }

  inFlight = (async () => { try {
    lastCheckTime = Date.now();
    const update = await Updates.checkForUpdateAsync();
    
    if (update.isAvailable) {
      await Updates.fetchUpdateAsync();
      console.log('Update downloaded and will be applied on next app launch');
    }
  } catch (error) {
    // Silently swallow errors as requested, do not crash or block startup
    console.error('Error fetching update:', error);
    lastCheckTime = 0; // A failed network check must remain retryable.
  } })();
  try { await inFlight; } finally { inFlight = null; }
};
