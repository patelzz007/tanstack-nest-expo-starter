// The in-memory preferences store: for tests, for native screens that need no persistence, and for a server render,
// where nothing is kept between requests. It lives here because it needs no platform at all.

import type { GridPreferencesStore } from "../ports/grid-ports";

/**
 * A store that keeps its entries in a `Map` for as long as it lives. `entries` seeds it; it is copied, so changing
 * it afterwards changes nothing. A `Map` rather than an object, so a key such as `__proto__` is only a key.
 */
export function createMemoryGridPreferencesStore(entries: Iterable<readonly [string, string]> = []): GridPreferencesStore {
  const values = new Map<string, string>(entries);
  return {
    get(key: string): Promise<string | null> {
      return Promise.resolve(values.get(key) ?? null);
    },
    set(key: string, value: string): Promise<void> {
      values.set(key, value);
      return Promise.resolve();
    },
    remove(key: string): Promise<void> {
      values.delete(key);
      return Promise.resolve();
    },
  };
}
