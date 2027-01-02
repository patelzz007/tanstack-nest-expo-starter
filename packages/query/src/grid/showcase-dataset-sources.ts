// The admin showcase's datasets on the API (#51, the owner's decision that sorting, filtering and search always run on
// the server): the sources of the grid adapters for one dataset id. `gridContract.showcaseDatasets` serves every
// dataset on the same endpoints, with the id in the path and the rows as plain JSON, so each source says which dataset
// it reads and parses the rows with that dataset's own schema (from `@repo/contracts/showcase`). A page is parsed once
// per answer, so a port's `peek` gives the same row objects while the page is the same, as the grid needs.

import type {
  GridAnalyticsRequest,
  GridAnalyticsResult,
  GridFacetRequest,
  GridFacets,
  GridMatch,
  GridPage,
  GridTreeMatch,
  GridTreeQuery,
  ShowcaseCellChange,
  ShowcaseImportLine,
  ShowcaseImportPreview,
  ShowcaseImportPreviewRequest,
  ShowcaseNewValue,
  ShowcaseRow,
  ShowcaseRowsChange,
  ShowcaseSloWhatIf,
  ShowcaseVisit,
  ShowcaseJobsAdvanced,
  ShowcaseVisitsBooked,
  ShowcaseVisitTarget,
} from "@repo/contracts";
import type { GridQueryCapabilities } from "@repo/ui-kit-logic";
import { MutationObserver, type QueryClient } from "@tanstack/react-query";

import type { Api } from "../api.js";
import type { GridAnalyticsCalls } from "./grid-analytics-adapter.js";
import { type GridChange, gridChange } from "./grid-command-adapter.js";
import type { GridFacetCalls } from "./grid-facet-adapter.js";
import { type GridQuerySource, SERVER_GRID_CAPABILITIES } from "./grid-query-adapter.js";
import type { GridReadOptions, GridReadQuery } from "./grid-read.js";

/**
 * What reads a dataset's row into the table's row: its schema from `@repo/contracts/showcase`, such as
 * `TeamMemberRowSchema`. It throws on a row that does not fit, so a page the API answered wrongly is an error.
 */
export interface ShowcaseRowParser<TRow> {
  parse(row: ShowcaseRow): TRow;
}

/**
 * What an app may set on a dataset's source, and of a dataset of SLOs the what-if its rows are read under (#51, D4):
 * the API measures every SLO again under it, so the page is sorted, filtered and counted by the new state. Of a dataset
 * of tree rows, `treeMatch` says which rows its filter and search keep, on every level it reads.
 */
export type ShowcaseDatasetSourceOptions<TRow> = Partial<
  Omit<GridQuerySource<GridPage<ShowcaseRow>, TRow>, "read" | "page" | "capabilities">
> & { readonly whatIf?: ShowcaseSloWhatIf; readonly treeMatch?: GridTreeMatch };

/**
 * The source of a grid over one showcase dataset: `createGridQueryAdapter(client, showcaseDatasetSource("invoice-manager",
 * InvoiceRowSchema))`. The API sorts, filters, searches, pages and counts; the grid only shows the page. Over a dataset
 * of tree rows the query's `parentId` goes with it, so the API answers that level, and each page keeps its rows' nodes.
 */
export function showcaseDatasetSource<TRow>(
  datasetId: string,
  rowSchema: ShowcaseRowParser<TRow>,
  options: ShowcaseDatasetSourceOptions<TRow> = {},
): GridQuerySource<GridPage<ShowcaseRow>, TRow> {
  const parsed = new WeakMap<GridPage<ShowcaseRow>, GridPage<TRow>>();
  const { whatIf, treeMatch, ...source } = options;
  return {
    ...source,
    capabilities: SERVER_GRID_CAPABILITIES,
    read: (api: Api, asked: GridTreeQuery, read: GridReadOptions): GridReadQuery<GridPage<ShowcaseRow>> => {
      const query = treeMatch === undefined ? asked : { ...asked, treeMatch };
      return api.showcaseDatasets.page.queryOptions(
        whatIf === undefined
          ? { params: { id: datasetId }, body: query }
          : { params: { id: datasetId }, query: whatIf, body: query },
        read,
      );
    },
    page: (output: GridPage<ShowcaseRow>): GridPage<TRow> => {
      const held = parsed.get(output);
      if (held !== undefined) return held;
      const page: GridPage<TRow> = { ...output, rows: output.rows.map((row: ShowcaseRow): TRow => rowSchema.parse(row)) };
      parsed.set(output, page);
      return page;
    },
  };
}

