// The showcase's API in its tests (#51): the showcase's tables read every page from `/showcase-datasets/:id`, which
// sorts, filters and searches on the server, so a test checks what a table asks for and shows what comes back. The
// fake stands behind `fetch`, as the API would: the table's real adapter, cache and cancellation run unchanged. What
// each call answers is the test's to say; the API's own tests check that it sorts, filters and searches rightly.

import {
  type GridAnalyticsRequest,
  GridAnalyticsRequestSchema,
  type GridAnalyticsResult,
  GRID_EXPORT_MEDIA_TYPES,
  type GridFileExportRequest,
  GridFileExportRequestSchema,
  type GridFacetRequest,
  GridFacetRequestSchema,
  type GridFacets,
  type GridPage,
  type GridTreeQuery,
  GridTreeQuerySchema,
  gridContract,
  ShowcaseCellsChangeSchema,
  type ShowcaseCellChange,
  type ShowcaseDatasetMeta,
  type ShowcaseImportPreview,
  type ShowcaseImportPreviewRequest,
  ShowcaseImportPreviewRequestSchema,
  type ShowcaseJobsAdvanced,
  type ShowcaseRow,
  type ShowcaseRowAdd,
  ShowcaseRowAddSchema,
  type ShowcaseRowChange,
  ShowcaseRowChangeSchema,
  type ShowcaseRowsChange,
  type ShowcaseRowsChanged,
  ShowcaseRowsChangeSchema,
  type ShowcaseRowVersion,
  type ShowcaseRowCopy,
  ShowcaseRowCopySchema,
  type ShowcaseRowMove,
  ShowcaseRowMoveSchema,
  type ShowcaseSloWhatIf,
  ShowcaseSloWhatIfSchema,
  type ShowcaseVisitBooking,
  ShowcaseVisitBookingSchema,
  type ShowcaseVisitRelease,
  ShowcaseVisitReleaseSchema,
  type ShowcaseVisitsBooked,
  type ShowcaseVisitsReleased,
} from "@repo/contracts";
import { type AdminClient, AdminApiProvider, createAdminClient } from "@repo/query/admin";
import { TooltipProvider } from "@repo/ui/components/tooltip";
import * as React from "react";

import { FakeApi, failure, type ReceivedCall, success } from "../../../../packages/query/test/fake-api";
import { FakeWorkbooks } from "./workbook-fake";

const { showcaseDatasets } = gridContract;

/** One grid query a table sent, with the dataset it named. */
export interface AskedQuery {
  readonly datasetId: string;
  readonly query: GridTreeQuery;
  /** The SLO what-if in the address, when there is one (#51, D4). */
  readonly whatIf?: ShowcaseSloWhatIf;
}

/** One facet request, with the dataset it named. */
export interface AskedFacets {
  readonly datasetId: string;
  readonly request: GridFacetRequest;
}

/** One analytics request (a grouped view's or a pivot's), with the dataset it named. */
export interface AskedAnalytics {
  readonly datasetId: string;
  readonly request: GridAnalyticsRequest;
  /** The SLO what-if in the address, when there is one (#51, D4). */
  readonly whatIf?: ShowcaseSloWhatIf;
}

/** One row change, with the dataset and row it named. */
export interface AskedChange {
  readonly datasetId: string;
  readonly rowId: string;
  readonly change: ShowcaseRowChange;
}

/** One row to add, with the dataset it named. */
export interface AskedAdd {
  readonly datasetId: string;
  readonly add: ShowcaseRowAdd;
}

/** One row to remove, with the dataset, the row and the version it named (`null` when none). */
export interface AskedRemove {
  readonly datasetId: string;
  readonly rowId: string;
  readonly version: number | null;
}

/** One change of all matching rows, with the dataset it named. */
export interface AskedChangeMatching {
  readonly datasetId: string;
  readonly change: ShowcaseRowsChange;
}

/** Answers one query of a dataset: the page to send, or `null` for a dataset the test does not know (a 404). */
/** A move of one row in a dataset's manual order. */
export interface AskedMove {
  readonly datasetId: string;
  readonly rowId: string;
  readonly move: ShowcaseRowMove;
}

export type ShowcaseAnswer = (asked: AskedQuery) => GridPage<ShowcaseRow> | null;

/** A refusal of a write with the reasons by field, as `body.changes.<field>` is named in the API's answer. */
export class RefusedFields {
  /** @param refused The reason of each field refused, by its name. */
  public constructor(public readonly refused: Readonly<Record<string, string>>) {}
}

