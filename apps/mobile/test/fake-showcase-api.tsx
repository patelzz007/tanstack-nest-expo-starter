// The showcase's API in the phone's tests (#51): the showcase's tables read every page from `/showcase-datasets/:id`,
// which sorts, filters and searches on the server, so a test checks what a table asks for and shows what comes back.
// The fake stands behind `fetch`, as the API would: the app's real adapters, cache and cancellation run unchanged.
//
// By default it answers with the API's own stored rows (`apps/api/.../data/<id>.json`), in their stored order, cut to
// the page asked for: it never sorts, filters or searches (that meaning is the API's, and the API's tests hold it). A
// `PATCH` of a row changes the fake's own copy, so a table that reads again shows the change; so do an added row, a
// removal and a move (which puts the row at its new place in the stored order). The footers' figures are the grid
// engine's (@repo/grid-engine), the API's own executor, over the fake's rows. A test that needs another answer gives its
// own `answer`.

import * as fs from "node:fs";
import * as path from "node:path";

import {
  GridAnalyticsRequestSchema,
  type GridPage,
  type GridQuery,
  GridQuerySchema,
  gridContract,
  type ShowcaseField,
  ShowcaseFieldSchema,
  type ShowcaseNewValue,
  type ShowcaseRow,
  ShowcaseRowAddSchema,
  ShowcaseRowChangeSchema,
  ShowcaseRowMoveSchema,
  ShowcaseRowSchema,
} from "@repo/contracts";
import { analyseRows, recordCatalog } from "@repo/grid-engine";
import { type ApiClient, ApiProvider, createApiClient } from "@repo/query";
import * as React from "react";
import { z } from "zod";

import { FakeApi, failure, type ReceivedCall, success } from "../../../packages/query/test/fake-api";

/** One grid query a table sent, with the dataset it named. */
export interface AskedQuery {
  readonly datasetId: string;
  readonly query: GridQuery;
}

/**
 * Answers one query of a dataset, given the fake's rows of it (`undefined` for a dataset the API does not hold): the
 * page to send, or `null` for a 404.
 */
export type ShowcaseAnswer = (asked: AskedQuery, rows: readonly ShowcaseRow[] | undefined) => GridPage<ShowcaseRow> | null;

const DATA_FOLDER = path.resolve(__dirname, "../../api/src/contexts/showcase-datasets/data");
const StoredFileSchema = z.object({
  rowId: z.string(),
  fields: z.array(ShowcaseFieldSchema),
  variants: z.array(z.object({ id: z.string(), size: z.number() })),
  rows: z.array(ShowcaseRowSchema),
});

/** What the fake knows of a dataset beside its rows: its allow-list and id field. */
interface StoredShape {
  readonly rowId: string;
  readonly fields: readonly ShowcaseField[];
}

/** Every stored file, read once. */
const FILES = fs
  .readdirSync(DATA_FOLDER)
  .filter((name: string): boolean => name.endsWith(".json"))
  .map((name: string) => StoredFileSchema.parse(JSON.parse(fs.readFileSync(path.join(DATA_FOLDER, name), "utf8"))));

/** The stored rows of every dataset and variant. */
const STORED: ReadonlyMap<string, readonly ShowcaseRow[]> = new Map(
  FILES.flatMap((file): [string, readonly ShowcaseRow[]][] =>
    file.variants.map((variant): [string, readonly ShowcaseRow[]] => [variant.id, file.rows.slice(0, variant.size)]),
  ),
);

/** The shape of every dataset and variant. */
const SHAPES: ReadonlyMap<string, StoredShape> = new Map(
  FILES.flatMap((file): [string, StoredShape][] =>
    file.variants.map((variant): [string, StoredShape] => [variant.id, { rowId: file.rowId, fields: file.fields }]),
  ),
);

/** The stored rows of a dataset, or `undefined` for one the API does not hold. */
export function storedRows(datasetId: string): readonly ShowcaseRow[] | undefined {
  return STORED.get(datasetId);
}

/** The page a query asks for of `rows`, in their order: an offset page, or a cursor that is the next row's position. */
export function pageOf(rows: readonly ShowcaseRow[], query: GridQuery): GridPage<ShowcaseRow> {
  const { pagination } = query;
  const start = pagination.kind === "offset" ? pagination.pageIndex * pagination.pageSize : Number(pagination.cursor ?? "0");
  const end = start + pagination.pageSize;
  const nextCursor = pagination.kind === "cursor" && end < rows.length ? String(end) : null;
  return { rows: rows.slice(start, end), total: rows.length, nextCursor };
}