/** The facet endpoint of one dataset: `createGridFacetAdapter(client, showcaseDatasetFacets("invoice-manager"))`. */
export function showcaseDatasetFacets(datasetId: string): (api: Api) => GridFacetCalls {
  return (api: Api): GridFacetCalls => ({
    queryOptions: (input: { body: GridFacetRequest }, read: GridReadOptions): GridReadQuery<GridFacets> =>
      api.showcaseDatasets.facets.queryOptions({ params: { id: datasetId }, body: input.body }, read),
  });
}

/**
 * The analytics endpoint of one dataset: `createGridAnalyticsAdapter(client, showcaseDatasetAnalytics("sales-lines"))`.
 * The API groups, counts, aggregates and pivots the dataset's rows; the open groups' records come as plain JSON rows.
 */
export function showcaseDatasetAnalytics(datasetId: string): (api: Api) => GridAnalyticsCalls<ShowcaseRow> {
  return (api: Api): GridAnalyticsCalls<ShowcaseRow> => ({
    queryOptions: (
      input: { body: GridAnalyticsRequest },
      read: GridReadOptions,
    ): GridReadQuery<GridAnalyticsResult<ShowcaseRow>> =>
      api.showcaseDatasets.analytics.queryOptions({ params: { id: datasetId }, body: input.body }, read),
  });
}

/**
 * What a preview of pasted lines reads: the text, its first line the headings, and the field each column fills (`null`
 * to skip it), or `null` to let the API map each heading that names a field.
 */
export interface ShowcaseImportPreviewInput {
  readonly text: string;
  readonly mapping: readonly (string | null)[] | null;
}

/** The request of a preview of `input` for a dataset, with the grid query of the lines to page. */
export function showcaseImportPreviewRequest(
  datasetId: string,
  input: ShowcaseImportPreviewInput,
  { sorting, filter, search, pagination, grouping }: GridTreeQuery,
): { readonly params: { readonly id: string }; readonly body: ShowcaseImportPreviewRequest } {
  return {
    params: { id: datasetId },
    body: {
      text: input.text,
      mapping: input.mapping === null ? null : [...input.mapping],
      query: { sorting, filter, search, pagination, grouping },
    },
  };
}

/**
 * The source of a grid over a preview of pasted lines for one dataset (#51, D21): the API reads, maps and checks each
 * line as an added row would be, and pages them; nothing is stored. The rows are the preview's lines.
 */
export function showcaseImportPreviewSource(
  datasetId: string,
  input: ShowcaseImportPreviewInput,
): GridQuerySource<ShowcaseImportPreview, ShowcaseImportLine> {
  return {
    capabilities: SERVER_GRID_CAPABILITIES,
    read: (api: Api, query: GridTreeQuery, read: GridReadOptions): GridReadQuery<ShowcaseImportPreview> =>
      api.showcaseDatasets.importPreview.queryOptions(showcaseImportPreviewRequest(datasetId, input, query), read),
    page: (output: ShowcaseImportPreview): GridPage<ShowcaseImportLine> => output.page,
  };
}

/** One row's change of a dataset, for a command route. */
export interface ShowcaseRowChangeInput {
  readonly datasetId: string;
  readonly rowId: string;
  /** The column the change edits, when it edits one cell: a refusal without a field is shown on it. */
  readonly columnId?: string;
  readonly changes: Readonly<Record<string, ShowcaseNewValue>>;
  /** The version the editor saw, or `null` to set the fields whatever it is (the last write wins). */
  readonly version: number | null;
}

/**
 * The change of one row of a dataset, for `createGridCommandAdapter`'s route: a 409 is a conflict, and a refused field
 * is an issue on its column. The API keeps the change in memory until it restarts, and the grid reads the rows again.
 */
