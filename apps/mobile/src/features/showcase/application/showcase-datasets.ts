// The phone's showcase reads its tables from the API (#51, the owner's decision: sorting, filtering, search and paging
// always run on the server, on every platform). Each example names its dataset (`mobile-sections`) and its own row
// schema; the API sorts, filters, searches, pages, counts, changes and exports rows, and the native table shows the
// page. This is the showcase's application layer, as the admin's is: the examples call it, and only it knows
// `@repo/query` (which alone knows TanStack Query). It imports nothing of a UI kit: the examples turn a table's
// requests into these calls.

import {
  GRID_MAX_PAGE_SIZE,
  GRID_MAX_SET_VALUES,
  type GridExportColumn,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridQuery,
} from "@repo/contracts";
import {
  createGridCommandAdapter,
  createGridFacetAdapter,
  createGridQueryAdapter,
  type DownloadedFile,
  type GridCommandPort,
  type GridFacetPort,
  type GridQueryPort,
  showcaseDatasetFacets,
  showcaseDatasetSource,
  type ShowcaseRowChangeInput,
  showcaseRowChange,
  type ShowcaseRowParser,
  useApiClient,
} from "@repo/query";
import * as React from "react";

export type { DownloadedFile, ShowcaseRowChangeInput, ShowcaseRowParser } from "@repo/query";

/**
 * The read port of one dataset, made once per API client and dataset. `rowSchema` must be the same object on every
 * render, as a module's schema is. The adapter keeps the page before on screen while the next loads, reads the next
 * page ahead, and reads again after a change.
 */
export function useShowcaseDatasetSource<TRow>(datasetId: string, rowSchema: ShowcaseRowParser<TRow>): GridQueryPort<TRow> {
  const client = useApiClient();
  return React.useMemo(
    (): GridQueryPort<TRow> => createGridQueryAdapter(client, showcaseDatasetSource(datasetId, rowSchema)),
    [client, datasetId, rowSchema],
  );
}

/** The facet port of one dataset: the API counts its facetable fields' values among the matching rows. */
export function useShowcaseDatasetFacets(datasetId: string): GridFacetPort {
  const client = useApiClient();
  return React.useMemo(
    (): GridFacetPort => createGridFacetAdapter(client, showcaseDatasetFacets(datasetId)),
    [client, datasetId],
  );
}

/** What every grid command carries (the kit's `GridCommandBase`, spelled here: this layer knows only @repo/query). */
export interface ShowcaseGridCommand {
  readonly type: string;
  readonly commandId: string;
}

/**
 * The command port of the showcase's datasets: `route` turns a grid command into the row changes it makes (or `null`
 * when the example cannot carry it out), and each is sent as `PATCH /showcase-datasets/:id/rows/:rowId`. The API keeps
 * a change until it restarts. `route` must be the same function on every render.
 */
export function useShowcaseRowCommands<TCommand extends ShowcaseGridCommand>(
  route: (command: TCommand) => readonly ShowcaseRowChangeInput[] | null,
): GridCommandPort<TCommand> {
  const client = useApiClient();
  return React.useMemo(
    (): GridCommandPort<TCommand> =>
      createGridCommandAdapter<TCommand>(client, (api, command) => {
        const changes = route(command);
        return changes === null ? null : changes.map((input: ShowcaseRowChangeInput) => showcaseRowChange(api, input));
      }),
    [client, route],
  );
}

/** The rows an export reaches: a query's match, less the rows taken out of "every matching row", by their id field. */
export function withoutExcluded(
  filter: GridFilterGroup | null,
  rowIdField: string,
  excludedIds: readonly string[],
): GridFilterGroup | null {
  if (excludedIds.length === 0) {
    return filter;
  }
  const excluded: GridFilterCondition = {
    kind: "condition",
    field: rowIdField,
    operator: "notIn",
    values: excludedIds.slice(0, GRID_MAX_SET_VALUES),
  };
  return { kind: "group", combinator: "and", children: filter === null ? [excluded] : [filter, excluded] };
}

/** The most pages an export reads: a dataset holds at most 100,000 rows, 1,000 a page. */
const MAX_EXPORT_PAGES = 100;

/**
 * Every row a query matches, read through the read port a page of the contract's largest size at a time: the API
 * still filters, searches and sorts them. For the formats the API does not write (JSON, a spreadsheet, a print page).
 */
export async function readEveryMatchingRow<TRow>(
  source: GridQueryPort<TRow>,
  match: Pick<GridQuery, "sorting" | "filter" | "search">,
  signal: AbortSignal,
): Promise<TRow[]> {
  const rows: TRow[] = [];
  for (let pageIndex = 0; pageIndex < MAX_EXPORT_PAGES; pageIndex += 1) {
    const query: GridQuery = { ...match, grouping: [], pagination: { kind: "offset", pageIndex, pageSize: GRID_MAX_PAGE_SIZE } };
    const result = await source.load(query, { signal });
    if (!result.ok) {
      throw new Error(result.error.message);
    }
    rows.push(...result.value.rows);
    // A short page is the last; so is the page that reaches the total, when the API counts.
    const { total } = result.value;
    if (result.value.rows.length < GRID_MAX_PAGE_SIZE || (total !== null && rows.length >= total)) {
      break;
    }
  }
  return rows;
}

/** What a CSV export asks the API for. */
export interface ShowcaseCsvRequest {
  readonly match: Pick<GridQuery, "sorting" | "filter" | "search">;
  /** The fields written, in their order, each under its header. */
  readonly columns: readonly GridExportColumn[];
  /** The viewer's own zone: the API writes each instant on that wall clock. */
  readonly timeZone: string;
  readonly signal: AbortSignal;
}

/** One dataset's CSV, written by the API (`QUERY /showcase-datasets/:id/export`) from every row the match reaches. */
export function useShowcaseCsvExport(datasetId: string): (request: ShowcaseCsvRequest) => Promise<DownloadedFile> {
  const client = useApiClient();
  return React.useCallback(
    async ({ match, columns, timeZone, signal }: ShowcaseCsvRequest): Promise<DownloadedFile> =>
      client.api.showcaseDatasets.export.call(
        { params: { id: datasetId }, body: { ...match, columns: [...columns], timeZone } },
        { signal },
      ),
    [client, datasetId],
  );
}
