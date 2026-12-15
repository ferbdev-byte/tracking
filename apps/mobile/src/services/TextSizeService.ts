import * as Updates from 'expo-updates';
import { markInAppReload } from './TokenStorage';
import { saveTextSize, TextSizeKey } from '../theme/textScale';

/**
 * Tôi › Cỡ chữ (B116): keep the size on this phone, then restart the app so every screen is drawn at it. A restart for
 * this is not the person reopening the app, so the session stays (as for an update, MS-061).
 * 'ok' = restarting; 'reopen' = saved, the app could not restart itself; 'no-store' = this build cannot keep it.
 */
export async function applyTextSize(key: TextSizeKey): Promise<'ok' | 'reopen' | 'no-store'> {
  if (!(await saveTextSize(key))) return 'no-store';
  try {
    await markInAppReload(true);
    await Updates.reloadAsync();
    return 'ok';
  } catch {
    await markInAppReload(false).catch(() => {});
    return 'reopen';
  }
}
