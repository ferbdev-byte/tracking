import { resetDeveloperAccess } from './DeveloperAccessState';
import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = 'auth_token';
const BLOCKED_KEY = 'auth_session_blocked';
let blocked = false;
let generation = 0;
let activeToken: string | null = null;
let mutations: Promise<unknown> = Promise.resolve();
function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = mutations.then(operation, operation);
  mutations = result.catch(() => {});
  return result;
}
async function secureStore(): Promise<any | null> {
  try {
    const store = require('expo-secure-store');
    return await store.isAvailableAsync() ? store : null;
  } catch { return null; }
}

/** Block synchronously before any logout I/O; persistence is handled by removeAuthToken. */
export function blockAuthSession() {
  const previous = activeToken;
  activeToken = null;
  blocked = true;
  generation++;
  resetDeveloperAccess();
  return previous;
}

export async function getAuthToken(): Promise<string | null> {
  const expected = generation;
  const current = () => !blocked && expected === generation;
  if (!current()) return null;
  try {
    if (await AsyncStorage.getItem(BLOCKED_KEY) === '1' || !current()) return null;
    const store = await secureStore();
    if (!store || !current()) return null;
    const token = await store.getItemAsync(TOKEN_KEY);
    if (!current()) return null;
    if (token) { activeToken = token; return token; }
    const legacy = await AsyncStorage.getItem(TOKEN_KEY);
    if (!legacy || !current()) return null;
    // Legacy plaintext is usable only after verified migration, never as a fallback.
    if (await setAuthToken(legacy) !== true) return null;
    return getAuthToken();
  } catch { return null; }
}

export function setAuthToken(token: string): Promise<boolean | null> {
  blockAuthSession();
  const expected = generation;
  return serialize(async () => {
    try {
      if (!token || expected !== generation) return null;
      await AsyncStorage.setItem(BLOCKED_KEY, '1');
      if (await AsyncStorage.getItem(BLOCKED_KEY) !== '1') return null;
      const store = await secureStore();
      if (!store) return null;
      await store.setItemAsync(TOKEN_KEY, token, { keychainAccessible: store.AFTER_FIRST_UNLOCK });
      if (await store.getItemAsync(TOKEN_KEY) !== token) return null;
      await AsyncStorage.removeItem(TOKEN_KEY);
      if (await AsyncStorage.getItem(TOKEN_KEY) !== null || expected !== generation) return null;
      await AsyncStorage.removeItem(BLOCKED_KEY);
      if (await AsyncStorage.getItem(BLOCKED_KEY) !== null || expected !== generation) {
        await AsyncStorage.setItem(BLOCKED_KEY, '1');
        return null;
      }
      blocked = false;
      activeToken = token;
      return true;
    } catch { return null; }
  });
}

export function removeAuthToken(): Promise<boolean | null> {
  blockAuthSession();
  return serialize(async () => {
    let successful = true;
    try {
      await AsyncStorage.setItem(BLOCKED_KEY, '1');
      if (await AsyncStorage.getItem(BLOCKED_KEY) !== '1') successful = false;
    } catch { successful = false; }
    const store = await secureStore();
    if (store) {
      try {
        await store.deleteItemAsync(TOKEN_KEY);
        if (await store.getItemAsync(TOKEN_KEY) !== null) successful = false;
      } catch { successful = false; }
    }
    try {
      await AsyncStorage.removeItem(TOKEN_KEY);
      if (await AsyncStorage.getItem(TOKEN_KEY) !== null) successful = false;
    } catch { successful = false; }
    // The session is gone, so a deferred "log out after the shift" has nothing left to do.
    try { await AsyncStorage.removeItem(LOGOUT_AFTER_SHIFT_KEY); } catch { /* not part of token removal */ }
    // Keep the non-secret logout marker across restarts, even after successful deletion.
    return successful ? true : null;
  });
}

// MS-061: "Duy trì đăng nhập" is stored as 'remember_me' by LoginScreen ('false' = off).
export const REMEMBER_ME_KEY = 'remember_me';
const IN_APP_RELOAD_KEY = 'session_in_app_reload';
/** An OTA "Cập nhật ngay" restarts JS in place; that is not the user closing the app. */
export async function markInAppReload(pending: boolean) {
  try { if (pending) await AsyncStorage.setItem(IN_APP_RELOAD_KEY, '1'); else await AsyncStorage.removeItem(IN_APP_RELOAD_KEY); } catch { /* best effort */ }
}
/** "Duy trì đăng nhập" was off but work was still on the device: log out at the first launch after it is done. */
export const LOGOUT_AFTER_SHIFT_KEY = 'logout_after_shift_pending';
// Same open-shift values ShiftRestore/ShiftPrivacy keep in 'attendance_shift_status' (read only).
const SHIFT_STATUS_KEY = 'attendance_shift_status';
export const OPEN_SHIFT_STATUSES = ['ACTIVE', 'ON_BREAK', 'BREAK', 'OVERTIME'];
export type LaunchSession = 'keep' | 'logout' | 'defer';

/**
 * Read once per app launch (MS-061). 'logout' only when "Duy trì đăng nhập" is off (or a logout was deferred),
 * this is not an OTA restart, no shift is open and nothing waits to sync. An open shift or queued points/check-ins
 * keep the session and mark LOGOUT_AFTER_SHIFT_KEY ('defer'). Any read failure keeps the session.
 */
export async function launchSessionDecision(countPendingSync: () => Promise<number>): Promise<LaunchSession> {
  try {
    const [remember, reload, deferred, shift] = await Promise.all([REMEMBER_ME_KEY, IN_APP_RELOAD_KEY, LOGOUT_AFTER_SHIFT_KEY, SHIFT_STATUS_KEY].map(key => AsyncStorage.getItem(key)));
    if (reload !== null) await AsyncStorage.removeItem(IN_APP_RELOAD_KEY);
    if (reload === '1' || (remember !== 'false' && deferred !== '1')) return 'keep';
    let busy = OPEN_SHIFT_STATUSES.includes(shift || '');
    if (!busy) { try { busy = await countPendingSync() > 0; } catch { busy = true; } }
    if (!busy) return 'logout';
    await AsyncStorage.setItem(LOGOUT_AFTER_SHIFT_KEY, '1');
    return 'defer';
  } catch { return 'keep'; }
}

export const getToken = getAuthToken;
export const setToken = setAuthToken;
export const removeToken = removeAuthToken;
