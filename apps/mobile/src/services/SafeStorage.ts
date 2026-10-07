import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * A safe wrapper around AsyncStorage.getItem to handle corrupted JSON gracefully.
 */
export const safeGetItem = async (key: string): Promise<any | null> => {
  try {
    const rawData = await AsyncStorage.getItem(key);
    if (!rawData) return null;

    // Only JSON strings should be parsed. If it's a raw string, JSON.parse might fail,
    // so we handle SyntaxError specifically.
    return JSON.parse(rawData);
  } catch (error) {
    if (error instanceof SyntaxError) {
      console.warn(`[SafeStorage] SyntaxError parsing key "${key}". Corrupted data detected. Removing key.`, error);
      await AsyncStorage.removeItem(key);
      return null;
    }
    // For other I/O errors, re-throw them
    console.error(`[SafeStorage] Failed to read key "${key}":`, error);
    throw error;
  }
};
