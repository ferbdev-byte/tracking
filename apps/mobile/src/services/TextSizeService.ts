import * as Updates from 'expo-updates';
import { markInAppReload } from './TokenStorage';
import { saveTextSize, TextSizeKey } from '../theme/textScale';
import { saveUiSac, UiSac } from '../theme/uiSac';

type Applied = 'ok' | 'reopen' | 'no-store';
async function restart(saved: boolean): Promise<Applied> {
  if (!saved) return 'no-store';
  try {
    await markInAppReload(true);
    await Updates.reloadAsync();
    return 'ok';
  } catch {
    await markInAppReload(false).catch(() => {});
    return 'reopen';
  }
}

/**
 * Tôi › Cỡ chữ (B116): keep the size on this phone, then restart the app so every screen is drawn at it. A restart for
 * this is not the person reopening the app, so the session stays (as for an update, MS-061).
 * 'ok' = restarting; 'reopen' = saved, the app could not restart itself; 'no-store' = this build cannot keep it.
 */
export async function applyTextSize(key: TextSizeKey): Promise<Applied> {
  return restart(await saveTextSize(key));
}

/** Tôi › Giao diện (B270, kiểu D): keep Sáng or Tối on this phone and restart, the same way and with the same answers. */
export async function applyUiSac(sac: UiSac): Promise<Applied> {
  return restart(await saveUiSac(sac));
}
