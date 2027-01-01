// The todos table's read port (CQRS, ADR-0034): the page `useTodoPage` read, handed to the grid as a `GridQueryPort`.
// The grid never fetches the todos itself. The address holds every slice it would ask for (search, filter, order,
// page), `useTodoPage` reads that page through `@repo/query` and its cache, and this port only passes on what came
// back. So `peek` and `load` ignore the grid's query on purpose: it always asks for the page the address names, because
// the table's slices are controlled from the address. A new answer is a new port, and the grid reads it again.

import type { GridPage, Page, Todo } from "@repo/contracts";
import type { GridCallOptions, GridLoadError, GridQueryCapabilities, GridQueryPort, GridResult } from "@repo/ui-kit-logic";
import { useMemo } from "react";

/** The part of a `useTodoPage` result the port reads. */
export interface TodoPageState {
  /** The page, once one was read. */
  readonly data: Page<Todo> | undefined;
  /** Why the last read failed, or `null`. */
  readonly error: Error | null;
  /** Whether `data` is the page before, kept on screen while the asked one loads. */
  readonly isPlaceholderData: boolean;
  /** Reads the page again. */
  readonly refetch: () => Promise<object>;
}

/** The API searches, filters, sorts, pages and counts the todos; the grid does none of it on the rows it has. */
const CAPABILITIES: GridQueryCapabilities = { sorting: true, filtering: true, search: true, grouping: false, totals: true };

/** What a load that was cancelled answers. The grid drops it. */
const ABORTED: GridResult<GridPage<Todo>, GridLoadError> = { ok: false, error: { code: "aborted", message: "" } };

/** What the table says when the todos could not be read, with the reason the API gave. */
export function describeReadFailure(page: Pick<TodoPageState, "data">, error: Error): string {
  const problem = page.data === undefined ? "The todos could not be loaded" : "This list may be out of date";
  return `${problem}. ${error.message}.`;
}

/**
 * The page to show at once: the one that was read, unless it is the page before (the asked one is on its way) or the
 * read failed (the grid then shows why, and offers to try again). A page can be empty although todos match: all of it
 * was just deleted and those that move up are on their way. It is still the page, so the deleted todos do not linger.
 */
export function heldTodoPage(page: TodoPageState): GridPage<Todo> | null {
  const { data, error, isPlaceholderData } = page;
  if (data === undefined || error !== null || isPlaceholderData) return null;
  // A numbered page always has its count; a page without one is counted as unknown.
  return { rows: data.data, total: data.meta.total ?? null, nextCursor: null };
}

/** Resolves once `signal` aborts, with the answer the grid drops; never without a signal. */
function waitUntilAborted(signal: AbortSignal | undefined): Promise<GridResult<GridPage<Todo>, GridLoadError>> {
  return new Promise((resolve): void => {
    signal?.addEventListener("abort", (): void => resolve(ABORTED), { once: true });
  });
}

/**
 * The port over one `useTodoPage` result. `peek` holds its page (see `heldTodoPage`). The grid reads a held page
 * without loading, except on "Try again", which loads even a held page; `load` then answers that page at once. When it
 * holds none: after a failure it answers the failure once, and on the grid's "Try again" reads the page again; otherwise the
 * page is on its way, so it waits, and the grid keeps the rows it showed. Either way the next answer is a new port.
 */
export function todoGridSource(page: TodoPageState): GridQueryPort<Todo> {
  const held = heldTodoPage(page);
  const { error, refetch } = page;
  let hasReported = false;

  return {
    capabilities: CAPABILITIES,
    peek: (): GridPage<Todo> | null => held,
    load: async (_query, { signal }: GridCallOptions): Promise<GridResult<GridPage<Todo>, GridLoadError>> => {
      if (held !== null) return { ok: true, value: held };
      if (error !== null && !hasReported) {
        // React runs an effect twice in development, cancelling the first at once; only a load that lives says why.
        await Promise.resolve();
        if (signal?.aborted === true) return ABORTED;
        hasReported = true;
        return { ok: false, error: { code: "unavailable", message: describeReadFailure(page, error) } };
      }
      if (hasReported) void refetch();
      return waitUntilAborted(signal);
    },
  };
}

/** The port over `page`, the same while what it reads is the same. */
export function useTodoGridSource(page: TodoPageState): GridQueryPort<Todo> {
  const { data, error, isPlaceholderData, refetch } = page;
  return useMemo(
    (): GridQueryPort<Todo> => todoGridSource({ data, error, isPlaceholderData, refetch }),
    [data, error, isPlaceholderData, refetch],
  );
}
