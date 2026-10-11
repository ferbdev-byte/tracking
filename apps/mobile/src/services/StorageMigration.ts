import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { applySchemaV1 } from './schema';

// We use 1 because this is the first time we are formalizing the migration.
// Existing apps without this key will undergo a clean wipe (except whitelist) when first migrating.
const APP_DATA_VERSION = 1;
const APP_DATA_VERSION_KEY = 'APP_DATA_VERSION';

// Whitelist of keys to keep during a hard wipe. 
// Used actual string values of constants from TrackingScreen.tsx
const KEYS_TO_KEEP = [
  'auth_token', 
  'user', 
  'attendance_shift_status', 
  'attendance_shift_start_time', 
  APP_DATA_VERSION_KEY
];

let migrationPromise: Promise<void> | null = null;

const runAsyncStorageMigration = async () => {
  try {
    const rawVersion = await AsyncStorage.getItem(APP_DATA_VERSION_KEY);
    const currentVersion = rawVersion ? parseInt(rawVersion, 10) : 0;

    if (currentVersion < APP_DATA_VERSION) {
      console.log(`[Migration] AsyncStorage version mismatch (Current: ${currentVersion}, Target: ${APP_DATA_VERSION}).`);
      
      if (currentVersion < 1) {
        // V1: We do NOT wipe unknown keys because we are not 100% sure of all valid keys used by libraries 
        // (e.g. React Navigation, Expo). Instead, we rely on SafeStorage (safeGetItem) to selectively
        // remove corrupt JSON keys.
        console.log(`[Migration] Initializing AsyncStorage V1 (skipping mass wipe).`);
      }

      await AsyncStorage.setItem(APP_DATA_VERSION_KEY, APP_DATA_VERSION.toString());
      console.log('[Migration] AsyncStorage migration complete.');
    }
  } catch (error) {
    console.error('[Migration] AsyncStorage migration failed:', error);
    throw error;
  }
};

const runSQLiteMigration = async () => {
  let db: SQLite.SQLiteDatabase | null = null;
  try {
    db = await SQLite.openDatabaseAsync('tracking.db');
    // Enable WAL for performance
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');

    const TARGET_SQLITE_VERSION = 2; // Target version matches the available schema migrations

    // Chạy trong Transaction
    await db.withExclusiveTransactionAsync(async (txn: SQLite.SQLiteDatabase) => {
      const result = await txn.getAllAsync<{ user_version: number }>('PRAGMA user_version');
      const currentVersion = result[0]?.user_version || 0;

      if (currentVersion < TARGET_SQLITE_VERSION) {
        console.log(`[Migration] SQLite version mismatch. Running migrations...`);
        
        if (currentVersion < 1) {
          // Version 1: Initial schema
          await applySchemaV1(txn);
        }

        if (currentVersion < 2) {
          // Version 2: Ensure checkins table has type and locationUnavailable
          await applySchemaV1(txn);
        }
            


        // Future migrations can be added here as: if (currentVersion < 2) { ... }

        // Commit version update within the same transaction to guarantee atomicity
        await txn.execAsync(`PRAGMA user_version = ${TARGET_SQLITE_VERSION}`);
        console.log('[Migration] SQLite migration complete.');
      }
    });
  } catch (error) {
    console.error('[Migration] SQLite migration failed:', error);
    throw error;
  } finally {
    if (db) {
      await db.closeAsync().catch(() => {});
    }
  }
};

/**
 * Singleton Promise that ensures migrations run exactly once per JS context.
 * Can be safely awaited by App.tsx and BackgroundTasks simultaneously.
 */
export const ensureMigrated = (): Promise<void> => {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      console.log('[Migration] Starting migration gate...');
      await runAsyncStorageMigration();
      await runSQLiteMigration();
      console.log('[Migration] All migrations successful. Boot gate opened.');
    })().catch((err) => {
      // Clear the promise so subsequent calls can retry
      migrationPromise = null;
      throw err;
    });
  }
  return migrationPromise;
};
