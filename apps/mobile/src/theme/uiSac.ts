// Sáng / tối (B270, kiểu D · Vòng Ngọc): the reader's own choice, kept on this phone only and read once, synchronously, when
// the theme loads — the contract of theme/textScale.ts (styles are built at import, so a change restarts the app:
// services/TextSizeService.applyUiSac). Imports nothing at the top: theme/designTokens.ts loads in Node tests that cannot
// load react-native. The web and the tests read 'sang'.
export type UiSac = 'sang' | 'toi';
const KEY = 'ui_sac_v1';

function store(): any | null {
  // React Native sets navigator.product; a browser or Node does not, and neither has a SecureStore to read.
  if ((globalThis as any).navigator?.product !== 'ReactNative') return null;
  try { return require('expo-secure-store'); } catch { return null; }
}

export function readUiSac(): UiSac {
  try { return store()?.getItem?.(KEY) === 'toi' ? 'toi' : 'sang'; } catch { return 'sang'; }
}

export const UI_SAC: UiSac = readUiSac();

/** Saves the choice; the caller restarts the app so every screen picks it up. */
export async function saveUiSac(sac: UiSac): Promise<boolean> {
  try { const s = store(); if (!s) return false; await s.setItemAsync(KEY, sac); return true; } catch { return false; }
}
