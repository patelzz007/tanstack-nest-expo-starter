"use client";

// The read side of a server table (CQRS, ADR-0034): a grid query goes out through `GridQueryPort`, a page comes back.
// Each new query cancels the one before it, and an answer to an older query is never shown over a newer one. With
// `accumulate` (infinite loading), the page after the last one loaded is appended instead of replacing it, as long as
// the rest of the query is the same. Whether a load is in flight is derived from what was asked and what came back,
// so nothing is set while a load starts. A page the port already holds (`peek`) is shown during render without a load,
// so a server render carries it, and kept as the last answer, so a newer query shows it as stale while it loads.

import type { GridPage, GridQuery, GridTreeNode } from "@repo/contracts";
import type { GridQueryPort, GridQuerySnapshot, GridQueryWatch } from "@repo/ui-kit-logic";
import * as React from "react";

/** How far a server table's rows are. */
export type GridSourceStatus = "idle" | "loading" | "refreshing" | "ready" | "error";

/** What the read side holds: the rows to show and how they came. */
export interface GridSourceResult<TRow> {
  readonly rows: readonly TRow[];
  readonly status: GridSourceStatus;
  readonly error: string | null;
  readonly total: number | null;
  readonly nextCursor: string | null;
  /** Of tree rows, each row's node, in the rows' order; `null` for rows that form no tree. */
  readonly tree: readonly GridTreeNode[] | null;
  /** Whether the rows shown belong to a query other than the one asked for, beyond its next page. */
  readonly stale: boolean;
  /** Loads the same query again. */
  retry(): void;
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
  readonly tree: readonly GridTreeNode[] | null;
  readonly error: string | null;
}

/** The query without its cursor: two queries with the same base are pages of one result. */
function baseOf(query: GridQuery): string {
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
  return { request: null, base: null, rows: [], total: null, nextCursor: null, tree: null, error: null };
}

/** The key of one request: the attempt and the query. */
function requestOf(attempt: number, query: GridQuery): string {
  return `${String(attempt)}:${JSON.stringify(query)}`;
}

/**
 * Loads `query` through `source`, latest query wins. With no source it holds nothing and does nothing. The caller keeps
 * `query` the same object while its content is the same, so a render does not reload.
 *
 * A port that can `watch` is followed instead of loaded (unless accumulating): it tells of every change of the page,
 * so a background refresh or an invalidation after a command shows without the grid asking. A port that can `peek`
 * shows the page its cache holds for the query at once, on the server and in the first client render too, and is not
 * asked to load it again. A port that can `preload` is waited for on the server (and while hydrating) when it does
 * not hold the page yet: the render suspends until the page is in its cache, so the server's HTML carries the rows
 * and the browser starts from them. A read that failed is not waited for again; the browser loads it.
 * `settled: false` says the query is a stand-in the caller replaces during this render, so it is not waited for.
 */
export function useGridSource<TRow>(
  source: GridQueryPort<TRow> | undefined,
  query: GridQuery,
  options: { readonly accumulate: boolean; readonly settled?: boolean },
): GridSourceResult<TRow> {
  const { accumulate, settled = true } = options;
  const pending = useServerPreload(accumulate || !settled ? undefined : source, query);
  if (pending !== null) React.use(pending);
  const watched = !accumulate && source?.watch !== undefined;
  const loadedResult = useLoadedSource(watched ? undefined : source, query, accumulate);
  const watchedResult = useWatchedSource(watched ? source : undefined, query);
  return watched ? watchedResult : loadedResult;
}

/** Nothing to follow: whether the render is on the server never changes while it runs. */
function subscribeToNothing(): () => void {
  return (): void => undefined;
}

/** In the browser, after hydration. */
function renderedInBrowser(): boolean {
  return false;
}

/** On the server, and while the browser hydrates what it rendered. */
function renderedOnServer(): boolean {
  return true;
}

/**
 * Whether this render is on the server or hydrates what the server rendered: then a read the page needs is waited for
 * (a port's `preload`), so the HTML carries its answer and the browser starts from it.
 */
