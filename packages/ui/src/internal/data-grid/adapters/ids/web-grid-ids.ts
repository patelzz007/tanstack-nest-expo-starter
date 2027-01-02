// The browser's adapter of the `GridIdGenerator` port: `newGridCommandId`, the one id generator of the grid's commands
// and transactions. It is a random UUID, so a transaction's id is unique across tabs, reloads and people, and a server
// can tell a retry from a new change; over plain http, where the browser has no `crypto.randomUUID`, it is a time and
// counter unique within the page. Web-only; React Native supplies its own.

import type { GridIdGenerator } from "@repo/ui-kit-logic";

import { newGridCommandId } from "../../features/bulk-actions/grid-command-id";

/** New ids for transactions, from the grid's one command id generator. */
export const webGridIdGenerator: GridIdGenerator = {
  next: newGridCommandId,
};
