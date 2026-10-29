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
    // Keep the non-secret logout marker across restarts, even after successful deletion.
    return successful ? true : null;
  });
}

export const getToken = getAuthToken;
export const setToken = setAuthToken;
export const removeToken = removeAuthToken;
