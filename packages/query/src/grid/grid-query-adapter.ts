// The data grid's read port over the API (#51, ADR draft "the grid's data-source contract"): `GridQueryPort` and
// `GridLiveQueryPort` from `@repo/ui-kit-logic`, adapted to this package's cache. An app says which endpoint answers a
// grid query and how its answer becomes a page; the adapter brings the rest of what the package does for every read:
// one request for one input however many ask, cancellation, the retry policy, the next page fetched ahead, the last
// page kept on screen while a new query loads, and background refreshes. An endpoint that takes the grid query itself
// and answers with a grid page, as `gridContract.todoGrid.page` and `gridContract.generatedRecords.page` do, needs only
// `gridEndpointSource((api) => api.todoGrid.page)`.
//
// Only types come from `@repo/ui-kit-logic`, so the built package needs nothing of it at run time.

import type { GridPage, GridQuery, GridTreeQuery } from "@repo/contracts";
import type {
  GridCallOptions,
  GridLiveQueryPort,
  GridLoadError,
  GridQueryCapabilities,
  GridQuerySnapshot,
  GridQueryWatch,
  GridResult,
} from "@repo/ui-kit-logic";
import { keepPreviousData, QueryObserver, type QueryObserverResult } from "@tanstack/react-query";

import type { Api } from "../api.js";
import type { ApiClient } from "../client-parts.js";
import type { RequestError } from "../request-error.js";
import { DEFAULT_GRID_RETRY, gridLoadError, type GridReadOptions, type GridReadQuery, readThroughCache } from "./grid-read.js";

export type { GridReadOptions, GridReadQuery } from "./grid-read.js";

/** What an app says about the endpoint that answers its grid. */
export interface GridQuerySource<TOutput, TRow> {
  /**
   * The read of one grid query: `(api, query, options) => api.deals.search.queryOptions(toInput(query), options)`. Pass
   * `options` on, so the adapter's retry policy applies. Over tree rows the query names the level (`parentId`).
   */
  readonly read: (api: Api, query: GridTreeQuery, options: GridReadOptions) => GridReadQuery<TOutput>;
  /** The page in an answer. `total` is `null` when the endpoint does not count, and `nextCursor` `null` on the last page. */
  readonly page: (output: TOutput) => GridPage<TRow>;
  /** What the endpoint does itself; the grid does the rest on the rows it has. */
  readonly capabilities: GridQueryCapabilities;
  /** How often a read that may pass is tried again. 2 unless given; a 4xx never is. */
  readonly retry?: number;
  /** False does not fetch the next page ahead. */
  readonly prefetchNext?: boolean;
  /** While watched, how often to read the page again in the background, in milliseconds. Never unless given. */
  readonly refreshEveryMs?: number;
}

/** The query of the page after the one `page` answers, of the same level, or `null` when there is none. */
function nextQuery<TRow>(query: GridTreeQuery, page: GridPage<TRow>): GridTreeQuery | null {
  const { pagination } = query;
  if (pagination.kind === "cursor") {
    return page.nextCursor === null ? null : { ...query, pagination: { ...pagination, cursor: page.nextCursor } };
  }
  const shown = (pagination.pageIndex + 1) * pagination.pageSize;
  if (page.total === null ? page.rows.length < pagination.pageSize : shown >= page.total) return null;
  return { ...query, pagination: { ...pagination, pageIndex: pagination.pageIndex + 1 } };
}

/**
 * A grid's read port over the API. `load` reads once, through the cache; `peek` gives what the cache holds without
 * loading (a server render, hydration); `preload` starts the read a server render waits for; `watch` follows one query as it changes, with the page of the query before
 * kept on screen, marked stale, until the new one arrives.
 */
