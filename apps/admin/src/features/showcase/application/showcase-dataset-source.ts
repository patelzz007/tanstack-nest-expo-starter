// The showcase's tables read their rows from the API (#51, the owner's decision: sorting, filtering and search always
// run on the server). Each example names its dataset (`team-members-487`) and the row schema from
// `@repo/contracts/showcase`; the API sorts, filters, searches, pages, counts and changes rows, and the table shows
// the page.
//
// This is the showcase's application layer: the examples call it, and only it knows `@repo/query`.

import type {
  AggregateEntryWire,
  AggregateValueWire,
  GridAnalyticsChildren,
  GridAnalyticsGroupRow,
  GridAnalyticsGroupsRequest,
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridExportColumn,
  GridMatch,
  GridQuery,
  GridTreeMatch,
  ShowcaseDatasetMeta,
  ShowcaseRow,
  ShowcaseSloWhatIf,
} from "@repo/contracts";
import { GRID_MAX_GROUP_PAGE_SIZE, GridExportFormatSchema } from "@repo/contracts";
import {
  type Api,
  createGridAnalyticsAdapter,
  createGridCommandAdapter,
  createGridFacetAdapter,
  createGridQueryAdapter,
  type GridAnalyticsPort,
  type GridCommandPort,
  type GridFacetPort,
  type GridChange,
  type GridQueryPort,
  type ShowcaseRowAddInput,
  type ShowcaseRowChangeInput,
  type ShowcaseRowParser,
  type ShowcaseRowRemoveInput,
  type ShowcaseRowsChangeMatchingInput,
  showcaseDatasetAnalytics,
  showcaseDatasetFacets,
  showcaseDatasetSource,
  showcaseRowAdd,
  showcaseRowChange,
  showcaseRowRemove,
  showcaseRowsChangeMatching,
  showcaseRowCopy,
  type ShowcaseRowCopyInput,
  showcaseRowMove,
  type ShowcaseRowMoveInput,
  showcaseRowRestore,
  type ShowcaseRowRestoreInput,
  showcaseVisitsBook,
  type ShowcaseVisitsBookInput,
  showcaseJobRetry,
  type ShowcaseJobRetryInput,
  showcaseJobsAdvance,
  type ShowcaseJobsAdvanceInput,
  showcaseVisitsRelease,
  type ShowcaseVisitsReleaseInput,
  showcaseCellsChange,
  type ShowcaseCellsChangeInput,
  FIXED_ORDER_GRID_CAPABILITIES,
  useApiClient,
  type GridCommandBase,
  type ServerExportRequest,
  type ServerExportResponse,
  useApiSuspenseQuery,
} from "@repo/query";
/** One row's change, a row to add or remove, and a change of all matching rows, as a command route gives them. */
export type {
  ShowcaseRowAddInput,
  ShowcaseRowChangeInput,
  ShowcaseRowCopyInput,
  ShowcaseRowMoveInput,
  ShowcaseRowRemoveInput,
  ShowcaseRowRestoreInput,
  ShowcaseRowsChangeMatchingInput,
  ShowcaseVisitsBookInput,
  ShowcaseVisitsReleaseInput,
} from "@repo/query";

import * as React from "react";

/**
 * How a dataset's rows are read: under a what-if, of SLOs, which rows of a tree a filter or search keeps, and, with
 * `fixedOrder`, in the API's order only, never sorted, filtered or searched (a sheet whose formulas or added lines
 * name rows by position).
 */
export interface ShowcaseReading {
  readonly whatIf?: ShowcaseSloWhatIf;
  readonly treeMatch?: GridTreeMatch;
  readonly fixedOrder?: boolean;
}

/**
 * The read port of one showcase dataset, made once per API client (a server render has its own). Its `peek` shows the
 * page the cache holds and its `preload` lets a server render wait for the first page, so the HTML carries the rows.
 * `rowSchema` must be the same object on every render, as a module's schema is. Of a dataset of SLOs, `whatIf` sets
 * one objective or window for every SLO, and the API reads the rows under it (#51, D4); a new what-if is a new port.
 * Of a dataset of tree rows, `treeMatch` says which rows the filter and search keep (the API's default: the rows that
 * match and those above them).
 */
