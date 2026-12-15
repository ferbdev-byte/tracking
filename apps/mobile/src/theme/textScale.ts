// A+ (B116 app cho người mới): the reader's own text size, kept on this phone only. Read once, synchronously, when the theme
// loads (styles are built at import), so changing it restarts the app. Old builds without SecureStore and the web/test
// runner read "Vừa".
import { Platform } from 'react-native';

export const TEXT_SIZES = [
  { key: 'md', title: 'Chữ vừa', scale: 1 },
  { key: 'lg', title: 'Chữ lớn (A+)', scale: 1.15 },
  { key: 'xl', title: 'Chữ rất lớn (A++)', scale: 1.3 },
] as const;
export type TextSizeKey = typeof TEXT_SIZES[number]['key'];
const KEY = 'text_size_v1';

function store(): any | null {
  if (Platform.OS === 'web') return null;
  try { return require('expo-secure-store'); } catch { return null; }
}

export function readTextSize(): TextSizeKey {
  try {
    const v = store()?.getItem?.(KEY);
    return TEXT_SIZES.some(s => s.key === v) ? v : 'md';
  } catch { return 'md'; }
}

export const TEXT_SIZE: TextSizeKey = readTextSize();
const SCALE: number = TEXT_SIZES.find(s => s.key === TEXT_SIZE)!.scale;

/** Reading text and titles (≤ 20 px) grow with A+; the big figures (clock, totals) keep their size so they still fit. */
export function scaled(fontSize: number, lineHeight: number, scale = SCALE) {
  const k = fontSize <= 20 ? scale : 1;
  return { fontSize: Math.round(fontSize * k), lineHeight: Math.round(lineHeight * k) };
}

/** Saves the choice; the caller restarts the app so every screen picks it up. */
export async function saveTextSize(key: TextSizeKey): Promise<boolean> {
  try { const s = store(); if (!s) return false; await s.setItemAsync(KEY, key); return true; } catch { return false; }
}
