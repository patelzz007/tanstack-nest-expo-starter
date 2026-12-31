// The browser's adapter of the `GridIdGenerator` port: `crypto.randomUUID()`, so a transaction's id is unique across
// tabs, reloads and people, and a server can tell a retry from a new change. Web-only; React Native supplies its own.

import type { GridIdGenerator } from "@repo/ui-kit-logic";

/** New random ids for transactions. */
export const webGridIdGenerator: GridIdGenerator = {
  next: (): string => globalThis.crypto.randomUUID(),
};