export function useShowcaseDatasetSource<TRow>(
  datasetId: string,
  rowSchema: ShowcaseRowParser<TRow>,
  reading: ShowcaseReading = {},
): GridQueryPort<TRow> {
  const client = useApiClient();
  const { whatIf, treeMatch, fixedOrder = false } = reading;
  const objective = whatIf?.objective;
  const window = whatIf?.window;
  return React.useMemo((): GridQueryPort<TRow> => {
    const options = {
      ...(objective === undefined && window === undefined ? {} : { whatIf: sloWhatIf(objective, window) }),
      ...(treeMatch === undefined ? {} : { treeMatch }),
    };
    const port = createGridQueryAdapter(client, showcaseDatasetSource(datasetId, rowSchema, options));
    return fixedOrder ? { ...port, capabilities: FIXED_ORDER_GRID_CAPABILITIES } : port;
  }, [client, datasetId, rowSchema, objective, window, treeMatch, fixedOrder]);
}

/** The match an analytics request carries: the filter, the search and the tree match mode, when one is set. */
function matchOf({ filter, search, treeMatch }: GridMatch): GridMatch {
  return treeMatch === undefined ? { filter, search } : { filter, search, treeMatch };
}

/** A what-if with only the parts that are set, as the address carries them. */
function sloWhatIf(objective: number | undefined, window: ShowcaseSloWhatIf["window"]): ShowcaseSloWhatIf {
  return { ...(objective === undefined ? {} : { objective }), ...(window === undefined ? {} : { window }) };
}

/** A file the API wrote of a dataset's matching rows, for the grid to save. */
export type ShowcaseDatasetFile = Extract<ServerExportResponse<ShowcaseRow>, { readonly kind: "file" }>;

/** Writes the file of every row of a dataset that a grid's query matches. */
export type ShowcaseDatasetExport = (request: ServerExportRequest<GridQuery>) => Promise<ShowcaseDatasetFile>;

/** The formats the API writes an export in: for `exporting({ serverExport, serverFormats })`. */
export const SHOWCASE_SERVER_FORMATS = GridExportFormatSchema.options;

/**
 * The server export of one dataset, for `exporting({ serverExport, serverFormats: SHOWCASE_SERVER_FORMATS })`: the API
 * writes every matching row (`QUERY /showcase-datasets/:id/export`) as the CSV, Excel workbook or PDF asked for, in the
 * grid's order and filter, in the columns the grid may export that `headers` names (a field the API does not hold is
 * left out by it), in the viewer's zone, titled with the file's name. A format the API does not write (JSON) fails.
 * `headers` must be the same object on every render, as a module's constant is.
 */
