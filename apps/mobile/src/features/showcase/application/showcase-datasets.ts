// The phone's showcase reads its tables from the API (#51, the owner's decision: sorting, filtering, search and paging
// always run on the server, on every platform). Each example names its dataset (`mobile-sections`) and its own row
// schema; the API sorts, filters, searches, pages, counts, changes and exports rows, and the native table shows the
// page. This is the showcase's application layer, as the admin's is: the examples call it, and only it knows
// `@repo/query` (which alone knows TanStack Query). It imports nothing of a UI kit: the examples turn a table's
// requests into these calls.

import {
  type AggregateEntryWire,
  type AggregateValueWire,
  GRID_MAX_PAGE_SIZE,
  GRID_MAX_SET_VALUES,
  type GridAnalyticsGroupsRequest,
  type GridAnalyticsResult,
  type GridExportColumn,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridMatch,
  type GridQuery,
} from "@repo/contracts";
import {
  type Api,
  createGridCommandAdapter,
  createGridFacetAdapter,
  createGridQueryAdapter,
  type DownloadedFile,
  type GridChange,
  type GridCommandPort,
  type GridFacetPort,
  type GridQueryPort,
  showcaseDatasetFacets,
  showcaseDatasetSource,
  type ShowcaseRowAddInput,
  showcaseRowAdd,
  type ShowcaseRowChangeInput,
  showcaseRowChange,
  type ShowcaseRowMoveInput,
  showcaseRowMove,
  type ShowcaseRowParser,
  type ShowcaseRowRemoveInput,
  showcaseRowRemove,
  useApiClient,
  useApiQuery,
} from "@repo/query";
import * as React from "react";

export type {
  DownloadedFile,
  ShowcaseRowAddInput,
  ShowcaseRowChangeInput,
  ShowcaseRowMoveInput,
  ShowcaseRowParser,
  ShowcaseRowRemoveInput,
} from "@repo/query";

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
 * One write a command route gives: a change of one row's fields (a `ShowcaseRowChangeInput`, with no `kind` or
 * `kind: "change"`), a row to add (`"add"`), a row to remove (`"remove"`) or a row moved in a dataset's manual order
 * (`"move"`): the API's own commands, as the admin's showcase sends them.
 */
export type ShowcaseRowWrite =
  | (ShowcaseRowChangeInput & { readonly kind?: "change" })
  | (ShowcaseRowAddInput & { readonly kind: "add" })
  | (ShowcaseRowRemoveInput & { readonly kind: "remove" })
  | (ShowcaseRowMoveInput & { readonly kind: "move" });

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
    case "move":
      return showcaseRowMove(api, write);
  }
}

/**
 * The command port of the showcase's datasets: `route` turns a grid command into the writes it makes (or `null` when
 * the example cannot carry it out). A change is sent as `PATCH /showcase-datasets/:id/rows/:rowId`, an added row as
 * `POST /showcase-datasets/:id/rows`, a removal as `DELETE …/rows/:rowId` and a move as `POST …/rows/:rowId/move`. The
 * API keeps them until it restarts, and the tables over the dataset read again. `route` must be the same function on
 * every render.
 */
