// More ports of the read side (#51, ADR draft "the grid's data-source contract"), beside `GridQueryPort`: facets from a
// server, a read the grid watches (stale data, background refresh), the analytics a server computes, and the address
// bar. Adapters: the array ports in
// this package, `createGridQueryAdapter` in `@repo/query`, and each app's router adapter. Nothing here knows React,
// the DOM, a router or TanStack Query.

import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridFacetRequest,
  GridFacets,
  GridPage,
  GridQuery,
} from "@repo/contracts";

import type { GridResult } from "../types/grid-result";
import type { GridCallOptions, GridLoadError, GridQueryPort } from "./grid-ports";

/**
 * Facets (FIL-010, FIL-011), in the wire's shape: the values of some fields among the rows `request.match` matches, with
 * their counts. Each field's facet leaves out that field's own conditions, so picking one option keeps the others
 * countable; an adapter over a server that counts one match as given asks once per field that has conditions of its own.
 */
export interface GridFacetPort {
  facets(request: GridFacetRequest, options: GridCallOptions): Promise<GridResult<GridFacets, GridLoadError>>;
}

/**
 * The analytics of a grid, computed where the rows are (#51, round 2): a grouped view (its groups with their counts and
 * aggregates, and a page of the children of each open group) or a pivot, in the wire's shape. The server sorts,
 * filters, searches, groups and aggregates; the grid draws the answer. `peek` is as `GridQueryPort.peek`: the answer
 * of `request` when the port already holds it (a cache the server render filled), read while rendering, so it must
 * answer at once, fetch nothing and never throw. `subscribe` calls `notify` when an answer the port gave went out of date
 * (a write changed the rows), so the grid asks again; it returns the unsubscribe.
 */
export interface GridAnalyticsPort<TRow> {
  analyse(request: GridAnalyticsRequest, options: GridCallOptions): Promise<GridResult<GridAnalyticsResult<TRow>, GridLoadError>>;
  peek?(request: GridAnalyticsRequest): GridAnalyticsResult<TRow> | null;
  /** Starts the read of `request` for a server render to wait for; `null` once it is held, or when it failed. */
  preload?(request: GridAnalyticsRequest): PromiseLike<void> | null;
  subscribe?(notify: () => void): () => void;
}

/**
 * What a watched read shows at a moment. While a new query loads, the page of the one before stays, marked `stale`
 * (keep previous data), so the grid shows rows and a stale indicator instead of an empty table. `refreshing` is a
 * fetch of the same query in the background, with the page still current.
 */
export interface GridQuerySnapshot<TRow> {
  readonly status: "loading" | "ready" | "error";
  /** The latest page, or `null` before the first one. With `stale`, it is the page of an earlier query. */
  readonly page: GridPage<TRow> | null;
  readonly stale: boolean;
  readonly refreshing: boolean;
  /** Why the latest load failed; the page before it, if any, stays. */
  readonly error: GridLoadError | null;
  /** When the page was read, in epoch milliseconds. */
  readonly updatedAt: number | null;
}

/** One watched read. A newer query never shows an older answer: only the latest query's page is ever current. */
export interface GridQueryWatch<TRow> {
  /** What it shows now. */
  current(): GridQuerySnapshot<TRow>;
  /** Moves to another query; the page of the one before stays, stale, until the new one arrives. */
  update(query: GridQuery): void;
  /** Reads the current query again, in the background. */
  refresh(): void;
  /** Stops listening. A load that nobody else waits for is cancelled. */
  close(): void;
}

/** A read port the grid can also watch: the source pushes a new snapshot whenever what it shows changes. */
export interface GridLiveQueryPort<TRow> extends GridQueryPort<TRow> {
  watch(query: GridQuery, listener: (snapshot: GridQuerySnapshot<TRow>) => void): GridQueryWatch<TRow>;
}

/** The search parameters of a grid in the address bar, by name. A `Map`, so a name never reaches a prototype. */
export type GridUrlParams = ReadonlyMap<string, string>;

/**
 * The address bar, as the grid sees it (FIL-017, answer 14). An app fills it with its router; `@repo/ui` never imports
 * a router. `read` gives the grid's own parameters as they are now. `write` sets them: a name the grid owns that is
 * not in `params` is removed, and every other parameter of the address is kept. `replace` changes the current history
 * entry instead of adding one, for changes that should not each become a step of the Back button, such as typing.
 * `subscribe` tells of every change of the address, the grid's own writes and Back and Forward alike.
 */
export interface GridUrlState {
  read(): GridUrlParams;
  write(params: GridUrlParams, options: { readonly replace: boolean }): void;
  subscribe(listener: (params: GridUrlParams) => void): () => void;
}
