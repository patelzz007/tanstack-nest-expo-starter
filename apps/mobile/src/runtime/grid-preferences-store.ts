// The phone's adapter for the data grid's preferences port (`GridPreferencesStore`, answer 35): AsyncStorage, which the
// app already uses for the query cache. Preferences are how a person laid a table out, not a secret, so SecureStore
// (the keychain, for the session) is the wrong place, and its values are capped near 2 KB on some phones; a saved
// layout with many columns and views can pass that. The remote store comes after #41.
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { GridPreferencesStore } from "@repo/ui-kit-logic";

/** The few calls of AsyncStorage the store uses, so a test or another key-value store can stand in. */
export interface PhoneKeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** What every grid entry's key starts with, so it never meets the query cache's entries in the same storage. */
export const GRID_PREFERENCES_KEY_PREFIX = "repo.data-grid.preferences:";

/**
 * A preferences store over `storage`, each key under {@link GRID_PREFERENCES_KEY_PREFIX}. A failing call rejects as
 * the storage did: the shared use cases turn that into a warning and the grid's defaults, never a failed grid.
 */
export function createPhoneGridPreferencesStore(storage: PhoneKeyValueStorage): GridPreferencesStore {
  return {
    get: async (key: string): Promise<string | null> => storage.getItem(`${GRID_PREFERENCES_KEY_PREFIX}${key}`),
    set: async (key: string, value: string): Promise<void> => storage.setItem(`${GRID_PREFERENCES_KEY_PREFIX}${key}`, value),
    remove: async (key: string): Promise<void> => storage.removeItem(`${GRID_PREFERENCES_KEY_PREFIX}${key}`),
  };
}

/** The app's grid preferences, kept in AsyncStorage across restarts. */
export const phoneGridPreferencesStore: GridPreferencesStore = createPhoneGridPreferencesStore(AsyncStorage);
