// The phone's adapter for the `SessionStore` port of @repo/auth: one value in the iOS keychain or the Android keystore,
// through expo-secure-store. AsyncStorage would keep the session in plain text (D5). The API client of #41 keeps its
// session here; until then the unconnected gateway has no session to keep, and only the tests' fake uses it.
import type { SessionStore } from "@repo/auth";
import {
  deleteItemAsync,
  getItemAsync,
  type SecureStoreOptions,
  setItemAsync,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY,
} from "expo-secure-store";

/** Where the session is kept. SecureStore keys may hold letters, digits, ".", "-" and "_" only. */
export const SESSION_KEY = "auth.session";

/**
 * Readable only while the phone is unlocked, and never copied to another phone by a backup: a session belongs to this
 * device. The app reads it in the foreground only, so it needs no wider access. Android ignores this, and its backup is
 * kept off by the config plugin in app.json.
 */
const OPTIONS: SecureStoreOptions = { keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/**
 * One string kept in secure storage under `key`, in the shape of the `SessionStore` port, so that any small secret of
 * the feature can use it. A value that cannot be read back (Android drops the key that encrypts it when the screen lock
 * is removed) counts as no value, as the port asks, and is deleted so that the next read does not fail again.
 */
export function createSecureStoreItem(key: string): SessionStore {
  return {
    read: async (): Promise<string | null> => {
      try {
        return await getItemAsync(key, OPTIONS);
      } catch {
        // If deleting fails too, the next read fails the same way, which again counts as no value.
        await deleteItemAsync(key, OPTIONS).catch((): void => undefined);
        return null;
      }
    },
    write: async (value: string): Promise<void> => setItemAsync(key, value, OPTIONS),
    clear: async (): Promise<void> => deleteItemAsync(key, OPTIONS),
  };
}

/** The session store of the phone. */
export function createSecureSessionStore(): SessionStore {
  return createSecureStoreItem(SESSION_KEY);
}
