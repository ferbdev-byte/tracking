import * as Font from 'expo-font';
import { fontFiles } from '../theme/fonts';

/**
 * Loads the app font (Geist, the web's font) before the first screen. Never blocks boot for long and never fails it: after 3 s, or on an error,
 * the app starts and Android draws its default font (a slow storage read on an old phone must not hold the splash).
 */
export function loadAppFonts(timeoutMs = 3000): Promise<boolean> {
  const load = Font.loadAsync(fontFiles()).then(() => true, (error) => { console.warn('[AppFonts] load failed:', error); return false; });
  const timeout = new Promise<boolean>(resolve => setTimeout(() => resolve(false), timeoutMs));
  return Promise.race([load, timeout]);
}