export function showcaseRowChange(api: Api, input: ShowcaseRowChangeInput): GridChange {
  const { datasetId, rowId, columnId, changes, version } = input;
  return gridChange(
    api.showcaseDatasets.changeRow,
    { params: { id: datasetId, rowId }, body: { changes: { ...changes }, version } },
    columnId === undefined ? { rowId } : { rowId, columnId },
  );
}

/** A row to add to a dataset, for a command route. */
export interface ShowcaseRowAddInput {
  readonly datasetId: string;
  /** The values of its fields; the API makes the id. A field left out is empty. */
  readonly values: Readonly<Record<string, ShowcaseNewValue>>;
  /** The grid's own id of the row being added (a draft's), which a refused field is shown on. */
  readonly draftId: string;
  /** Where it goes: right after the row with this id, first for `null`, last when left out. */
  readonly afterRowId?: string | null;
}

/**
 * The addition of one row to a dataset, for `createGridCommandAdapter`'s route: a refused field is an issue on its
 * column of the draft row. The API keeps the row in memory until it restarts, and the grid reads the rows again.
 */
export function showcaseRowAdd(api: Api, input: ShowcaseRowAddInput): GridChange {
  const { datasetId, values, draftId, afterRowId } = input;
  return gridChange(
    api.showcaseDatasets.addRow,
    { params: { id: datasetId }, body: { values: { ...values }, ...(afterRowId === undefined ? {} : { afterRowId }) } },
    { rowId: draftId },
  );
}

/** The removal of one row of a dataset, for a command route. */
export interface ShowcaseRowRemoveInput {
  readonly datasetId: string;
  readonly rowId: string;
  /** The version the remover saw, or `null` to remove it whatever it is. */
  readonly version: number | null;
}

/**
 * The removal of one row of a dataset, for `createGridCommandAdapter`'s route: a 409 is a conflict, when the row
 * changed since it was read. The API keeps the removal in memory until it restarts.
 */
export function showcaseRowRemove(api: Api, input: ShowcaseRowRemoveInput): GridChange {
  const { datasetId, rowId, version } = input;
  return gridChange(
    api.showcaseDatasets.removeRow,
    { params: { id: datasetId, rowId }, query: version === null ? {} : { version } },
    { rowId },
  );
}

/** A copy of one row of a dataset, with fields set on the copy, for a command route. */
export interface ShowcaseRowCopyInput {
  readonly datasetId: string;
  readonly rowId: string;
  readonly changes: Readonly<Record<string, ShowcaseNewValue>>;
  /** Where the copy goes: right after the row with this id (the original, say), first for `null`, last when left out. */
  readonly afterRowId?: string | null;
}

/**
 * The copy of one row (`POST /showcase-datasets/:id/rows/:rowId/copy`), for `createGridCommandAdapter`'s route: every
 * stored field is copied, then `changes` set, under an id the API makes. A refused field is an issue on the row.
 */
export function showcaseRowCopy(api: Api, input: ShowcaseRowCopyInput): GridChange {
  const { datasetId, rowId, changes, afterRowId } = input;
  return gridChange(
    api.showcaseDatasets.copyRow,
    { params: { id: datasetId, rowId }, body: { changes: { ...changes }, ...(afterRowId === undefined ? {} : { afterRowId }) } },
    { rowId },
  );
}

/** A move of one row in a dataset's manual order, for a command route: before `beforeRowId`, or last for `null`. */
export interface ShowcaseRowMoveInput {
  readonly datasetId: string;
  readonly rowId: string;
  readonly beforeRowId: string | null;
  /** The version the mover saw, or `null` to move the row whatever its version. */
  readonly version: number | null;
}

/**
 * The move of one row in its dataset's manual order (`POST /showcase-datasets/:id/rows/:rowId/move`), for
 * `createGridCommandAdapter`'s route: the API numbers every place again, and a grid sorted by the order field reads
 * the new order. A stale version is a conflict; a place the row cannot take is an issue on the row.
 */
