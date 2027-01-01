// The read side of a native table (CQRS, ADR-0034; #51, every table reads from the server): a grid query goes out
// through `GridQueryPort`, a page comes back. Each new query cancels the one before, and an answer to an older query is
// never shown over a newer one. With `accumulate` (an infinite list) the page after the last one loaded is appended,
// as long as the rest of the query is the same. A port that can `watch` is followed instead, so a background refresh
// or the cache read again after a command shows without the table asking; a port that can `peek` shows the page its
// cache holds at once.
//
// It is the web kit's `useGridSource` without the server render (a phone renders on the phone only): the two keep the
// same result, so the web and native tables describe a load the same way. `DataTable` uses it, and a `DataGrid` over
// a caller's TanStack table uses it directly (`manualSorting`, `manualFiltering`, `manualPagination`).

import type { GridPage, GridQuery } from "@repo/contracts";
import type { GridQueryPort, GridQuerySnapshot, GridQueryWatch } from "@repo/ui-kit-logic";
import * as React from "react";

/** How far a table's rows are: `loading` before the first page, `refreshing` while a newer one is on its way. */
export type GridSourceStatus = "loading" | "refreshing" | "ready" | "error";

/** What the read side holds: the rows to show and how they came. */
export interface GridSourceResult<TRow> {
  readonly rows: readonly TRow[];
  readonly status: GridSourceStatus;
  /** Why the latest load failed (the port's words, or empty when it gave none), or `null`. */
  readonly error: string | null;
  /** Every matching row, or `null` when the server does not count. */
  readonly total: number | null;
  readonly nextCursor: string | null;
  /** Whether the rows shown belong to a query other than the one asked for, beyond its next page. */
  readonly stale: boolean;
  /** Loads the same query again. */
  readonly retry: () => void;
}

/** What the last finished load answered. */
interface Loaded<TRow> {
  /** The request it answered: the attempt and the query, or `null` before any answer. */
  readonly request: string | null;
  /** The query without its cursor, of the rows held. */
  readonly base: string | null;
  readonly rows: readonly TRow[];
  readonly total: number | null;
  readonly nextCursor: string | null;
  readonly error: string | null;
}

/** The query without its cursor: two queries with the same base are pages of one result. */
export function gridQueryBaseOf(query: GridQuery): string {
  const { pagination } = query;
  return JSON.stringify({
    ...query,
    pagination: pagination.kind === "cursor" ? { kind: "cursor", pageSize: pagination.pageSize } : pagination,
  });
}

/** Whether `query` asks for the page right after the rows held, so its rows are appended. */
function continues<TRow>(loaded: Loaded<TRow>, query: GridQuery, base: string): boolean {
  const { pagination } = query;
  return (
    loaded.base === base && pagination.kind === "cursor" && pagination.cursor !== null && pagination.cursor === loaded.nextCursor
  );
}

/** Nothing answered yet. */
function nothingLoaded<TRow>(): Loaded<TRow> {
  return { request: null, base: null, rows: [], total: null, nextCursor: null, error: null };
}

/** The key of one request: the attempt and the query. */
function requestOf(attempt: number, query: GridQuery): string {
  return `${String(attempt)}:${JSON.stringify(query)}`;
}

/** The page a port's cache holds for `query`, or `null`. */
function peekOf<TRow>(source: GridQueryPort<TRow>, query: GridQuery): GridPage<TRow> | null {
  return source.peek?.(query) ?? null;
}

/** Whether two pages hold the same rows, one by one: a port may build a new array for the same rows. */
function sameRows<TRow>(shown: readonly TRow[], held: readonly TRow[]): boolean {
  return shown.length === held.length && shown.every((row: TRow, index: number): boolean => row === held.at(index));
}

/** Whether `loaded` already is `page` as the answer to `request`, so keeping it again changes nothing. */
function sameAnswer<TRow>(loaded: Loaded<TRow>, request: string, page: GridPage<TRow>): boolean {
  return (
    loaded.request === request &&
    sameRows(loaded.rows, page.rows) &&
    loaded.total === page.total &&
    loaded.nextCursor === page.nextCursor
  );
}