export function useShowcaseDatasetExport(datasetId: string, headers: ReadonlyMap<string, string>): ShowcaseDatasetExport {
  const client = useApiClient();
  return React.useMemo(
    (): ShowcaseDatasetExport =>
      async (request: ServerExportRequest<GridQuery>): Promise<ShowcaseDatasetFile> => {
        const { sorting, filter, search } = request.query;
        const columns = request.columnIds.flatMap((field: string): GridExportColumn[] => {
          const header = headers.get(field);
          return header === undefined ? [] : [{ field, header }];
        });
        const format = GridExportFormatSchema.safeParse(request.format);
        if (!format.success) throw new Error(`The API does not write ${request.format} files`);
        const { timeZone } = new Intl.DateTimeFormat().resolvedOptions();
        const title = request.fileName;
        const file = await client.api.showcaseDatasets.export.call(
          { params: { id: datasetId }, body: { sorting, filter, search, columns, timeZone, format: format.data, title } },
          request.signal === undefined ? {} : { signal: request.signal },
        );
        return {
          kind: "file",
          file: { name: `${request.fileName}.${format.data}`, mediaType: file.mediaType, bytes: file.bytes },
        };
      },
    [client, datasetId, headers],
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

/** The children of a group, their records read by `parse`. */
function parsedChildren<TRow>(
  children: GridAnalyticsChildren<ShowcaseRow>,
  parse: (row: ShowcaseRow) => TRow,
): GridAnalyticsChildren<TRow> {
  if (children.kind === "rows") return { ...children, rows: children.rows.map(parse) };
  return {
    ...children,
    groups: children.groups.map((group: GridAnalyticsGroupRow<ShowcaseRow>): GridAnalyticsGroupRow<TRow> => ({
      ...group,
      children: group.children === null ? null : parsedChildren(group.children, parse),
    })),
  };
}

/** An analytics answer whose open groups' records are read by `parse`; a pivot holds no records. */
function parsedAnalytics<TRow>(
  result: GridAnalyticsResult<ShowcaseRow>,
  parse: (row: ShowcaseRow) => TRow,
): GridAnalyticsResult<TRow> {
  if (result.kind === "pivot") return result;
  return { ...result, children: parsedChildren(result.children, parse) };
}

/**
 * The analytics port of one showcase dataset: the API groups, counts, aggregates and pivots the rows, and the grouped
 * view draws its answer. The open groups' records are read by `rowSchema`, once per answer, so a `peek` gives the same
 * objects while the answer is the same. `rowSchema` must be the same object on every render, as a module's schema is.
 */
export function useShowcaseDatasetAnalytics<TRow>(
  datasetId: string,
  rowSchema: ShowcaseRowParser<TRow>,
): GridAnalyticsPort<TRow> {
  const client = useApiClient();
  return React.useMemo((): GridAnalyticsPort<TRow> => {
    const port = createGridAnalyticsAdapter(client, showcaseDatasetAnalytics(datasetId));
    const parsed = new WeakMap<GridAnalyticsResult<ShowcaseRow>, GridAnalyticsResult<TRow>>();
    const parse = (row: ShowcaseRow): TRow => rowSchema.parse(row);
    /** The answer, read once. */
    const read = (result: GridAnalyticsResult<ShowcaseRow>): GridAnalyticsResult<TRow> => {
      const held = parsed.get(result);
      if (held !== undefined) return held;
      const answer = parsedAnalytics(result, parse);
      parsed.set(result, answer);
      return answer;
    };
    return {
      analyse: async (request, call) => {
        const result = await port.analyse(request, call);
        return result.ok ? { ok: true, value: read(result.value) } : result;
      },
      peek: (request: GridAnalyticsRequest): GridAnalyticsResult<TRow> | null => {
        const held = port.peek(request);
        return held === null ? null : read(held);
      },
      // A write the API took outdates the answers, and the table asks again.
      subscribe: (notify: () => void): (() => void) => port.subscribe(notify),
    };
  }, [client, datasetId, rowSchema]);
}

/**
 * One write a command route gives: a change of one row's fields (a `ShowcaseRowChangeInput`, with no `kind` or
 * `kind: "change"`), a row to add (`"add"`), a row to remove (`"remove"`), a copy of a row with every stored field
 * (`"copy"`), a removed row put back (`"restore"`), a row moved in a manual order (`"move"`), or the same change of
 * every row a filter and search match (`"changeMatching"`, the "all matching" of a bulk action); and on a visit plan, a booking of the visits
 * still to book (`"bookVisits"`) or the release of booked ones (`"releaseVisits"`), domain commands whose figures the
 * API works out again; and on a job queue, a tick (`"advanceJobs"`) or a failed job's retry (`"retryJob"`), whose
 * steps the API takes.
 */
export type ShowcaseRowWrite =
  | (ShowcaseRowChangeInput & { readonly kind?: "change" })
  | (ShowcaseRowAddInput & { readonly kind: "add" })
  | (ShowcaseRowRemoveInput & { readonly kind: "remove" })
  | (ShowcaseRowCopyInput & { readonly kind: "copy" })
  | (ShowcaseRowRestoreInput & { readonly kind: "restore" })
  | (ShowcaseRowMoveInput & { readonly kind: "move" })
  | (ShowcaseRowsChangeMatchingInput & { readonly kind: "changeMatching" })
  | (ShowcaseVisitsBookInput & { readonly kind: "bookVisits" })
  | (ShowcaseVisitsReleaseInput & { readonly kind: "releaseVisits" })
  | (ShowcaseJobsAdvanceInput & { readonly kind: "advanceJobs" })
  | (ShowcaseJobRetryInput & { readonly kind: "retryJob" })
  | (ShowcaseCellsChangeInput & { readonly kind: "changeCells" });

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
    case "copy":
      return showcaseRowCopy(api, write);
    case "restore":
      return showcaseRowRestore(api, write);
    case "move":
      return showcaseRowMove(api, write);
    case "changeMatching":
      return showcaseRowsChangeMatching(api, write);
    case "bookVisits":
      return showcaseVisitsBook(api, write);
    case "releaseVisits":
      return showcaseVisitsRelease(api, write);
    case "advanceJobs":
      return showcaseJobsAdvance(api, write);
    case "retryJob":
      return showcaseJobRetry(api, write);
    case "changeCells":
      return showcaseCellsChange(api, write);
  }
}

/**
 * The command port of one showcase dataset: `route` turns a grid command into the writes it makes (or `null` when the
 * example cannot carry it out). A change is sent as `PATCH /showcase-datasets/:id/rows/:rowId`, an added row as
 * `POST /showcase-datasets/:id/rows`, a removal as `DELETE /showcase-datasets/:id/rows/:rowId` and a change of all
 * matching rows as `PATCH /showcase-datasets/:id/rows` and a move as `POST /showcase-datasets/:id/rows/:rowId/move`. A save of a workbook's sheet is `PATCH /showcase-datasets/:id/workbook/:sheetId/cells`. The API keeps them until it restarts; a stale version is a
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

/** The decimals a dataset's figures keep. */
const FIGURE_SCALE = 4;

