// The showcase's API in the phone's tests (#51): the showcase's tables read every page from `/showcase-datasets/:id`,
// which sorts, filters and searches on the server, so a test checks what a table asks for and shows what comes back.
// The fake stands behind `fetch`, as the API would: the app's real adapters, cache and cancellation run unchanged.
//
// By default it answers with the API's own stored rows (`apps/api/.../data/<id>.json`), in their stored order, cut to
// the page asked for: it never sorts, filters or searches (that meaning is the API's, and the API's tests hold it). A
// `PATCH` of a row changes the fake's own copy, so a table that reads again shows the change. A test that needs
// another answer gives its own `answer`.

import * as fs from "node:fs";
import * as path from "node:path";

import {
  type GridPage,
  type GridQuery,
  GridQuerySchema,
  gridContract,
  type ShowcaseCellValue,
  type ShowcaseRow,
  ShowcaseRowChangeSchema,
  ShowcaseRowSchema,
} from "@repo/contracts";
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
  variants: z.array(z.object({ id: z.string(), size: z.number() })),
  rows: z.array(ShowcaseRowSchema),
});

/** The stored rows of every dataset and variant, read once. */
const STORED: ReadonlyMap<string, readonly ShowcaseRow[]> = new Map(
  fs
    .readdirSync(DATA_FOLDER)
    .filter((name: string): boolean => name.endsWith(".json"))
    .flatMap((name: string): [string, readonly ShowcaseRow[]][] => {
      const file = StoredFileSchema.parse(JSON.parse(fs.readFileSync(path.join(DATA_FOLDER, name), "utf8")));
      return file.variants.map((variant): [string, readonly ShowcaseRow[]] => [variant.id, file.rows.slice(0, variant.size)]);
    }),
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
const ROW_PATH = /^\/showcase-datasets\/([a-z0-9-]+)\/rows\/([^/]+)$/u;

/** What the fake's CSV export answers. */
export const FAKE_CSV = "id\r\n1";

/** A fake API's record of what the showcase asked. */
export interface ShowcaseApiRecord {
  readonly asked: AskedQuery[];
  /** Each row change, as `<dataset>/<row>` with its body. */
  readonly changes: { readonly path: string; readonly body: ReceivedCall["body"] }[];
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
  changes: Readonly<Record<string, ShowcaseCellValue>>,
): void {
  const rows = live.get(datasetId) ?? [];
  live.set(
    datasetId,
    rows.map((row: ShowcaseRow): ShowcaseRow => (String(row.id) === rowId ? { ...row, ...changes } : row)),
  );
}

/** How the fake answers: each page query, and whether it refuses every row change. */
export interface ShowcaseApiBehaviour {
  readonly answer: ShowcaseAnswer;
  /** Every PATCH is refused, as the API refuses a field that cannot be changed. */
  readonly refuseChanges: boolean;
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
  if (call.method === "QUERY" && EXPORT_PATH.test(call.path)) {
    record.exports.push(call.body);
    return new Response(FAKE_CSV, { headers: { "content-type": "text/csv" } });
  }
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
): { client: ApiClient; record: ShowcaseApiRecord } {
  const record: ShowcaseApiRecord = { asked: [], changes: [], exports: [] };
  const live: LiveRows = new Map(STORED);
  const behaviour: ShowcaseApiBehaviour = { answer, refuseChanges };
  const api = new FakeApi((call: ReceivedCall): Response => handle(call, behaviour, record, live));
  const client = createApiClient({ baseUrl: "https://api.test", fetch: api.fetch, onChangeFailed: (): void => undefined });
  return { client, record };
}

/** The API provider the app's root gives every screen, over a fake showcase API made once per mount. */
export function ShowcaseApiProvider(props: {
  readonly answer?: ShowcaseAnswer | undefined;
  readonly record?: ((record: ShowcaseApiRecord) => void) | undefined;
  readonly refuseChanges?: boolean | undefined;
  readonly children: React.ReactNode;
}): React.ReactElement {
  const { answer, record, refuseChanges, children } = props;
  const [client] = React.useState((): ApiClient => {
    const made = fakeShowcaseClient(answer, refuseChanges);
    record?.(made.record);
    return made.client;
  });
  return <ApiProvider client={client}>{children}</ApiProvider>;
}