/** The HTTP answer of a refusal by field. */
function refusedAnswer({ refused }: RefusedFields): Response {
  const fieldErrors = Object.fromEntries(
    Object.entries(refused).map(([field, reason]): [string, string[]] => [`body.changes.${field}`, [reason]]),
  );
  return failure("VALIDATION_FAILED", "The change is not valid", fieldErrors);
}

/** What the fake answers besides pages. Each is optional: without it, the call is a 404. */
export interface ShowcaseAnswers {
  readonly facets?: (asked: AskedFacets) => GridFacets;
  readonly meta?: (datasetId: string) => ShowcaseDatasetMeta | null;
  /** The groups, totals or pivot of a dataset, as the API computes them. */
  readonly analytics?: (asked: AskedAnalytics) => GridAnalyticsResult<ShowcaseRow>;
  /**
   * The file of every row an export request matches, as text: CSV, whatever the format asked for, which the answer
   * names by its media type.
   */
  readonly export?: (asked: { readonly datasetId: string; readonly request: GridFileExportRequest }) => string;
  /**
   * How a change ends: its new version, the HTTP refusal to send (`"CONFLICT"`, `"VALIDATION_FAILED"`), or a refusal
   * with the reason on each field, as the API refuses a row that breaks a domain rule.
   */
  readonly change?: (asked: AskedChange) => ShowcaseRowVersion | RefusedFields | "CONFLICT" | "VALIDATION_FAILED";
  /** How an added row ends: its id and version, or a refusal. */
  readonly add?: (asked: AskedAdd) => ShowcaseRowVersion | "VALIDATION_FAILED";
  /** How a removal ends: removed, or a conflict. */
  readonly remove?: (asked: AskedRemove) => "removed" | "CONFLICT";
  /** How a change of all matching rows ends: how many changed, a refusal, or a conflict (the rows confirmed are not). */
  readonly changeMatching?: (asked: AskedChangeMatching) => ShowcaseRowsChanged | "VALIDATION_FAILED" | "CONFLICT";
  /** How a copy of a row ends: the copy's id and version, or a 404 for a row the test does not hold. */
  readonly copy?: (asked: {
    readonly datasetId: string;
    readonly rowId: string;
    readonly changes: ShowcaseRowCopy["changes"];
    readonly afterRowId?: ShowcaseRowCopy["afterRowId"];
  }) => ShowcaseRowVersion | "NOT_FOUND";
  /** How a restore of a removed row ends: its id and version, or a 404. */
  readonly restore?: (asked: { readonly datasetId: string; readonly rowId: string }) => ShowcaseRowVersion | "NOT_FOUND";
  /** How a move of a row in a manual order ends: the moved row's version, or a refusal. */
  readonly move?: (asked: AskedMove) => ShowcaseRowVersion | "CONFLICT" | "VALIDATION_FAILED";
  /** How a booking of a visit plan's visits ends: the visits booked, or a conflict of the count confirmed. */
  readonly bookVisits?: (asked: {
    readonly datasetId: string;
    readonly booking: ShowcaseVisitBooking;
  }) => ShowcaseVisitsBooked | "CONFLICT";
  /** How a release of booked visits ends. */
  readonly releaseVisits?: (asked: {
    readonly datasetId: string;
    readonly release: ShowcaseVisitRelease;
  }) => ShowcaseVisitsReleased;
  /** The preview of pasted lines for a dataset (#51, D21). */
  readonly importPreview?: (asked: {
    readonly datasetId: string;
    readonly request: ShowcaseImportPreviewRequest;
  }) => ShowcaseImportPreview;
  /** How a tick of a job queue ends: the jobs it changed. */
  readonly advanceJobs?: (asked: { readonly datasetId: string }) => ShowcaseJobsAdvanced;
  /** How a retry of a job ends: its version, or a refusal of a job that has not failed. */
  readonly retryJob?: (asked: { readonly datasetId: string; readonly rowId: string }) => ShowcaseRowVersion | "VALIDATION_FAILED";
}

/** What a test that does not say answers: no rows, so an example renders its empty table. */
export const NO_ROWS: ShowcaseAnswer = (): GridPage<ShowcaseRow> => ({ rows: [], total: 0, nextCursor: null });

/** Everything a test heard from the tables. */
export interface ShowcaseCalls {
  readonly asked: AskedQuery[];
  readonly facets: AskedFacets[];
  /** The analytics requests: a grouped or pivot example asks for these rather than pages. */
  readonly analyses: AskedAnalytics[];
  readonly changes: AskedChange[];
  /** The saves of a workbook's sheet (#51, D22). */
  readonly cells: AskedCells[];
}