/** A held page as the read side's result: ready and current. */
function peekedResult<TRow>(page: GridPage<TRow>, retry: () => void): GridSourceResult<TRow> {
  return { rows: page.rows, status: "ready", error: null, total: page.total, nextCursor: page.nextCursor, stale: false, retry };
}

/** The read side over `load`: one load per query (and per retry), the one before cancelled. */
function useLoadedSource<TRow>(
  source: GridQueryPort<TRow>,
  query: GridQuery,
  accumulate: boolean,
  active: boolean,
): GridSourceResult<TRow> {
  const [loaded, setLoaded] = React.useState<Loaded<TRow>>(nothingLoaded);
  const [attempt, setAttempt] = React.useState(0);
  // A page the cache holds is shown as it is, unless accumulating (the pages after it append to what was loaded).
  const held = !active || accumulate || attempt > 0 ? null : peekOf(source, query);
  // It is also kept as the last answer (adjusted during render, as React does for state derived from props), so a
  // newer query the port does not hold shows these rows, stale, while it loads.
  const heldRequest = requestOf(attempt, query);
  if (held !== null && !sameAnswer(loaded, heldRequest, held)) {
    const { rows, total, nextCursor } = held;
    setLoaded({ request: heldRequest, base: gridQueryBaseOf(query), rows, total, nextCursor, error: null });
  }

  React.useEffect((): (() => void) | undefined => {
    if (!active || (attempt === 0 && !accumulate && peekOf(source, query) !== null)) {
      return undefined;
    }
    const controller = new AbortController();
    const asked = requestOf(attempt, query);
    const askedBase = gridQueryBaseOf(query);
    source.load(query, { signal: controller.signal }).then(
      (result): void => {
        if (controller.signal.aborted) {
          return;
        }
        setLoaded((previous: Loaded<TRow>): Loaded<TRow> => {
          if (!result.ok) {
            return { ...previous, request: asked, error: result.error.message };
          }
          const append = accumulate && continues(previous, query, askedBase);
          return {
            request: asked,
            base: askedBase,
            rows: append ? [...previous.rows, ...result.value.rows] : result.value.rows,
            total: result.value.total,
            nextCursor: result.value.nextCursor,
            error: null,
          };
        });
      },
      (): void => {
        // A port should answer a failure as a result; one that rejects still ends the load, as an error in the
        // table's own words, so the table never stays "loading".
        if (!controller.signal.aborted) {
          setLoaded((previous: Loaded<TRow>): Loaded<TRow> => ({ ...previous, request: asked, error: "" }));
        }
      },
    );
    return (): void => {
      controller.abort();
    };
  }, [source, query, accumulate, attempt, active]);

  const retry = React.useCallback((): void => {
    setAttempt((count: number): number => count + 1);
  }, []);
  if (held !== null) {
    return peekedResult(held, retry);
  }
  const answered = loaded.request === requestOf(attempt, query);
  const pending = loaded.request === null ? "loading" : "refreshing";
  const settled = loaded.error === null ? "ready" : "error";
  return {
    rows: loaded.rows,
    status: answered ? settled : pending,
    error: answered ? loaded.error : null,
    total: loaded.total,
    nextCursor: loaded.nextCursor,
    stale: loaded.base !== null && loaded.base !== gridQueryBaseOf(query),
    retry,
  };
}

/** What a watch shows: its snapshot, and the query it follows, as a key. */
interface WatchView<TRow> {
  readonly snapshot: GridQuerySnapshot<TRow>;
  readonly following: string;
}

/**
 * A port's watch as an external store: subscribing starts it on the query it was last told to follow. The query it
 * follows is part of what it shows, so a render reads it through the store, never as a value held outside React.
 */
interface WatchStore<TRow> {
  readonly subscribe: (notify: () => void) => () => void;
  /** The same object while neither the snapshot nor the query followed changes; `null` before the watch starts. */
  readonly view: () => WatchView<TRow> | null;
  /** Follows `query`: the watch moves to it, or starts on it when subscribed to. */
  readonly follow: (query: GridQuery) => void;
  readonly refresh: () => void;
}

