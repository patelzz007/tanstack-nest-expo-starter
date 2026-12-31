// The data grid's facet port over the API (#51, FIL-010, FIL-011): `GridFacetPort` on an endpoint such as
// `gridContract.todoGrid.facets`. The endpoint counts the values of some fields among the rows one match matches; the
// grid wants each field's facet without that field's own conditions, so picking "Active" keeps "Paused" countable. The
// adapter asks once for every field the filter does not constrain, and once more for each field it does, with that
// field's conditions taken out (`withoutGridField`), then puts the facets back in the order asked for. Each request
// goes through the cache, so a facet whose match did not change is not asked for again while fresh.

import type { GridFacet, GridFacetRequest, GridFacets } from "@repo/contracts";
import {
  type GridCallOptions,
  type GridFacetPort,
  type GridLoadError,
  type GridResult,
  withoutGridField,
} from "@repo/ui-kit-logic";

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

/** The requests that give each field its facet without its own conditions: one for the unconstrained, one per other. */
function splitRequest(request: GridFacetRequest): GridFacetRequest[] {
  const { match, fields } = request;
  const own = JSON.stringify(match.filter);
  const free = fields.filter((field: string): boolean => JSON.stringify(withoutGridField(match.filter, field)) === own);
  const constrained = fields.filter((field: string): boolean => !free.includes(field));
  return [
    ...(free.length === 0 ? [] : [{ match, fields: free }]),
    ...constrained.map((field: string): GridFacetRequest => ({
      match: { ...match, filter: withoutGridField(match.filter, field) },
      fields: [field],
    })),
  ];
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
    facets: async (request: GridFacetRequest, call: GridCallOptions): Promise<GridResult<GridFacets, GridLoadError>> => {
      const answers = await Promise.all(
        splitRequest(request).map(async (part) =>
          readThroughCache(queryClient, select(api).queryOptions({ body: part }, read), call.signal),
        ),
      );
      const byField = new Map<string, GridFacet>();
      for (const answer of answers) {
        if (!answer.ok) return answer;
        for (const facet of answer.value.facets) byField.set(facet.field, facet);
      }
      const facets = request.fields.flatMap((field: string): GridFacet[] => {
        const facet = byField.get(field);
        return facet === undefined ? [] : [facet];
      });
      return { ok: true, value: { facets } };
    },
  };
}