/** One save of a workbook's sheet, with the dataset and the sheet it named. */
export interface AskedCells {
  readonly datasetId: string;
  readonly sheetId: string;
  readonly changes: readonly ShowcaseCellChange[];
}

const PAGE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)$/u;
const FACETS_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/facets$/u;
const ANALYTICS_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/analytics$/u;
const ROW_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/rows\/([^/]+)$/u;
const ROWS_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/rows$/u;
const EXPORT_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/export$/u;
const COPY_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/rows\/([^/]+)\/(copy|restore)$/u;
const MOVE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/rows\/([^/]+)\/move$/u;
const BOOK_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/visits\/book$/u;
const RELEASE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/visits\/release$/u;
const ADVANCE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/jobs\/advance$/u;
const RETRY_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/jobs\/([^/]+)\/retry$/u;
const IMPORT_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/import\/preview$/u;
const SHEET_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/workbook\/([^/]+)$/u;
const CELLS_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/workbook\/([^/]+)\/cells$/u;

/** The answer to a call the fake was not told about. */
const unknown = (call: ReceivedCall): Response => failure("NOT_FOUND", `No fake for ${call.method} ${call.path}`);

/** The SLO what-if of an address's query string, as the API reads it, or nothing when it has none. */
function whatIfOf(search: string): { readonly whatIf?: ShowcaseSloWhatIf } {
  return search === "" ? {} : { whatIf: ShowcaseSloWhatIfSchema.parse(Object.fromEntries(new URLSearchParams(search))) };
}

/** A client over a fake API that answers with `answer` and `answers`, and records what it heard in `calls`. */
function fakeClient(answer: ShowcaseAnswer, answers: ShowcaseAnswers, calls: ShowcaseCalls): AdminClient {
  const workbooks = new FakeWorkbooks((datasetId: string): ShowcaseDatasetMeta | null => answers.meta?.(datasetId) ?? null);
  const api = new FakeApi((call: ReceivedCall): Response => {
    const [path = "", search = ""] = call.path.split("?");
    const page = PAGE_PATH.exec(path)?.at(1);
    const facets = FACETS_PATH.exec(call.path)?.at(1);
    const analytics = ANALYTICS_PATH.exec(path)?.at(1);
    const row = ROW_PATH.exec(call.path);
    if (call.method === "QUERY" && page !== undefined) {
      const asked = { datasetId: page, query: GridTreeQuerySchema.parse(call.body), ...whatIfOf(search) };
      calls.asked.push(asked);
      const answered = answer(asked);
      return answered === null ? failure("NOT_FOUND", "This dataset does not exist") : success(showcaseDatasets.page, answered);
    }
    if (call.method === "GET" && page !== undefined) {
      const meta = workbooks.meta(page);
      return meta === null ? unknown(call) : success(showcaseDatasets.meta, meta);
    }
    if (call.method === "QUERY" && facets !== undefined && answers.facets !== undefined) {
      const asked = { datasetId: facets, request: GridFacetRequestSchema.parse(call.body) };
      calls.facets.push(asked);
      return success(showcaseDatasets.facets, answers.facets(asked));
    }
    if (call.method === "QUERY" && analytics !== undefined && answers.analytics !== undefined) {
      const asked = { datasetId: analytics, request: GridAnalyticsRequestSchema.parse(call.body), ...whatIfOf(search) };
      calls.analyses.push(asked);
      return success(showcaseDatasets.analytics, answers.analytics(asked));
    }
    const exported = EXPORT_PATH.exec(call.path)?.at(1);
    if (call.method === "QUERY" && exported !== undefined && answers.export !== undefined) {
      const request = GridFileExportRequestSchema.parse(call.body);
      const text = answers.export({ datasetId: exported, request });
      return new Response(text, { headers: { "content-type": GRID_EXPORT_MEDIA_TYPES[request.format] } });
    }
    const [, datasetId, rowId] = row ?? [];
    if (call.method === "PATCH" && datasetId !== undefined && rowId !== undefined && answers.change !== undefined) {
      const asked = { datasetId, rowId: decodeURIComponent(rowId), change: ShowcaseRowChangeSchema.parse(call.body) };
      calls.changes.push(asked);
      const ended = answers.change(asked);
      if (ended === "CONFLICT") return failure("CONFLICT", "This row changed since it was read");
      if (ended === "VALIDATION_FAILED") return failure("VALIDATION_FAILED", "The change is not valid");
      return ended instanceof RefusedFields ? refusedAnswer(ended) : success(showcaseDatasets.changeRow, ended);
    }
    return workbookAnswer(call, workbooks, calls) ?? writeAnswer(call, answers);
  });
  return createAdminClient({ baseUrl: "https://api.test", fetch: api.fetch, onChangeFailed: (): void => undefined });
}