export function showcaseRowMove(api: Api, input: ShowcaseRowMoveInput): GridChange {
  const { datasetId, rowId, beforeRowId, version } = input;
  return gridChange(
    api.showcaseDatasets.moveRow,
    { params: { id: datasetId, rowId }, body: { beforeRowId, version } },
    { rowId },
  );
}

/** The restore of a removed row, for a command route. */
export interface ShowcaseRowRestoreInput {
  readonly datasetId: string;
  readonly rowId: string;
}

/** The restore of a removed row where it stood (`POST .../rows/:rowId/restore`): a removal's Undo, for a command route. */
export function showcaseRowRestore(api: Api, input: ShowcaseRowRestoreInput): GridChange {
  const { datasetId, rowId } = input;
  return gridChange(api.showcaseDatasets.restoreRow, { params: { id: datasetId, rowId } }, { rowId });
}

/** A change of every row a filter and search match, for a command route. */
export interface ShowcaseRowsChangeMatchingInput {
  readonly datasetId: string;
  /** The filter and search of the rows to change: the table's own, for "all matching". */
  readonly match: GridMatch;
  readonly changes: Readonly<Record<string, ShowcaseNewValue>>;
  /** The rows the person confirmed and how many: the API refuses the change as a conflict if it finds another number. */
  readonly confirmed?: ShowcaseRowsChange["confirmed"];
}

/**
 * The change of every matching row of a dataset ("all matching", not only the page), for `createGridCommandAdapter`'s
 * route. It is about no one row, so a refusal names none. The API keeps the change in memory until it restarts.
 */
export function showcaseRowsChangeMatching(api: Api, input: ShowcaseRowsChangeMatchingInput): GridChange {
  const { datasetId, match, changes, confirmed } = input;
  return gridChange(
    api.showcaseDatasets.changeMatching,
    { params: { id: datasetId }, body: { match, changes: { ...changes }, ...(confirmed === undefined ? {} : { confirmed }) } },
    null,
  );
}

/** A booking of a visit plan's visits, for a command route. */
export interface ShowcaseVisitsBookInput {
  readonly datasetId: string;
  /** The sites: picked ones, or every matching one but the excluded, at the count the person confirmed. */
  readonly target: ShowcaseVisitTarget;
  /** Told the visits the API booked, once it has, so an Undo can release them. */
  readonly onBooked: (booked: ShowcaseVisitsBooked) => void;
}

/**
 * The booking of every visit still to book on a target's sites (`POST /showcase-datasets/:id/visits/book`), for
 * `createGridCommandAdapter`'s route. The API works each site's coverage and counts out again; a count that no longer
 * matches "all matching" is a conflict. It is about no one row, so a refusal names none.
 */
export function showcaseVisitsBook(api: Api, input: ShowcaseVisitsBookInput): GridChange {
  const { datasetId, target, onBooked } = input;
  const calls = api.showcaseDatasets.bookVisits;
  return {
    target: null,
    send: async (queryClient: QueryClient, toast: boolean): Promise<null> => {
      const observer = new MutationObserver(queryClient, calls.mutationOptions({ toast }));
      onBooked(await observer.mutate({ params: { id: datasetId }, body: { target } }));
      return null;
    },
  };
}

/** A tick of a job queue, for a command route. */
export interface ShowcaseJobsAdvanceInput {
  readonly datasetId: string;
  /** Told the jobs the tick changed, once it has: none says the queue has nothing left to run. */
  readonly onAdvanced: (advanced: ShowcaseJobsAdvanced) => void;
}

/**
 * One tick of a job queue (`POST /showcase-datasets/:id/jobs/advance`), for a command route: the API moves each running
 * job on and starts the next queued one. It is about no one row, so a refusal names none.
 */
export function showcaseJobsAdvance(api: Api, input: ShowcaseJobsAdvanceInput): GridChange {
  const { datasetId, onAdvanced } = input;
  const calls = api.showcaseDatasets.advanceJobs;
  return {
    target: null,
    send: async (queryClient: QueryClient, toast: boolean): Promise<null> => {
      const observer = new MutationObserver(queryClient, calls.mutationOptions({ toast }));
      onAdvanced(await observer.mutate({ params: { id: datasetId } }));
      return null;
    },
  };
}

