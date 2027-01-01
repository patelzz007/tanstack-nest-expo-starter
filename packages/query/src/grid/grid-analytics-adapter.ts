// The data grid's analytics port over the API (#51, round 2): `GridAnalyticsPort` on an endpoint such as
// `gridContract.todoGrid.analytics`. The server groups, counts, aggregates and pivots; the grid sends the request its
// state makes and draws the answer. Each request goes through the cache, so a grouping, an order or an expansion
// asked for again while fresh is answered at once, and `peek` gives what the cache holds, so a server render shows the
// groups and a hydrated page does not ask again.

import type { GridAnalyticsRequest, GridAnalyticsResult } from "@repo/contracts";
import type { GridAnalyticsPort, GridCallOptions, GridLoadError, GridResult } from "@repo/ui-kit-logic";

import type { Api } from "../api.js";
import type { ApiClient } from "../client-parts.js";
import { DEFAULT_GRID_RETRY, type GridReadOptions, type GridReadQuery, readThroughCache } from "./grid-read.js";

/** The calls of an endpoint whose input is `{ body: GridAnalyticsRequest }` and whose answer is the analytics. */
export interface GridAnalyticsCalls<TRow> {
  queryOptions(input: { body: GridAnalyticsRequest }, options: GridReadOptions): GridReadQuery<GridAnalyticsResult<TRow>>;
}

/** What an app may set on the analytics adapter. */
export interface GridAnalyticsAdapterOptions {
  /** How often a read that may pass is tried again. 2 unless given; a 4xx never is. */
  readonly retry?: number;
}

/** A grid's analytics port over an endpoint: `createGridAnalyticsAdapter(client, (api) => api.todoGrid.analytics)`. */
export function createGridAnalyticsAdapter<TRow>(
  client: Pick<ApiClient, "api" | "queryClient">,
  select: (api: Api) => GridAnalyticsCalls<TRow>,
  options: GridAnalyticsAdapterOptions = {},
): GridAnalyticsPort<TRow> & { peek(request: GridAnalyticsRequest): GridAnalyticsResult<TRow> | null } {
  const { api, queryClient } = client;
  const read: GridReadOptions = { retry: options.retry ?? DEFAULT_GRID_RETRY };
  const optionsOf = (request: GridAnalyticsRequest): GridReadQuery<GridAnalyticsResult<TRow>> =>
    select(api).queryOptions({ body: request }, read);

  return {
    analyse: async (
      request: GridAnalyticsRequest,
      call: GridCallOptions,
    ): Promise<GridResult<GridAnalyticsResult<TRow>, GridLoadError>> =>
      readThroughCache(queryClient, optionsOf(request), call.signal),
    peek: (request: GridAnalyticsRequest): GridAnalyticsResult<TRow> | null =>
      queryClient.getQueryData<GridAnalyticsResult<TRow>>(optionsOf(request).queryKey) ?? null,
  };
}
