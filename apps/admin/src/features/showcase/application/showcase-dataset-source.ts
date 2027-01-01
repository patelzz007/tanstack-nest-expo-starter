// The showcase's tables read their rows from the API (#51, the owner's decision: sorting, filtering and search always
// run on the server). Each example names its dataset (`team-members-487`) and the row schema from
// `@repo/contracts/showcase`; the API sorts, filters, searches, pages and counts, and the table shows the page.
//
// This is the showcase's application layer: the examples call it, and only it knows `@repo/query`.

import {
  createGridQueryAdapter,
  type GridQueryPort,
  type ShowcaseRowParser,
  showcaseDatasetSource,
  useApiClient,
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