/** One figure of a whole dataset that the API works out: an aggregation of a measure field over every row. */
export interface ShowcaseDatasetFigure {
  readonly field: string;
  readonly aggregation: "sum" | "min" | "max" | "average" | "count" | "median" | "weightedAverage";
  /** The number field that weighs each row of a `weightedAverage`: the same for every figure of one field. */
  readonly weightField?: string;
}

/** The key of a figure in the answer of `useShowcaseDatasetFigures`: `field:aggregation`, such as `sales:max`. */
export function figureKey({ field, aggregation }: ShowcaseDatasetFigure): string {
  return `${field}:${aggregation}`;
}

/** The number an aggregate holds, in minor units for money; `null` when there is none (no rows, or a division by zero). */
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

/** Every row of a dataset: no filter, no search. */
const EVERY_ROW_MATCH: GridMatch = { filter: null, search: "" };

/** No what-if: every SLO with its own objective and window. */
const NO_WHAT_IF: ShowcaseSloWhatIf = {};

/**
 * Figures of a dataset's rows that `match` keeps (every row unless given), worked out by the API over its current
 * rows (`QUERY /showcase-datasets/:id/analytics`, the grand total of a view with no groups), by `figureKey`. They
 * follow every change of the rows: a write refetches the dataset's queries. A figure with no value is left out. The
 * first render waits for them, on the server too; a new `match` keeps the figures shown until its own are in.
 */
