import type { SessionStore } from "../ports/session-store";

/**
 * A session store that lives as long as the object: for tests, and for a server render that has no cookie to read.
 * It holds one string, so it cannot grow.
 */
export function createMemorySessionStore(initial: string | null = null): SessionStore {
  let value = initial;
  return {
    read: async (): Promise<string | null> => value,
    write: async (next: string): Promise<void> => {
      value = next;
    },
    clear: async (): Promise<void> => {
      value = null;
    },
  };
}
