// The data grid's facet port over the API (#51, FIL-010, FIL-011): `GridFacetPort` on an endpoint such as
// `gridContract.todoGrid.facets`. The endpoint counts the values of some fields among the rows one match matches, each
// field without its own filter (`@repo/grid-engine`'s `facetRows`), so picking "Active" keeps "Paused" countable: one
// request answers every field. It goes through the cache, so a facet whose match did not change is not asked for
// again while fresh.

import type { GridFacetRequest, GridFacets } from "@repo/contracts";
import type { GridCallOptions, GridFacetPort, GridLoadError, GridResult } from "@repo/ui-kit-logic";

import type { Api } from "../api.js";
import type { ApiClient } from "../client-parts.js";
import { DEFAULT_GRID_RETRY, type GridReadOptions, type GridReadQuery, readThroughCache } from "./grid-read.js";

/** The calls of an endpoint whose input is `{ body: GridFacetRequest }` and whose answer is `GridFacets`. */
export interface GridFacetCalls {
  queryOptions(input: { body: GridFacetRequest }, options: GridReadOptions): GridReadQuery<GridFacets>;
}

/** What an app may set on the facet adapter. */
export interface GridFacetAdapterOptions {
  /** How often a read that may pass is tried again. 2 unless given; a 4xx never is. */
  readonly retry?: number;
}

/** A grid's facet port over an endpoint: `createGridFacetAdapter(client, (api) => api.todoGrid.facets)`. */
export function createGridFacetAdapter(
  client: Pick<ApiClient, "api" | "queryClient">,
  select: (api: Api) => GridFacetCalls,
  options: GridFacetAdapterOptions = {},
): GridFacetPort {
  const { api, queryClient } = client;
  const read: GridReadOptions = { retry: options.retry ?? DEFAULT_GRID_RETRY };

  return {
    facets: (request: GridFacetRequest, call: GridCallOptions): Promise<GridResult<GridFacets, GridLoadError>> =>
      readThroughCache(queryClient, select(api).queryOptions({ body: request }, read), call.signal),
  };
}