export function useShowcaseDatasetFigures(
  datasetId: string,
  figures: readonly ShowcaseDatasetFigure[],
  match: GridMatch = EVERY_ROW_MATCH,
): ReadonlyMap<string, number> {
  // A render for a new filter or search waits in the background, so the figures on screen never blank.
  const shown = React.useDeferredValue(match);
  const result = useApiSuspenseQuery((api) =>
    api.showcaseDatasets.analytics.queryOptions({
      params: { id: datasetId },
      body: {
        kind: "groups",
        match: matchOf(shown),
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
  return React.useMemo(
    (): ReadonlyMap<string, number> => figuresOf(result.kind === "groups" ? (result.total?.aggregates ?? []) : []),
    [result],
  );
}

/** The measures of an analytics request that work out `figures`: one per field, with each aggregation asked of it. */
function figureMeasures(figures: readonly ShowcaseDatasetFigure[]): GridAnalyticsGroupsRequest["measures"] {
  const fields = [...new Set(figures.map(({ field }: ShowcaseDatasetFigure): string => field))];
  return fields.map((field: string) => {
    const own = figures.filter((figure: ShowcaseDatasetFigure): boolean => figure.field === field);
    const weightField = own.find((figure: ShowcaseDatasetFigure): boolean => figure.weightField !== undefined)?.weightField;
    return {
      id: field,
      field,
      aggregations: own.map(({ aggregation }: ShowcaseDatasetFigure) => aggregation),
      scale: FIGURE_SCALE,
      rounding: "half-even",
      ...(weightField === undefined ? {} : { weightField }),
    };
  });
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

/** One group's figures: how many rows it holds, and its aggregates by `figureKey`. */
export interface ShowcaseGroupFigures {
  readonly rowCount: number;
  readonly figures: ReadonlyMap<string, number>;
}

/**
 * The rows of a dataset that `match` keeps (every row unless given), grouped by the groupable `field` by the API, with
 * each group's row count and `figures`, by the group's value as text (an empty value is left out): the count of each
 * queue for the table's filter, say, or the largest change at each level of a tree. They follow every change of the
 * rows; the first render waits for them, and a new `match` keeps those shown until its own are in. Of a dataset of
 * SLOs, the rows are grouped under `whatIf` (#51, D4), as the table reads them.
 */
export function useShowcaseDatasetGroupFigures(
  datasetId: string,
  field: string,
  figures: readonly ShowcaseDatasetFigure[],
  match: GridMatch = EVERY_ROW_MATCH,
  whatIf: ShowcaseSloWhatIf = NO_WHAT_IF,
): ReadonlyMap<string, ShowcaseGroupFigures> {
  const shown = React.useDeferredValue(match);
  const shownWhatIf = React.useDeferredValue(whatIf);
  const result = useApiSuspenseQuery((api) =>
    api.showcaseDatasets.analytics.queryOptions({
      params: { id: datasetId },
      ...(shownWhatIf.objective === undefined && shownWhatIf.window === undefined ? {} : { query: shownWhatIf }),
      body: {
        kind: "groups",
        match: matchOf(shown),
        levels: [{ field, sort: [] }],
        measures: figureMeasures(figures),
        rowSorting: [],
        grandTotal: false,
        expansion: { default: "collapsed", except: [] },
        pageSizes: [GRID_MAX_GROUP_PAGE_SIZE],
        groupPageSizes: [],
        cursors: [],
      },
    }),
  );
  return React.useMemo((): ReadonlyMap<string, ShowcaseGroupFigures> => {
    const groups = topGroupsOf(result);
    return new Map(
      groups.flatMap((group: GridAnalyticsGroupRow<ShowcaseRow>): [string, ShowcaseGroupFigures][] =>
        group.key.kind === "value" ? [[group.key.value, { rowCount: group.rowCount, figures: figuresOf(group.aggregates) }]] : [],
      ),
    );
  }, [result]);
}

/** The top-level groups of an answer: none for a pivot, or for an answer of rows. */
function topGroupsOf(result: GridAnalyticsResult<ShowcaseRow>): readonly GridAnalyticsGroupRow<ShowcaseRow>[] {
  return result.kind === "groups" && result.children.kind === "groups" ? result.children.groups : [];
}

/** The most rows one level of a tree is read with, for a list beside the table. */
const LEVEL_PAGE_SIZE = 1000;

/**
 * The rows of a tree dataset directly under `parentId` (its top level for `null`; #51, D3), in the API's order, for
 * a list beside the table such as a side sheet's breakdown. The render waits for them.
 */
export function useShowcaseDatasetLevel<TRow>(
  datasetId: string,
  rowSchema: ShowcaseRowParser<TRow>,
  parentId: string | null,
): readonly TRow[] {
  const page = useApiSuspenseQuery((api) =>
    api.showcaseDatasets.page.queryOptions({
      params: { id: datasetId },
      body: {
        sorting: [],
        filter: null,
        search: "",
        pagination: { kind: "offset", pageIndex: 0, pageSize: LEVEL_PAGE_SIZE },
        grouping: [],
        parentId,
      },
    }),
  );
  return React.useMemo((): readonly TRow[] => page.rows.map((row) => rowSchema.parse(row)), [page, rowSchema]);
}

/** How many of a dataset's rows hold each value of a field: by field, then by value. */
export type ShowcaseValueCounts = ReadonlyMap<string, ReadonlyMap<string, number>>;

/**
 * How many of a dataset's rows hold each value of each of `fields` (facetable fields), as the API counts them over
 * every row: a key figure such as the cover of each day of a rota. Read again whenever a change of the dataset lands,
 * so it follows edits. `fields` must be the same array on every render, as a module's constant is. The render waits
 * for the counts, on the server too.
 */
export function useShowcaseDatasetCounts(datasetId: string, fields: readonly string[]): ShowcaseValueCounts {
  const result = useApiSuspenseQuery((api) =>
    api.showcaseDatasets.facets.queryOptions({
      params: { id: datasetId },
      body: { match: { filter: null, search: "" }, fields: [...fields] },
    }),
  );
  return React.useMemo(
    (): ShowcaseValueCounts =>
      new Map(
        result.facets.map(({ field, values }): [string, ReadonlyMap<string, number>] => [
          field,
          new Map(values.map(({ value, count }): [string, number] => [String(value), count])),
        ]),
      ),
    [result],
  );
}

/**
 * The values of a groupable field among a dataset's current rows, as the API groups them (the keys of the groups by
 * `field`), in English order; an empty value is left out. An example reads from it what the rows' values decide, such as
 * which group opens first or whom a task can be given to. The render waits for them, on the server too.
 */
export function useShowcaseDatasetValues(datasetId: string, field: string): readonly string[] {
  const result = useApiSuspenseQuery((api) =>
    api.showcaseDatasets.analytics.queryOptions({
      params: { id: datasetId },
      body: {
        kind: "groups",
        match: { filter: null, search: "" },
        levels: [{ field, sort: [] }],
        measures: [],
        rowSorting: [],
        grandTotal: false,
        expansion: { default: "collapsed", except: [] },
        pageSizes: [GRID_MAX_GROUP_PAGE_SIZE],
        groupPageSizes: [],
        cursors: [],
      },
    }),
  );
  return React.useMemo((): readonly string[] => {
    const groups = topGroupsOf(result);
    return groups
      .flatMap(({ key }: GridAnalyticsGroupRow<ShowcaseRow>): string[] => (key.kind === "value" ? [key.value] : []))
      .toSorted((left: string, right: string): number => left.localeCompare(right, "en"));
  }, [result]);
}