/** A retry of a failed job, for a command route. */
export interface ShowcaseJobRetryInput {
  readonly datasetId: string;
  readonly rowId: string;
}

/** The retry of a failed job (`POST /showcase-datasets/:id/jobs/:rowId/retry`), for a command route; a refusal is on its row. */
export function showcaseJobRetry(api: Api, input: ShowcaseJobRetryInput): GridChange {
  const { datasetId, rowId } = input;
  return gridChange(api.showcaseDatasets.retryJob, { params: { id: datasetId, rowId } }, { rowId });
}

/** A release of booked visits (a booking's Undo), for a command route. */
export interface ShowcaseVisitsReleaseInput {
  readonly datasetId: string;
  readonly visits: readonly ShowcaseVisit[];
}

/** The release of booked visits (`POST /showcase-datasets/:id/visits/release`), for a command route. */
export function showcaseVisitsRelease(api: Api, input: ShowcaseVisitsReleaseInput): GridChange {
  const { datasetId, visits } = input;
  return gridChange(api.showcaseDatasets.releaseVisits, { params: { id: datasetId }, body: { visits: [...visits] } }, null);
}

/**
 * What a source whose rows keep their order may ask: no sort, filter or search, as a sheet whose formulas name cells
 * by position needs; the server pages the rows and counts them.
 */
export const FIXED_ORDER_GRID_CAPABILITIES: GridQueryCapabilities = {
  ...SERVER_GRID_CAPABILITIES,
  sorting: false,
  filtering: false,
  search: false,
};

/**
 * The source of a Spreadsheet over one sheet of a dataset's workbook (#51, D22): a row per sheet row, in the sheet's
 * order, each column's cell as typed (a formula as its `=` text), read by `rowSchema`, which may join the row to more.
 * The sheet's formulas name cells by position, so it is never sorted, filtered or searched.
 */
export function showcaseWorkbookSheetSource<TRow>(
  datasetId: string,
  sheetId: string,
  rowSchema: ShowcaseRowParser<TRow>,
): GridQuerySource<GridPage<ShowcaseRow>, TRow> {
  const parsed = new WeakMap<GridPage<ShowcaseRow>, GridPage<TRow>>();
  return {
    capabilities: FIXED_ORDER_GRID_CAPABILITIES,
    read: (api: Api, query: GridTreeQuery, read: GridReadOptions): GridReadQuery<GridPage<ShowcaseRow>> =>
      api.showcaseDatasets.workbookSheet.queryOptions(
        { params: { id: datasetId, sheetId }, body: { ...query, sorting: [], filter: null, search: "" } },
        read,
      ),
    page: (output: GridPage<ShowcaseRow>): GridPage<TRow> => {
      const held = parsed.get(output);
      if (held !== undefined) return held;
      const page: GridPage<TRow> = { ...output, rows: output.rows.map((row: ShowcaseRow): TRow => rowSchema.parse(row)) };
      parsed.set(output, page);
      return page;
    },
  };
}

/** The cells one save of a workbook's sheet sets, for a command route. */
export interface ShowcaseCellsChangeInput {
  readonly datasetId: string;
  readonly sheetId: string;
  readonly changes: readonly ShowcaseCellChange[];
}

/**
 * The cells of one save of a workbook's sheet (`PATCH /showcase-datasets/:id/workbook/:sheetId/cells`), all or none,
 * for a command route: a refusal of one cell is shown on it. The API keeps them until it restarts.
 */
export function showcaseCellsChange(api: Api, input: ShowcaseCellsChangeInput): GridChange {
  const { datasetId, sheetId, changes } = input;
  const [only, ...more] = changes;
  const target = only === undefined || more.length > 0 ? null : { rowId: only.rowId, columnId: only.columnId };
  return gridChange(
    api.showcaseDatasets.changeCells,
    { params: { id: datasetId, sheetId }, body: { changes: changes.map((change): ShowcaseCellChange => ({ ...change })) } },
    target,
  );
}