/** The answer to an added row, a removal or a change of all matching rows, when the test gives one; else a 404. */
function writeAnswer(call: ReceivedCall, answers: ShowcaseAnswers): Response {
  const [path = "", search = ""] = call.path.split("?");
  const rows = ROWS_PATH.exec(path)?.at(1);
  const [, datasetId, rowId] = ROW_PATH.exec(path) ?? [];
  if (call.method === "POST" && rows !== undefined && answers.add !== undefined) {
    const ended = answers.add({ datasetId: rows, add: ShowcaseRowAddSchema.parse(call.body) });
    return ended === "VALIDATION_FAILED"
      ? failure("VALIDATION_FAILED", "The row is not valid")
      : success(showcaseDatasets.addRow, ended);
  }
  if (call.method === "PATCH" && rows !== undefined && answers.changeMatching !== undefined) {
    const change = ShowcaseRowsChangeSchema.parse(call.body);
    const ended = answers.changeMatching({ datasetId: rows, change });
    if (ended === "CONFLICT") {
      return failure(
        "CONFLICT",
        `${String(change.confirmed?.count)} rows were confirmed, but others match now. Check the rows and retry`,
      );
    }
    return ended === "VALIDATION_FAILED"
      ? failure("VALIDATION_FAILED", "The change is not valid")
      : success(showcaseDatasets.changeMatching, ended);
  }
  if (call.method === "DELETE" && datasetId !== undefined && rowId !== undefined && answers.remove !== undefined) {
    const version = new URLSearchParams(search).get("version");
    const removed = decodeURIComponent(rowId);
    const ended = answers.remove({ datasetId, rowId: removed, version: version === null ? null : Number(version) });
    return ended === "CONFLICT"
      ? failure("CONFLICT", "This row changed since it was read")
      : success(showcaseDatasets.removeRow, { rowId: removed });
  }
  return visitAnswer(call, answers);
}

/** The answer to a booking of visits or their release, when the test gives one; else a 404. */
function visitAnswer(call: ReceivedCall, answers: ShowcaseAnswers): Response {
  const [, copied, copiedRow, verb] = COPY_PATH.exec(call.path) ?? [];
  if (call.method === "POST" && copied !== undefined && copiedRow !== undefined) {
    const rowId = decodeURIComponent(copiedRow);
    const ended =
      verb === "copy"
        ? answers.copy?.({ datasetId: copied, rowId, ...ShowcaseRowCopySchema.parse(call.body) })
        : answers.restore?.({ datasetId: copied, rowId });
    if (ended === undefined) return unknown(call);
    return ended === "NOT_FOUND"
      ? failure("NOT_FOUND", "This row does not exist")
      : success(verb === "copy" ? showcaseDatasets.copyRow : showcaseDatasets.restoreRow, ended);
  }
  const [, movedIn, movedRow] = MOVE_PATH.exec(call.path) ?? [];
  if (call.method === "POST" && movedIn !== undefined && movedRow !== undefined && answers.move !== undefined) {
    const move = ShowcaseRowMoveSchema.parse(call.body);
    const ended = answers.move({ datasetId: movedIn, rowId: decodeURIComponent(movedRow), move });
    if (ended === "CONFLICT") return failure("CONFLICT", "This row changed since it was read");
    if (ended === "VALIDATION_FAILED") return failure("VALIDATION_FAILED", "The move is not valid");
    return success(showcaseDatasets.moveRow, ended);
  }
  const booked = BOOK_PATH.exec(call.path)?.at(1);
  const released = RELEASE_PATH.exec(call.path)?.at(1);
  if (call.method === "POST" && booked !== undefined && answers.bookVisits !== undefined) {
    const ended = answers.bookVisits({ datasetId: booked, booking: ShowcaseVisitBookingSchema.parse(call.body) });
    return ended === "CONFLICT"
      ? failure("CONFLICT", "The rows confirmed no longer match")
      : success(showcaseDatasets.bookVisits, ended);
  }
  if (call.method === "POST" && released !== undefined && answers.releaseVisits !== undefined) {
    const release = ShowcaseVisitReleaseSchema.parse(call.body);
    return success(showcaseDatasets.releaseVisits, answers.releaseVisits({ datasetId: released, release }));
  }
  return jobAnswer(call, answers);
}

