import { resetDeveloperAccess } from './DeveloperAccessState';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Key valid format: letters, numbers, '.', '-', '_'
const TOKEN_KEY = 'auth_token';

let isSecureStoreChecked = false;
let secureStoreModule: any = null;

/**
 * Lazily loads expo-secure-store using require within a try/catch.
 * If the native binary lacks the module (e.g., older app builds receiving OTA),
 * it returns null without crashing the app.
 */
async function getSecureStore(): Promise<any | null> {
  if (isSecureStoreChecked) return secureStoreModule;
  isSecureStoreChecked = true;
  try {
    const mod = require('expo-secure-store');
    if (mod && typeof mod.getItemAsync === 'function') {
      const isAvailable = typeof mod.isAvailableAsync === 'function' ? await mod.isAvailableAsync() : true;
      if (isAvailable) {
        secureStoreModule = mod;
      }
    }
  } catch (err) {
    // Binary lacks expo-secure-store native module: safely fall back to AsyncStorage
    console.warn('[TokenStorage] expo-secure-store native module unavailable, using AsyncStorage fallback:', err);
    secureStoreModule = null;
  }
  return secureStoreModule;
}

/**
 * Securely retrieves the authentication token.
 * - When SecureStore is unavailable: reads from AsyncStorage, never throws, never crashes.
 * - When SecureStore is available: reads from SecureStore; if not found, reads legacy AsyncStorage token,
 *   migrates it to SecureStore, and ONLY removes AsyncStorage copy AFTER verifying it matches.
 * - Never throws. Returns null on any failure.
 */
export async function getAuthToken(): Promise<string | null> {
  try {
    const SecureStore = await getSecureStore();

    if (SecureStore) {
      try {
        const token = await SecureStore.getItemAsync(TOKEN_KEY);
        if (token) return token;
      } catch (readErr) {
        console.warn('[TokenStorage] Error reading SecureStore:', readErr);
        // Fall through to legacy check without throwing
      }

      // Check for legacy token in AsyncStorage
      try {
        const legacyToken = await AsyncStorage.getItem(TOKEN_KEY);
        if (legacyToken) {
          try {
            await SecureStore.setItemAsync(TOKEN_KEY, legacyToken, {
              keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
            });
            const verified = await SecureStore.getItemAsync(TOKEN_KEY);
            if (verified === legacyToken) {
              await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
            }
          } catch (migErr) {
            // SecureStore write/verify failed: keep legacy token intact, do not delete, do not crash
            console.warn('[TokenStorage] Migration to SecureStore failed, keeping legacy token:', migErr);
          }
          return legacyToken;
        }
      } catch (asyncErr) {
        console.warn('[TokenStorage] Error reading legacy token from AsyncStorage:', asyncErr);
      }

      return null;
    }

    // Fallback: SecureStore not available in this binary -> read directly from AsyncStorage
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch (err) {
    console.warn('[TokenStorage] getAuthToken error:', err);
    return null;
  }
}

/**
 * Securely stores the authentication token.
 * - If SecureStore is available, persists to SecureStore and removes old AsyncStorage copy.
 * - If SecureStore is unavailable or fails, persists to AsyncStorage.
 * - Never throws. Returns true or null on failure.
 */
export async function setAuthToken(token: string): Promise<boolean | null> {
  resetDeveloperAccess();
  try {
    const SecureStore = await getSecureStore();

    if (SecureStore) {
      try {
        await SecureStore.setItemAsync(TOKEN_KEY, token, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
        });
        // Clear old legacy token if present
        await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
        return true;
      } catch (secErr) {
        console.warn('[TokenStorage] Failed to write SecureStore, falling back to AsyncStorage:', secErr);
      }
    }

    // Fallback: write to AsyncStorage
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return true;
  } catch (err) {
    console.error('[TokenStorage] Failed to persist token:', err);
    return null;
  }
}

/**
 * Removes the authentication token from BOTH SecureStore and AsyncStorage.
 * Never throws. Returns true or null on failure.
 */
export async function removeAuthToken(): Promise<boolean | null> {
  resetDeveloperAccess();
  try {
    const SecureStore = await getSecureStore();
    if (SecureStore) {
      await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    }
    await AsyncStorage.removeItem(TOKEN_KEY);
    return true;
  } catch (err) {
    console.warn('[TokenStorage] Error deleting token:', err);
    return null;
  }
}

// Aliases matching prompt conventions (getToken/setToken/removeToken)
export const getToken = getAuthToken;
export const setToken = setAuthToken;
export const removeToken = removeAuthToken;