export function createGridQueryAdapter<TOutput, TRow>(
  client: Pick<ApiClient, "api" | "queryClient">,
  source: GridQuerySource<TOutput, TRow>,
): GridLiveQueryPort<TRow> & {
  peek(query: GridTreeQuery): GridPage<TRow> | null;
  preload(query: GridQuery): Promise<void> | null;
} {
  const { api, queryClient } = client;
  const read: GridReadOptions = { retry: source.retry ?? DEFAULT_GRID_RETRY };
  const optionsOf = (query: GridTreeQuery): GridReadQuery<TOutput> => source.read(api, query, read);

  /** Fetches the page after this one into the cache, so moving to it shows it at once. */
  const prefetchAfter = (query: GridTreeQuery, page: GridPage<TRow>): void => {
    const next = source.prefetchNext === false ? null : nextQuery(query, page);
    if (next !== null) void queryClient.prefetchQuery(optionsOf(next));
  };

  /** The options of a watched read: the previous page kept while the next loads, and the refresh interval. */
  const observed = (next: GridQuery): GridReadQuery<TOutput> => ({
    ...optionsOf(next),
    placeholderData: keepPreviousData,
    ...(source.refreshEveryMs === undefined ? {} : { refetchInterval: source.refreshEveryMs }),
  });

  const load = async (query: GridTreeQuery, call: GridCallOptions): Promise<GridResult<GridPage<TRow>, GridLoadError>> => {
    const output = await readThroughCache(queryClient, optionsOf(query), call.signal);
    if (!output.ok) return output;
    const page = source.page(output.value);
    prefetchAfter(query, page);
    return { ok: true, value: page };
  };

  const watch = (initial: GridQuery, listener: (snapshot: GridQuerySnapshot<TRow>) => void): GridQueryWatch<TRow> => {
    let query = initial;
    const observer = new QueryObserver<TOutput, RequestError>(queryClient, observed(query));

    /** The snapshot of one result of the observer. */
    const snapshotOf = (result: QueryObserverResult<TOutput, RequestError>): GridQuerySnapshot<TRow> => {
      const page = result.data === undefined ? null : source.page(result.data);
      const error = result.error === null ? null : gridLoadError(result.error, false);
      let status: GridQuerySnapshot<TRow>["status"] = "ready";
      if (page === null) status = error === null ? "loading" : "error";
      return {
        status,
        page,
        stale: result.isPlaceholderData,
        refreshing: page !== null && result.isFetching && !result.isPlaceholderData,
        error,
        updatedAt: result.dataUpdatedAt === 0 ? null : result.dataUpdatedAt,
      };
    };
    let current = snapshotOf(observer.getCurrentResult());

    const unsubscribe = observer.subscribe((result): void => {
      current = snapshotOf(result);
      if (current.page !== null && !current.stale && result.isSuccess) prefetchAfter(query, current.page);
      listener(current);
    });

    return {
      current: (): GridQuerySnapshot<TRow> => current,
      update: (next: GridQuery): void => {
        query = next;
        observer.setOptions(observed(next));
      },
      refresh: (): void => void observer.refetch(),
      close: unsubscribe,
    };
  };

  /** The page the cache holds for `query`, read without loading, so a server render and hydration show rows. */
  const peek = (query: GridTreeQuery): GridPage<TRow> | null => {
    const held = queryClient.getQueryData<TOutput>(optionsOf(query).queryKey);
    return held === undefined ? null : source.page(held);
  };

  /** The reads a server render waits for, by query key, while they are on their way. */
  const preloading = new Map<string, Promise<void>>();
  /** Starts the read of `query` for a server render to wait for: `null` once the cache holds it or the read failed. */
  const preload = (query: GridQuery): Promise<void> | null => {
    const options = optionsOf(query);
    const state = queryClient.getQueryState(options.queryKey);
    if (state?.data !== undefined || state?.status === "error") return null;
    const key = JSON.stringify(options.queryKey);
    const held = preloading.get(key);
    if (held !== undefined) return held;
    const started = queryClient.prefetchQuery(options).finally((): void => void preloading.delete(key));
    preloading.set(key, started);
    return started;
  };

  return { capabilities: source.capabilities, load, peek, preload, watch };
}

/** What a server endpoint that takes a grid query does: everything but grouping, which the engine does on the page. */
export const SERVER_GRID_CAPABILITIES: GridQueryCapabilities = {
  sorting: true,
  filtering: true,
  search: true,
  grouping: false,
  totals: true,
};

/** The calls of an endpoint whose input is `{ body: GridQuery }` and whose answer is a grid page. */
export interface GridPageCalls<TRow> {
  queryOptions(input: { body: GridQuery }, options: GridReadOptions): GridReadQuery<GridPage<TRow>>;
}

/**
 * The source of an endpoint that takes the grid query as it is and answers with a grid page, such as
 * `gridContract.todoGrid.page` or `gridContract.generatedRecords.page`: `gridEndpointSource((api) => api.todoGrid.page)`.
 */
export function gridEndpointSource<TRow>(
  select: (api: Api) => GridPageCalls<TRow>,
  options: Partial<Omit<GridQuerySource<GridPage<TRow>, TRow>, "read" | "page">> = {},
): GridQuerySource<GridPage<TRow>, TRow> {
  return {
    capabilities: SERVER_GRID_CAPABILITIES,
    ...options,
    read: (api: Api, query: GridQuery, read: GridReadOptions): GridReadQuery<GridPage<TRow>> =>
      select(api).queryOptions({ body: query }, read),
    page: (output: GridPage<TRow>): GridPage<TRow> => output,
  };
}