/** The store over `source`'s watch, to start on `first` unless told to follow another query before. */
function createWatchStore<TRow>(source: GridQueryPort<TRow> | null, first: GridQuery): WatchStore<TRow> {
  let wanted = first;
  /** The watch while subscribed, with the subscriber to tell of a change. */
  let live: { readonly watch: GridQueryWatch<TRow>; readonly notify: () => void } | null = null;
  let key = "";
  let shown: WatchView<TRow> | null = null;
  return {
    subscribe: (notify: () => void): (() => void) => {
      const query = wanted;
      const started = source?.watch?.(query, (): void => notify()) ?? null;
      live = started === null ? null : { watch: started, notify };
      key = JSON.stringify(query);
      return (): void => {
        started?.close();
        live = null;
      };
    },
    view: (): WatchView<TRow> | null => {
      const snapshot = live?.watch.current() ?? null;
      if (snapshot === null) {
        return null;
      }
      if (shown?.snapshot !== snapshot || shown.following !== key) {
        shown = { snapshot, following: key };
      }
      return shown;
    },
    follow: (query: GridQuery): void => {
      wanted = query;
      const next = JSON.stringify(query);
      if (live === null || next === key) {
        return;
      }
      key = next;
      live.watch.update(query);
      // The query followed is part of the view: a watch that sends no snapshot on a move still has the table read it.
      live.notify();
    },
    refresh: (): void => {
      live?.watch.refresh();
    },
  };
}

/** Nothing shown yet: loading, or the first load failed. */
function emptyResult<TRow>(status: GridSourceStatus, error: string | null, retry: () => void): GridSourceResult<TRow> {
  return { rows: [], status, error, total: null, nextCursor: null, stale: false, retry };
}

/** The read side over `watch`: the page follows the port's snapshots; before the first one, what the cache holds. */
function useWatchedSource<TRow>(source: GridQueryPort<TRow>, query: GridQuery, active: boolean): GridSourceResult<TRow> {
  const [first] = React.useState(query);
  const store = React.useMemo((): WatchStore<TRow> => createWatchStore(active ? source : null, first), [active, source, first]);
  // Declared before the subscription, so the watch starts on the query of this render and then follows the next ones.
  React.useEffect((): void => {
    store.follow(query);
  }, [store, query]);
  const view = React.useSyncExternalStore(store.subscribe, store.view);
  const retry = store.refresh;
  if (view === null) {
    const held = active ? peekOf(source, query) : null;
    return held === null ? emptyResult(active ? "loading" : "ready", null, retry) : peekedResult(held, retry);
  }
  const { snapshot, following } = view;
  const { page, error } = snapshot;
  if (page === null) {
    return emptyResult(snapshot.status === "error" ? "error" : "loading", error?.message ?? null, retry);
  }
  // Rows of another query: the watch has not been moved yet, or the new page is on its way.
  const stale = snapshot.stale || following !== JSON.stringify(query);
  const failed = stale ? null : (error?.message ?? null);
  const status: GridSourceStatus = stale || snapshot.refreshing ? "refreshing" : failed === null ? "ready" : "error";
  return { rows: page.rows, status, error: failed, total: page.total, nextCursor: page.nextCursor, stale, retry };
}

/**
 * Loads `query` through `source`, latest query wins. Keep `query` the same object while its content is the same (a
 * memo), so a render does not load again. `accumulate` appends each next cursor page to the rows held (an infinite
 * list); a port that can `watch` is followed otherwise.
 *
 * Use it for a `DataGrid` over a caller's TanStack table: build the query from the table's state, pass `rows` as the
 * table's data and `total` as its `recordCount`, with `manualSorting`, `manualFiltering` and `manualPagination` on.
 */
export function useGridSource<TRow>(
  source: GridQueryPort<TRow>,
  query: GridQuery,
  options: { readonly accumulate?: boolean | undefined } = {},
): GridSourceResult<TRow> {
  const accumulate = options.accumulate ?? false;
  const watched = !accumulate && source.watch !== undefined;
  const loadedResult = useLoadedSource(source, query, accumulate, !watched);
  const watchedResult = useWatchedSource(source, query, watched);
  return watched ? watchedResult : loadedResult;
}
