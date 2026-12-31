// The browser's adapters of the GridPreferencesStore port: `localStorage`, which keeps a grid's preferences across
// visits, and `sessionStorage`, which keeps them for one tab. Web-only, so they live here and not in @repo/ui-kit-logic.
//
// They are thin: they only read and write text. A failure (a full quota, storage blocked by the browser's privacy
// settings) rejects, and the use cases turn it into a warning, so the grid never fails because storage did. On the
// server there is no storage: reads find nothing and writes do nothing, and the browser render loads the preferences.

import { isBrowserRuntime, type GridPreferencesStore } from "@repo/ui-kit-logic";

/**
 * The prefix today's DataTable keys its entries with. Keeping it means an entry the old table saved under a grid's
 * key is read, and migrated, by the new grid with the same key.
 */
export const DEFAULT_PREFERENCES_STORAGE_PREFIX = "datatable:v2:default:";

/** Which Web Storage area a store uses. */
export type WebStorageArea = "local" | "session";

/** How a Web Storage store names its keys. */
export interface WebStoragePreferencesStoreOptions {
  /** Put before every key, so one origin's apps or tenants keep apart. Defaults to {@link DEFAULT_PREFERENCES_STORAGE_PREFIX}. */
  readonly prefix?: string;
}

/** The storage area, or `null` on the server. Reading `window.localStorage` itself throws where storage is blocked. */
function storageArea(area: WebStorageArea): Storage | null {
  if (!isBrowserRuntime()) {
    return null;
  }
  return area === "local" ? window.localStorage : window.sessionStorage;
}

/** A GridPreferencesStore over one Web Storage area. */
export function createWebStorageGridPreferencesStore(
  area: WebStorageArea,
  options: WebStoragePreferencesStoreOptions = {},
): GridPreferencesStore {
  const prefix = options.prefix ?? DEFAULT_PREFERENCES_STORAGE_PREFIX;
  return {
    async get(key: string): Promise<string | null> {
      return storageArea(area)?.getItem(`${prefix}${key}`) ?? null;
    },
    async set(key: string, value: string): Promise<void> {
      storageArea(area)?.setItem(`${prefix}${key}`, value);
    },
    async remove(key: string): Promise<void> {
      storageArea(area)?.removeItem(`${prefix}${key}`);
    },
  };
}

/** Preferences kept in `localStorage`: across visits, on this browser. */
export function createLocalStorageGridPreferencesStore(options: WebStoragePreferencesStoreOptions = {}): GridPreferencesStore {
  return createWebStorageGridPreferencesStore("local", options);
}

/** Preferences kept in `sessionStorage`: for as long as this tab is open. */
export function createSessionStorageGridPreferencesStore(options: WebStoragePreferencesStoreOptions = {}): GridPreferencesStore {
  return createWebStorageGridPreferencesStore("session", options);
}