/** The default answer: the fake's rows, in their stored order, one page of them. */
export const STORED_ROWS: ShowcaseAnswer = (
  { query }: AskedQuery,
  rows: readonly ShowcaseRow[] | undefined,
): GridPage<ShowcaseRow> | null => (rows === undefined ? null : pageOf(rows, query));

const PAGE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)$/u;
const FACETS_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/facets$/u;
const EXPORT_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/export$/u;
const ANALYTICS_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/analytics$/u;
const ROWS_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/rows$/u;
const ROW_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/rows\/([^/]+)$/u;
const MOVE_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/rows\/([^/]+)\/move$/u;

/** What the fake's CSV export answers. */
export const FAKE_CSV = "id\r\n1";

/** A fake API's record of what the showcase asked. */
export interface ShowcaseApiRecord {
  readonly asked: AskedQuery[];
  /** Each row change, as `<dataset>/<row>` with its body. */
  readonly changes: { readonly path: string; readonly body: ReceivedCall["body"] }[];
  /** Each added row, removal and move, as `<method> <path>` with its body. */
  readonly writes: { readonly call: string; readonly body: ReceivedCall["body"] }[];
  /** Each CSV export's body. */
  readonly exports: ReceivedCall["body"][];
}

/** The fake's own rows: each dataset's stored rows, as the PATCHes so far changed them. */
type LiveRows = Map<string, readonly ShowcaseRow[]>;

/** Sets `changes` on the row `rowId` of `datasetId`. */
function applyChange(
  live: LiveRows,
  datasetId: string,
  rowId: string,
  changes: Readonly<Record<string, ShowcaseNewValue>>,
): void {
  const rows = live.get(datasetId) ?? [];
  live.set(
    datasetId,
    rows.map((row: ShowcaseRow): ShowcaseRow => (String(row.id) === rowId ? { ...row, ...changes } : row)),
  );
}

/** The rows of `datasetId` with `rowId` taken out and put back before `beforeRowId` (last for `null`). */
function moveRow(live: LiveRows, datasetId: string, rowId: string, beforeRowId: string | null): void {
  const rows = live.get(datasetId) ?? [];
  const moved = rows.find((row: ShowcaseRow): boolean => String(row.id) === rowId);
  const others = rows.filter((row: ShowcaseRow): boolean => String(row.id) !== rowId);
  const at = others.findIndex((row: ShowcaseRow): boolean => String(row.id) === beforeRowId);
  const place = at === -1 ? others.length : at;
  live.set(datasetId, moved === undefined ? rows : [...others.slice(0, place), moved, ...others.slice(place)]);
}

/** The writes of the showcase's rows the fake answers: an added row, a removal and a move. */
function handleWrite(
  call: ReceivedCall,
  behaviour: ShowcaseApiBehaviour,
  record: ShowcaseApiRecord,
  live: LiveRows,
): Response | null {
  const isWrite =
    ROWS_PATH.test(call.path) || MOVE_PATH.test(call.path) || (call.method === "DELETE" && ROW_PATH.test(call.path));
  if (isWrite && call.method !== "PATCH" && behaviour.refuseWrites) {
    record.writes.push({ call: `${call.method} ${call.path}`, body: call.body });
    return failure("VALIDATION_FAILED", "The server refused this row", {});
  }
  const added = ROWS_PATH.exec(call.path)?.at(1);
  if (call.method === "POST" && added !== undefined) {
    record.writes.push({ call: `POST ${call.path}`, body: call.body });
    const rows = live.get(added) ?? [];
    const rowId = `added-${String(rows.length + 1)}`;
    live.set(added, [...rows, { ...ShowcaseRowAddSchema.parse(call.body).values, id: rowId }]);
    return success(gridContract.showcaseDatasets.addRow, { rowId, version: 1 });
  }
  const move = MOVE_PATH.exec(call.path);
  const movedIn = move?.at(1);
  const moved = move?.at(2);
  if (call.method === "POST" && movedIn !== undefined && moved !== undefined) {
    record.writes.push({ call: `POST ${call.path}`, body: call.body });
    const rowId = decodeURIComponent(moved);
    moveRow(live, movedIn, rowId, ShowcaseRowMoveSchema.parse(call.body).beforeRowId);
    return success(gridContract.showcaseDatasets.moveRow, { rowId, version: 2 });
  }
  const row = ROW_PATH.exec(call.path);
  const removedFrom = row?.at(1);
  const removed = row?.at(2);
  if (call.method === "DELETE" && removedFrom !== undefined && removed !== undefined) {
    record.writes.push({ call: `DELETE ${call.path}`, body: call.body });
    const rowId = decodeURIComponent(removed);
    live.set(
      removedFrom,
      (live.get(removedFrom) ?? []).filter((held: ShowcaseRow): boolean => String(held.id) !== rowId),
    );
    return success(gridContract.showcaseDatasets.removeRow, { rowId });
  }
  return null;
}