export function useShowcaseRowCommands<TCommand extends ShowcaseGridCommand>(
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

/** How a write an example sent ended: applied, or refused with the API's reason. */
export type ShowcaseWriteResult = { readonly kind: "applied" } | { readonly kind: "refused"; readonly reason: string };

/** A command that carries its writes, for an example's own button (add, remove, move). */
interface ShowcaseWriteCommand extends ShowcaseGridCommand {
  readonly type: "showcase-write";
  readonly writes: readonly ShowcaseRowWrite[];
}

/** The writes a write command carries. */
function writesOf(command: ShowcaseWriteCommand): readonly ShowcaseRowWrite[] {
  return command.writes;
}

/** How many writes this app has sent, for each one's command id. */
let sentWrites = 0;

/**
 * Sends writes of the API's own (an added row, a removal, a move) as one command, and answers how it ended; it never
 * rejects. Every table over the dataset reads its rows again when it settles.
 */
export function useShowcaseWrite(): (writes: readonly ShowcaseRowWrite[]) => Promise<ShowcaseWriteResult> {
  const port = useShowcaseRowCommands(writesOf);
  return React.useCallback(
    async (writes: readonly ShowcaseRowWrite[]): Promise<ShowcaseWriteResult> => {
      sentWrites += 1;
      const commandId = `showcase-write-${String(sentWrites)}`;
      const command: ShowcaseWriteCommand = { type: "showcase-write", commandId, writes };
      const result = await port.execute(command, {});
      switch (result.kind) {
        case "applied":
          return { kind: "applied" };
        case "rejected":
          return { kind: "refused", reason: result.reason };
        case "conflict":
          return { kind: "refused", reason: "The rows changed on the server. Try again." };
      }
    },
    [port],
  );
}

/** One figure of a dataset's rows that the API works out: an aggregation of a field over the rows a match keeps. */
export interface ShowcaseDatasetFigure {
  readonly field: string;
  readonly aggregation: "sum" | "min" | "max" | "average" | "count";
}

/** The decimals a figure keeps. */
const FIGURE_SCALE = 4;

/** Every row of a dataset: no filter, no search. */
const EVERY_ROW: GridMatch = { filter: null, search: "" };

/** The number an aggregate holds, in minor units for money; `null` when there is none. */
function figureOf(value: AggregateValueWire): number | null {
  switch (value.kind) {
    case "decimal":
      return Number(value.value);
    case "money":
      return Number(value.minor);
    case "count":
      return value.value;
    case "empty":
    case "division-by-zero":
    case "error":
      return null;
  }
}

/** The measures that work out `figures`: one per field, with each aggregation asked of it. */
function figureMeasures(figures: readonly ShowcaseDatasetFigure[]): GridAnalyticsGroupsRequest["measures"] {
  const fields = [...new Set(figures.map(({ field }: ShowcaseDatasetFigure): string => field))];
  return fields.map((field: string) => ({
    id: field,
    field,
    aggregations: figures
      .filter((figure: ShowcaseDatasetFigure): boolean => figure.field === field)
      .map(({ aggregation }: ShowcaseDatasetFigure) => aggregation),
    scale: FIGURE_SCALE,
    rounding: "half-even",
  }));
}

/** Aggregates by `figureKey`, those with no value left out. */
function figuresOf(entries: readonly AggregateEntryWire[]): ReadonlyMap<string, number> {
  return new Map(
    entries.flatMap((entry: AggregateEntryWire): [string, number][] => {
      const value = figureOf(entry.value);
      return value === null ? [] : [[`${entry.measure}:${entry.aggregator}`, value]];
    }),
  );
}

/**
 * The figures of an analytics answer, by `field:aggregation`: its grand total's aggregates. None before it is in, and
 * none of a pivot or of an answer with no grand total.
 */
export function figuresOfAnswer<TRow>(answer: GridAnalyticsResult<TRow> | undefined): ReadonlyMap<string, number> {
  return figuresOf(answer?.kind === "groups" ? (answer.total?.aggregates ?? []) : []);
}

/**
 * Figures of a dataset's rows that `match` keeps (every row unless given), worked out by the API over its current rows
 * (`QUERY /showcase-datasets/:id/analytics`, the grand total of a view with no groups), by `field:aggregation` (`balance:sum`): a footer's
 * totals, say. They follow every write to the dataset. None while they load; a figure with no value is left out.
 */
export function useShowcaseDatasetFigures(
  datasetId: string,
  figures: readonly ShowcaseDatasetFigure[],
  match: GridMatch = EVERY_ROW,
): ReadonlyMap<string, number> {
  const result = useApiQuery((api) =>
    api.showcaseDatasets.analytics.queryOptions({
      params: { id: datasetId },
      body: {
        kind: "groups",
        match: { filter: match.filter, search: match.search },
        levels: [],
        measures: figureMeasures(figures),
        rowSorting: [],
        grandTotal: true,
        expansion: { default: "collapsed", except: [] },
        pageSizes: [1],
        groupPageSizes: [],
        cursors: [],
      },
    }),
  );
  const answer = result.data;
  return React.useMemo((): ReadonlyMap<string, number> => figuresOfAnswer(answer), [answer]);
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
