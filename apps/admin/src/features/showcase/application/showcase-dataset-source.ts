// The showcase's tables read their rows from the API (#51, the owner's decision: sorting, filtering and search always
// run on the server). Each example names its dataset (`team-members-487`) and the row schema from
// `@repo/contracts/showcase`; the API sorts, filters, searches, pages, counts and changes rows, and the table shows
// the page.
//
// This is the showcase's application layer: the examples call it, and only it knows `@repo/query`.

import type { ShowcaseDatasetMeta } from "@repo/contracts";
import {
  type Api,
  createGridCommandAdapter,
  createGridFacetAdapter,
  createGridQueryAdapter,
  type GridCommandPort,
  type GridFacetPort,
  type GridChange,
  type GridQueryPort,
  type ShowcaseRowAddInput,
  type ShowcaseRowChangeInput,
  type ShowcaseRowParser,
  type ShowcaseRowRemoveInput,
  type ShowcaseRowsChangeMatchingInput,
  showcaseDatasetFacets,
  showcaseDatasetSource,
  showcaseRowAdd,
  showcaseRowChange,
  showcaseRowRemove,
  showcaseRowsChangeMatching,
  useApiClient,
  type GridCommandBase,
  useApiSuspenseQuery,
} from "@repo/query";
/** One row's change, a row to add or remove, and a change of all matching rows, as a command route gives them. */
export type {
  ShowcaseRowAddInput,
  ShowcaseRowChangeInput,
  ShowcaseRowRemoveInput,
  ShowcaseRowsChangeMatchingInput,
} from "@repo/query";

import * as React from "react";

/**
 * The read port of one showcase dataset, made once per API client (a server render has its own). Its `peek` shows the
 * page the cache holds and its `preload` lets a server render wait for the first page, so the HTML carries the rows.
 * `rowSchema` must be the same object on every render, as a module's schema is.
 */
export function useShowcaseDatasetSource<TRow>(datasetId: string, rowSchema: ShowcaseRowParser<TRow>): GridQueryPort<TRow> {
  const client = useApiClient();
  return React.useMemo(
    (): GridQueryPort<TRow> => createGridQueryAdapter(client, showcaseDatasetSource(datasetId, rowSchema)),
    [client, datasetId, rowSchema],
  );
}

/** The facet port of one showcase dataset: the API counts the values of its facetable fields among the matches. */
export function useShowcaseDatasetFacets(datasetId: string): GridFacetPort {
  const client = useApiClient();
  return React.useMemo(
    (): GridFacetPort => createGridFacetAdapter(client, showcaseDatasetFacets(datasetId)),
    [client, datasetId],
  );
}

/**
 * One write a command route gives: a change of one row's fields (a `ShowcaseRowChangeInput`, with no `kind` or
 * `kind: "change"`), a row to add (`"add"`), a row to remove (`"remove"`), or the same change of every row a filter and
 * search match (`"changeMatching"`, the "all matching" of a bulk action).
 */
export type ShowcaseRowWrite =
  | (ShowcaseRowChangeInput & { readonly kind?: "change" })
  | (ShowcaseRowAddInput & { readonly kind: "add" })
  | (ShowcaseRowRemoveInput & { readonly kind: "remove" })
  | (ShowcaseRowsChangeMatchingInput & { readonly kind: "changeMatching" });

/** The call of one write. */
function writeOf(api: Api, write: ShowcaseRowWrite): GridChange {
  switch (write.kind) {
    case undefined:
    case "change":
      return showcaseRowChange(api, write);
    case "add":
      return showcaseRowAdd(api, write);
    case "remove":
      return showcaseRowRemove(api, write);
    case "changeMatching":
      return showcaseRowsChangeMatching(api, write);
  }
}

/**
 * The command port of one showcase dataset: `route` turns a grid command into the writes it makes (or `null` when the
 * example cannot carry it out). A change is sent as `PATCH /showcase-datasets/:id/rows/:rowId`, an added row as
 * `POST /showcase-datasets/:id/rows`, a removal as `DELETE /showcase-datasets/:id/rows/:rowId` and a change of all
 * matching rows as `PATCH /showcase-datasets/:id/rows`. The API keeps them until it restarts; a stale version is a
 * conflict. `route` must be the same function on every render.
 */
export function useShowcaseRowCommands<TCommand extends GridCommandBase<string>>(
  route: (command: TCommand) => readonly ShowcaseRowWrite[] | null,
): GridCommandPort<TCommand> {
  const client = useApiClient();
  return React.useMemo(
    (): GridCommandPort<TCommand> =>
      createGridCommandAdapter<TCommand>(client, (api, command) => {
        const writes = route(command);
        return writes === null ? null : writes.map((write: ShowcaseRowWrite): GridChange => writeOf(api, write));
      }),
    [client, route],
  );
}

/**
 * A dataset's description: its allow-list, its row count, and what its demo shows beside the rows (key figures,
 * column hints, a workbook). The render waits for it, on the server too, so the HTML carries the key figures.
 */
export function useShowcaseDatasetMeta(datasetId: string): ShowcaseDatasetMeta {
  return useApiSuspenseQuery((api) => api.showcaseDatasets.meta.queryOptions({ params: { id: datasetId } }));
}

/** The most rows one read of the temporary analytics shim takes: the grid protocol's largest page. */
const ANALYTICS_SHIM_PAGE_SIZE = 1000;

/**
 * TEMPORARY (analytics: wired by the analytics track). The first 1,000 rows of a dataset, in the API's order, for the
 * few grouped and pivot examples whose grouping, totals and pivot still run in the browser until the analytics track
 * gives them `GridAnalyticsPort` over `QUERY /showcase-datasets/:id/analytics`. Nothing else may use it: every other
 * table reads its page through `useShowcaseDatasetSource`. The render waits for the rows, on the server too.
 */
export function useShowcaseDatasetRowsForAnalytics<TRow>(datasetId: string, rowSchema: ShowcaseRowParser<TRow>): readonly TRow[] {
  const page = useApiSuspenseQuery((api) =>
    api.showcaseDatasets.page.queryOptions({
      params: { id: datasetId },
      body: {
        sorting: [],
        filter: null,
        search: "",
        pagination: { kind: "offset", pageIndex: 0, pageSize: ANALYTICS_SHIM_PAGE_SIZE },
        grouping: [],
      },
    }),
  );
  return React.useMemo((): readonly TRow[] => page.rows.map((row) => rowSchema.parse(row)), [page, rowSchema]);
}