/** The answer to a tick of a job queue, a job's retry or an import's preview, when the test gives one; else a 404. */
function jobAnswer(call: ReceivedCall, answers: ShowcaseAnswers): Response {
  const advanced = ADVANCE_PATH.exec(call.path)?.at(1);
  if (call.method === "POST" && advanced !== undefined && answers.advanceJobs !== undefined) {
    return success(showcaseDatasets.advanceJobs, answers.advanceJobs({ datasetId: advanced }));
  }
  const [, retriedIn, retriedRow] = RETRY_PATH.exec(call.path) ?? [];
  if (call.method === "POST" && retriedIn !== undefined && retriedRow !== undefined && answers.retryJob !== undefined) {
    const ended = answers.retryJob({ datasetId: retriedIn, rowId: decodeURIComponent(retriedRow) });
    return ended === "VALIDATION_FAILED"
      ? failure("VALIDATION_FAILED", "Only a failed job can be retried")
      : success(showcaseDatasets.retryJob, ended);
  }
  const previewed = IMPORT_PATH.exec(call.path)?.at(1);
  if (call.method === "QUERY" && previewed !== undefined && answers.importPreview !== undefined) {
    const request = ShowcaseImportPreviewRequestSchema.parse(call.body);
    return success(showcaseDatasets.importPreview, answers.importPreview({ datasetId: previewed, request }));
  }
  return unknown(call);
}

/** The answer to a read or a save of a workbook's sheet, as the API gives it; `null` for any other call. */
function workbookAnswer(call: ReceivedCall, workbooks: FakeWorkbooks, calls: ShowcaseCalls): Response | null {
  const [, sheetIn, sheetId] = SHEET_PATH.exec(call.path) ?? [];
  if (call.method === "QUERY" && sheetIn !== undefined && sheetId !== undefined) {
    const page = workbooks.page(sheetIn, decodeURIComponent(sheetId), GridTreeQuerySchema.parse(call.body));
    return page === null ? failure("NOT_FOUND", "This sheet does not exist") : success(showcaseDatasets.workbookSheet, page);
  }
  const [, cellsIn, cellsSheet] = CELLS_PATH.exec(call.path) ?? [];
  if (call.method === "PATCH" && cellsIn !== undefined && cellsSheet !== undefined) {
    const asked = { datasetId: cellsIn, sheetId: decodeURIComponent(cellsSheet), ...ShowcaseCellsChangeSchema.parse(call.body) };
    calls.cells.push(asked);
    const ended = workbooks.change(asked.datasetId, asked.sheetId, asked.changes);
    if (ended === null) return failure("NOT_FOUND", "This sheet does not exist");
    return ended.kind === "rejected"
      ? failure("VALIDATION_FAILED", ended.issue)
      : success(showcaseDatasets.changeCells, { changed: ended.changed });
  }
  return null;
}

/** The providers the app's root gives every example, over a fake API made once per mount. */
export function ShowcaseApiProvider(props: {
  readonly answer: ShowcaseAnswer;
  readonly answers?: ShowcaseAnswers;
  readonly calls?: ShowcaseCalls;
  readonly children: React.ReactNode;
}): React.ReactElement {
  const { answer, answers = {}, calls, children } = props;
  const [client] = React.useState((): AdminClient =>
    fakeClient(answer, answers, calls ?? { asked: [], facets: [], analyses: [], changes: [], cells: [] }),
  );
  return (
    <AdminApiProvider client={client}>
      <TooltipProvider>{children}</TooltipProvider>
    </AdminApiProvider>
  );
}

/** The fake API's record of the calls, and the providers to render under. */
export interface ShowcaseApiFake extends ShowcaseCalls {
  readonly Providers: (props: { readonly children: React.ReactNode }) => React.ReactElement;
}

/** The API of the showcase's datasets, answering each page query with `answer`, and the other calls with `answers`. */
export function fakeShowcaseApi(answer: ShowcaseAnswer, answers: ShowcaseAnswers = {}): ShowcaseApiFake {
  const calls: ShowcaseCalls = { asked: [], facets: [], analyses: [], changes: [], cells: [] };
  /** The providers, over this fake. */
  const Providers = ({ children }: { readonly children: React.ReactNode }): React.ReactElement => (
    <ShowcaseApiProvider answer={answer} answers={answers} calls={calls}>
      {children}
    </ShowcaseApiProvider>
  );
  return { ...calls, Providers };
}