/** How the fake answers: each page query, and whether it refuses every row change. */
export interface ShowcaseApiBehaviour {
  readonly answer: ShowcaseAnswer;
  /** Every PATCH is refused, as the API refuses a field that cannot be changed. */
  readonly refuseChanges: boolean;
  /** Every added row, removal and move is refused. */
  readonly refuseWrites: boolean;
}

/** Answers one call of the showcase's endpoints. */
function handle(call: ReceivedCall, behaviour: ShowcaseApiBehaviour, record: ShowcaseApiRecord, live: LiveRows): Response {
  const { answer } = behaviour;
  const page = PAGE_PATH.exec(call.path)?.at(1);
  if (call.method === "QUERY" && page !== undefined) {
    const query = GridQuerySchema.parse(call.body);
    record.asked.push({ datasetId: page, query });
    const answered = answer({ datasetId: page, query }, live.get(page));
    return answered === null
      ? failure("NOT_FOUND", "This dataset does not exist")
      : success(gridContract.showcaseDatasets.page, answered);
  }
  if (call.method === "QUERY" && FACETS_PATH.test(call.path)) {
    return success(gridContract.showcaseDatasets.facets, { facets: [] });
  }
  const analysed = ANALYTICS_PATH.exec(call.path)?.at(1);
  const shape = analysed === undefined ? undefined : SHAPES.get(analysed);
  if (call.method === "QUERY" && analysed !== undefined && shape !== undefined) {
    const request = GridAnalyticsRequestSchema.parse(call.body);
    const rows = live.get(analysed) ?? [];
    return success(gridContract.showcaseDatasets.analytics, analyseRows(rows, recordCatalog(shape.fields, shape.rowId), request));
  }
  if (call.method === "QUERY" && EXPORT_PATH.test(call.path)) {
    record.exports.push(call.body);
    return new Response(FAKE_CSV, { headers: { "content-type": "text/csv" } });
  }
  const written = handleWrite(call, behaviour, record, live);
  if (written !== null) return written;
  const row = ROW_PATH.exec(call.path);
  const datasetId = row?.at(1);
  const rowId = row?.at(2);
  if (call.method === "PATCH" && datasetId !== undefined && rowId !== undefined) {
    const id = decodeURIComponent(rowId);
    record.changes.push({ path: `${datasetId}/${id}`, body: call.body });
    if (behaviour.refuseChanges) {
      return failure("VALIDATION_FAILED", "Some fields are not valid", { "changes.status": ["This field cannot be changed"] });
    }
    applyChange(live, datasetId, id, ShowcaseRowChangeSchema.parse(call.body).changes);
    return success(gridContract.showcaseDatasets.changeRow, { rowId: id, version: 2 });
  }
  return failure("NOT_FOUND", `No fake for ${call.method} ${call.path}`);
}

/** A client over a fake showcase API that answers each page query with `answer`, and refuses changes if told to. */
export function fakeShowcaseClient(
  answer: ShowcaseAnswer = STORED_ROWS,
  refuseChanges = false,
  refuseWrites = false,
): { client: ApiClient; record: ShowcaseApiRecord } {
  const record: ShowcaseApiRecord = { asked: [], changes: [], exports: [], writes: [] };
  const live: LiveRows = new Map(STORED);
  const behaviour: ShowcaseApiBehaviour = { answer, refuseChanges, refuseWrites };
  const api = new FakeApi((call: ReceivedCall): Response => handle(call, behaviour, record, live));
  const client = createApiClient({ baseUrl: "https://api.test", fetch: api.fetch, onChangeFailed: (): void => undefined });
  return { client, record };
}

/** The API provider the app's root gives every screen, over a fake showcase API made once per mount. */
export function ShowcaseApiProvider(props: {
  readonly answer?: ShowcaseAnswer | undefined;
  readonly record?: ((record: ShowcaseApiRecord) => void) | undefined;
  readonly refuseChanges?: boolean | undefined;
  readonly refuseWrites?: boolean | undefined;
  readonly children: React.ReactNode;
}): React.ReactElement {
  const { answer, record, refuseChanges, refuseWrites, children } = props;
  const [client] = React.useState((): ApiClient => {
    const made = fakeShowcaseClient(answer, refuseChanges, refuseWrites);
    record?.(made.record);
    return made.client;
  });
  return <ApiProvider client={client}>{children}</ApiProvider>;
}