export function useRenderedOnServer(): boolean {
  return React.useSyncExternalStore(subscribeToNothing, renderedInBrowser, renderedOnServer);
}

/**
 * The read to wait for before this render can show the page: on the server or while hydrating, the port's `preload` of
 * `query` when it does not hold it yet; otherwise `null`. After hydration a table shows its loading state instead.
 */
function useServerPreload<TRow>(source: GridQueryPort<TRow> | undefined, query: GridQuery): PromiseLike<void> | null {
  return useRenderedOnServer() ? (source?.preload?.(query) ?? null) : null;
}

/** The page a port's cache holds for `query`, or `null`. */
function peekOf<TRow>(source: GridQueryPort<TRow> | undefined, query: GridQuery): GridPage<TRow> | null {
  return source?.peek?.(query) ?? null;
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

/** A page's tree nodes, or `null` for rows that form no tree. */
function treeOf<TRow>(page: GridPage<TRow>): readonly GridTreeNode[] | null {
  return page.tree ?? null;
}

/** The nodes of two pages one after the other, or `null` unless both are of tree rows. */
function appendedTree(
  previous: readonly GridTreeNode[] | null,
  next: readonly GridTreeNode[] | null,
): readonly GridTreeNode[] | null {
  return previous === null || next === null ? null : [...previous, ...next];
}

/** A held page as the read side's result: ready and current. */
function peekedResult<TRow>(page: GridPage<TRow>, retry: () => void): GridSourceResult<TRow> {
  const { rows, total, nextCursor } = page;
  return { rows, status: "ready", error: null, total, nextCursor, tree: treeOf(page), stale: false, retry };
}

/** The read side over `load`: one load per query (and per retry), the one before cancelled. */
function useLoadedSource<TRow>(
  source: GridQueryPort<TRow> | undefined,
  query: GridQuery,
  accumulate: boolean,
): GridSourceResult<TRow> {
  const [loaded, setLoaded] = React.useState<Loaded<TRow>>(nothingLoaded);
  const [attempt, setAttempt] = React.useState(0);
  // A page the cache holds is shown as it is, unless accumulating (the pages after it append to what was loaded).
  const held = accumulate || attempt > 0 ? null : peekOf(source, query);
  // It is also kept as the last answer (adjusted during render, as React does for state derived from props), so a
  // newer query the port does not hold shows these rows, stale, while it loads. Rows are compared one by one, so a port
  // that builds a new array for the same rows settles after one adjustment instead of rendering again and again.
  const heldRequest = requestOf(attempt, query);
  if (held !== null && !sameAnswer(loaded, heldRequest, held)) {
    const { rows, total, nextCursor } = held;
    setLoaded({ request: heldRequest, base: baseOf(query), rows, total, nextCursor, tree: treeOf(held), error: null });
  }

  React.useEffect((): (() => void) | undefined => {
    if (source === undefined) return undefined;
    if (attempt === 0 && !accumulate && peekOf(source, query) !== null) return undefined;
    const controller = new AbortController();
    const asked = requestOf(attempt, query);
    const askedBase = baseOf(query);
    void source.load(query, { signal: controller.signal }).then(
      (result): void => {
        if (controller.signal.aborted) return;
        setLoaded((previous: Loaded<TRow>): Loaded<TRow> => {
          if (!result.ok) return { ...previous, request: asked, error: result.error.message };
          const append = accumulate && continues(previous, query, askedBase);
          return {
            request: asked,
            base: askedBase,
            rows: append ? [...previous.rows, ...result.value.rows] : result.value.rows,
            total: result.value.total,
            nextCursor: result.value.nextCursor,
            tree: append ? appendedTree(previous.tree, treeOf(result.value)) : treeOf(result.value),
            error: null,
          };
        });
      },
      (): void => {
        // A port should return a failure as a result; one that throws (or rejects) still ends the load, as an error
        // with the grid's own words, so the table never stays "loading".
        if (controller.signal.aborted) return;
        setLoaded((previous: Loaded<TRow>): Loaded<TRow> => ({ ...previous, request: asked, error: "" }));
      },
    );
    return (): void => controller.abort();
  }, [source, query, accumulate, attempt]);

  const retry = (): void => setAttempt((count: number): number => count + 1);
  if (held !== null) return peekedResult(held, retry);
  const answered = loaded.request === requestOf(attempt, query);
  const pending = loaded.request === null ? "loading" : "refreshing";
  const settled = loaded.error === null ? "ready" : "error";
  return {
    rows: loaded.rows,
    status: source === undefined ? "idle" : answered ? settled : pending,
    error: answered ? loaded.error : null,
    total: loaded.total,
    nextCursor: loaded.nextCursor,
    tree: loaded.tree,
    stale: loaded.base !== null && loaded.base !== baseOf(query),
    retry,
  };
}

/** A port's watch as an external store: subscribing starts it on the query it was last told to follow. */
interface WatchStore<TRow> {
  subscribe(notify: () => void): () => void;
  snapshot(): GridQuerySnapshot<TRow> | null;
  /** The query the watch follows now, as a key; `null` before it starts. */
  following(): string | null;
  /** Follows `query`: the watch moves to it, or starts on it when subscribed to. */
  follow(query: GridQuery): void;
  refresh(): void;
}

/** The store over `source`'s watch, to start on `first` unless told to follow another query before. */
function createWatchStore<TRow>(source: GridQueryPort<TRow> | undefined, first: GridQuery): WatchStore<TRow> {
  let wanted = first;
  let watch: GridQueryWatch<TRow> | null = null;
  let key: string | null = null;
  return {
    subscribe: (notify: () => void): (() => void) => {
      const query = wanted;
      const started = source?.watch?.(query, (): void => notify()) ?? null;
      watch = started;
      key = started === null ? null : JSON.stringify(query);
      return (): void => {
        started?.close();
        watch = null;
        key = null;
      };
    },
    snapshot: (): GridQuerySnapshot<TRow> | null => watch?.current() ?? null,
    following: (): string | null => key,
    follow: (query: GridQuery): void => {
      wanted = query;
      const next = JSON.stringify(query);
      if (watch === null || next === key) return;
      key = next;
      watch.update(query);
    },
    refresh: (): void => watch?.refresh(),
  };
}

/** Nothing shown yet: loading, or idle without a source. */
function emptyResult<TRow>(status: GridSourceStatus, error: string | null, retry: () => void): GridSourceResult<TRow> {
  return { rows: [], status, error, total: null, nextCursor: null, tree: null, stale: false, retry };
}

/** The read side over `watch`: the page follows the port's snapshots; before the first one, what the cache holds. */
function useWatchedSource<TRow>(source: GridQueryPort<TRow> | undefined, query: GridQuery): GridSourceResult<TRow> {
  const [first] = React.useState(query);
  const store = React.useMemo((): WatchStore<TRow> => createWatchStore(source, first), [source, first]);
  // Declared before the subscription, so the watch starts on the query of this render and then follows the next ones.
  React.useEffect((): void => store.follow(query), [store, query]);
  const snapshot = React.useSyncExternalStore(store.subscribe, store.snapshot, (): null => null);

  const retry = (): void => store.refresh();
  if (snapshot === null) {
    const held = peekOf(source, query);
    if (held !== null) return peekedResult(held, retry);
    return emptyResult(source === undefined ? "idle" : "loading", null, retry);
  }
  const { page, error } = snapshot;
  if (page === null) return emptyResult(snapshot.status === "error" ? "error" : "loading", error?.message ?? null, retry);
  // Rows of another query: the watch has not been moved yet, or the new page is on its way.
  const stale = snapshot.stale || store.following() !== JSON.stringify(query);
  const failed = stale ? null : (error?.message ?? null);
  const status: GridSourceStatus = stale || snapshot.refreshing ? "refreshing" : failed === null ? "ready" : "error";
  const { rows, total, nextCursor } = page;
  return { rows, status, error: failed, total, nextCursor, tree: treeOf(page), stale, retry };
}
