import * as Updates from 'expo-updates';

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
