// The data grid's read port over the API (#51, ADR draft "the grid's data-source contract"): `GridQueryPort` and
// `GridLiveQueryPort` from `@repo/ui-kit-logic`, adapted to this package's cache. An app says which endpoint answers a
// grid query and how its answer becomes a page; the adapter brings the rest of what the package does for every read:
// one request for one input however many ask, cancellation, the retry policy, the next page fetched ahead, the last
// page kept on screen while a new query loads, and background refreshes.
//
// Only types come from `@repo/ui-kit-logic`, so the built package needs nothing of it at run time.

import type { GridPage, GridQuery } from "@repo/contracts";
import type {
  GridCallOptions,
  GridLiveQueryPort,
  GridLoadError,
  GridQueryCapabilities,
  GridQuerySnapshot,
  GridQueryWatch,
  GridResult,
} from "@repo/ui-kit-logic";
import { keepPreviousData, QueryObserver, type QueryObserverResult, type UnusedSkipTokenOptions } from "@tanstack/react-query";

import type { Api } from "../api.js";
import type { ApiClient } from "../client-parts.js";
import { type RequestError, toRequestError } from "../request-error.js";

/** The options this package adds to a read, as the adapter passes them to `queryOptions`. */
export interface GridReadOptions {
  readonly retry: number;
}

/** The query options of one read, as `api.<resource>.<endpoint>.queryOptions(input, options)` returns them. */
export type GridReadQuery<TOutput> = UnusedSkipTokenOptions<TOutput, RequestError, TOutput>;

/** What an app says about the endpoint that answers its grid. */
export interface GridQuerySource<TOutput, TRow> {
  /**
   * The read of one grid query: `(api, query, options) => api.deals.search.queryOptions(toInput(query), options)`. Pass
   * `options` on, so the adapter's retry policy applies.
   */
  readonly read: (api: Api, query: GridQuery, options: GridReadOptions) => GridReadQuery<TOutput>;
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

const DEFAULT_RETRY = 2;
const FORBIDDEN = new Set(["UNAUTHENTICATED", "FORBIDDEN"]);
const INVALID = new Set(["VALIDATION_FAILED", "NOT_FOUND"]);

/** A failed read, as the grid's ports say it. */
function loadError(error: RequestError, aborted: boolean): GridLoadError {
  if (aborted || error.reason === "cancelled") return { code: "aborted", message: "The load was cancelled" };
  if (FORBIDDEN.has(error.code)) return { code: "forbidden", message: error.message };
  if (error.reason === "invalid" || INVALID.has(error.code)) return { code: "invalid-query", message: error.message };
  return { code: "unavailable", message: error.message };
}

/** The query of the page after the one `page` answers, or `null` when there is none. */
function nextQuery<TRow>(query: GridQuery, page: GridPage<TRow>): GridQuery | null {
  const { pagination } = query;
  if (pagination.kind === "cursor") {
    return page.nextCursor === null ? null : { ...query, pagination: { ...pagination, cursor: page.nextCursor } };
  }
  const shown = (pagination.pageIndex + 1) * pagination.pageSize;
  if (page.total === null ? page.rows.length < pagination.pageSize : shown >= page.total) return null;
  return { ...query, pagination: { ...pagination, pageIndex: pagination.pageIndex + 1 } };
}

/**
 * A grid's read port over the API. `load` reads once, through the cache; `watch` follows one query as it changes, with
 * the page of the query before kept on screen, marked stale, until the new one arrives.
 */
export function createGridQueryAdapter<TOutput, TRow>(
  client: Pick<ApiClient, "api" | "queryClient">,
  source: GridQuerySource<TOutput, TRow>,
): GridLiveQueryPort<TRow> {
  const { api, queryClient } = client;
  const read: GridReadOptions = { retry: source.retry ?? DEFAULT_RETRY };
  const optionsOf = (query: GridQuery): GridReadQuery<TOutput> => source.read(api, query, read);

  /** Fetches the page after this one into the cache, so moving to it shows it at once. */
  const prefetchAfter = (query: GridQuery, page: GridPage<TRow>): void => {
    const next = source.prefetchNext === false ? null : nextQuery(query, page);
    if (next !== null) void queryClient.prefetchQuery(optionsOf(next));
  };

  /** The options of a watched read: the previous page kept while the next loads, and the refresh interval. */
  const observed = (next: GridQuery): GridReadQuery<TOutput> => ({
    ...optionsOf(next),
    placeholderData: keepPreviousData,
    ...(source.refreshEveryMs === undefined ? {} : { refetchInterval: source.refreshEveryMs }),
  });

  const load = async (query: GridQuery, call: GridCallOptions): Promise<GridResult<GridPage<TRow>, GridLoadError>> => {
    const { signal } = call;
    /** Whether the caller has stopped waiting; read anew each time, since it changes while the read runs. */
    const aborted = (): boolean => signal?.aborted === true;
    if (aborted()) return { ok: false, error: { code: "aborted", message: "The load was cancelled" } };
    const options = optionsOf(query);
    const cancel = (): void => void queryClient.cancelQueries({ queryKey: options.queryKey, exact: true });
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      const page = source.page(await queryClient.fetchQuery(options));
      prefetchAfter(query, page);
      return { ok: true, value: page };
    } catch (error) {
      return { ok: false, error: loadError(toRequestError(error), aborted()) };
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
  };

  const watch = (initial: GridQuery, listener: (snapshot: GridQuerySnapshot<TRow>) => void): GridQueryWatch<TRow> => {
    let query = initial;
    const observer = new QueryObserver<TOutput, RequestError>(queryClient, observed(query));

    /** The snapshot of one result of the observer. */
    const snapshotOf = (result: QueryObserverResult<TOutput, RequestError>): GridQuerySnapshot<TRow> => {
      const page = result.data === undefined ? null : source.page(result.data);
      const error = result.error === null ? null : loadError(result.error, false);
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

  return { capabilities: source.capabilities, load, watch };
}
