// The advanced scenarios' tests over the API's own data (#51): each scenario reads its dataset from
// `/showcase-datasets/:id`, so its tests answer from the rows and key figures the API stores
// (apps/api/src/contexts/showcase-datasets/data), read from the file, not imported. The answer is a small, plain
// stand-in for the API's query executor: enough to sort, filter, search, page and count these rows as the API would,
// so a test checks what a table asks for and what it shows. The API's own tests check its executor.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type {
  GridFacetRequest,
  GridFacets,
  GridFilterCondition,
  GridFilterGroup,
  GridPage,
  GridQuery,
  GridSort,
  ShowcaseDatasetMeta,
  ShowcaseRow,
  ShowcaseRowChange,
  ShowcaseSloWhatIf,
  ShowcaseVisit,
  ShowcaseVisitTarget,
} from "@repo/contracts";
import { ShowcaseFieldSchema, ShowcaseScenarioSchema } from "@repo/contracts";
import { render, waitFor, type RenderResult } from "@testing-library/react";
import { Suspense } from "react";
import type * as React from "react";
import { expect } from "vite-plus/test";
import { z } from "zod";

import {
  type AskedAnalytics,
  type AskedFacets,
  type AskedQuery,
  fakeShowcaseApi,
  type ShowcaseApiFake,
  type ShowcaseAnswers,
} from "../../../../../../test/showcase/fake-showcase-api";
import { analyticsOf, exportOf, treePageOf } from "../../../../../../test/showcase/stored-analytics";

// The app's own tests start in its folder, the root's coverage run in the repository's.
const DATA_PATH = ["api", "src", "contexts", "showcase-datasets", "data"];
const FROM_APP = join(process.cwd(), "..", ...DATA_PATH);
const DATA_FOLDER = existsSync(FROM_APP) ? FROM_APP : join(process.cwd(), "apps", ...DATA_PATH);

/** A stored dataset file, as far as the tests read it. */
const StoredFileSchema = z.object({
  id: z.string(),
  scenario: ShowcaseScenarioSchema,
  rowId: z.string(),
  parentField: z.string().optional(),
  fields: z.array(ShowcaseFieldSchema),
  columns: z.array(z.json()),
  workbook: z.json(),
  variants: z.array(z.object({ id: z.string(), size: z.number().int(), kpis: z.array(z.json()) })),
  rows: z.array(z.record(z.string(), z.json())),
});

/** A dataset as the API serves one of its variants: its rows and its description. */
export interface StoredDataset {
  readonly rows: readonly ShowcaseRow[];
  readonly meta: ShowcaseDatasetMeta;
  /** Of tree rows, the field that holds a row's parent id, as the API reads one level a page; else `null`. */
  readonly parentField: string | null;
}

const STORED = new Map<string, StoredDataset>();

/** The dataset the API serves under `variantId` (`team-members` or `team-members-200`), from its stored file. */
export function storedDataset(variantId: string): StoredDataset {
  const held = STORED.get(variantId);
  if (held !== undefined) return held;
  const name = existsSync(join(DATA_FOLDER, `${variantId}.json`)) ? variantId : variantId.replace(/-\d+$/u, "");
  const file = StoredFileSchema.parse(JSON.parse(readFileSync(join(DATA_FOLDER, `${name}.json`), "utf8")));
  const variant = file.variants.find(({ id }) => id === variantId);
  if (variant === undefined) throw new Error(`No stored variant ${variantId}`);
  const { rowId, fields, scenario, columns, workbook } = file;
  const dataset: StoredDataset = {
    rows: file.rows.slice(0, variant.size),
    meta: { id: variantId, rowId, total: variant.size, fields, scenario, columns, kpis: variant.kpis, workbook },
    parentField: file.parentField ?? null,
  };
  STORED.set(variantId, dataset);
  return dataset;
}

/** The rows of a stored dataset, read with the table's row schema. */
export function storedRows<TRow>(variantId: string, schema: { parse(row: ShowcaseRow): TRow }): readonly TRow[] {
  return storedDataset(variantId).rows.map((row: ShowcaseRow): TRow => schema.parse(row));
}

type Cell = z.core.util.JSONType | undefined;

const ListSchema = z.array(z.json());

/** Whether a cell is a number. */
function isNumber(cell: Cell): cell is number {
  return cell === Number(cell);
}

/** Whether a cell is true or false. */
function isBoolean(cell: Cell): cell is boolean {
  return cell === true || cell === false;
}

/** Whether a cell is text. */
function isText(cell: Cell): cell is string {
  return cell === String(cell);
}

/** The items of a cell: each item of a list, or the cell alone. */
function itemsOf(cell: Cell): readonly Cell[] {
  const list = ListSchema.safeParse(cell);
  return list.success ? list.data : [cell];
}

/** A cell of a row, by field. */
function cellOf(row: ShowcaseRow, field: string): Cell {
  return Object.hasOwn(row, field) ? row[field] : undefined;
}

/** Whether a cell is empty: missing, `null` or blank text. */
function isEmpty(cell: Cell): boolean {
  return cell === undefined || cell === null || cell === "";
}

/** Two cells in order: numbers by value, text in English order, `false` before `true`. */
function compareCells(left: Cell, right: Cell): number {
  if (isNumber(left) && isNumber(right)) return left - right;
  if (isBoolean(left) && isBoolean(right)) return Number(left) - Number(right);
  return String(left).localeCompare(String(right), "en", { numeric: true });
}

/** The text of a cell, lower case, for the text operators and the search. */
function textOf(cell: Cell): string {
  return isText(cell) ? cell.toLowerCase() : "";
}

/** Whether a row meets one condition. A list cell meets `in` when any of its items does. */
function meets(row: ShowcaseRow, condition: GridFilterCondition): boolean {
  const cell = cellOf(row, condition.field);
  const items = itemsOf(cell);
  switch (condition.operator) {
    case "eq":
      return items.some((item) => item === condition.value);
    case "neq":
      return items.every((item) => item !== condition.value);
    case "lt":
      return !isEmpty(cell) && compareCells(cell, condition.value) < 0;
    case "lte":
      return !isEmpty(cell) && compareCells(cell, condition.value) <= 0;
    case "gt":
      return !isEmpty(cell) && compareCells(cell, condition.value) > 0;
    case "gte":
      return !isEmpty(cell) && compareCells(cell, condition.value) >= 0;
    case "contains":
      return textOf(cell).includes(String(condition.value).toLowerCase());
    case "notContains":
      return !textOf(cell).includes(String(condition.value).toLowerCase());
    case "startsWith":
      return textOf(cell).startsWith(String(condition.value).toLowerCase());
    case "endsWith":
      return textOf(cell).endsWith(String(condition.value).toLowerCase());
    case "in":
      return items.some((item) => condition.values.some((value) => value === item));
    case "notIn":
      return items.every((item) => condition.values.every((value) => value !== item));
    case "between":
      return !isEmpty(cell) && compareCells(cell, condition.from) >= 0 && compareCells(cell, condition.to) <= 0;
    case "isEmpty":
      return isEmpty(cell);
    case "isNotEmpty":
      return !isEmpty(cell);
  }
}

/** Whether a row meets a filter tree. */
function matches(row: ShowcaseRow, node: GridFilterGroup | GridFilterCondition): boolean {
  if (node.kind === "condition") return meets(row, node);
  const met = node.children.map((child) => matches(row, child));
  return node.combinator === "and" ? met.every(Boolean) : met.some(Boolean);
}

/** The rows a filter and a search match. */
function matching(rows: readonly ShowcaseRow[], filter: GridFilterGroup | null, search: string): ShowcaseRow[] {
  const words = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (filter === null || matches(row, filter)) &&
      (words === "" || Object.values(row).some((cell) => textOf(cell).includes(words))),
  );
}

/** The rows in the order of `sorting`, nulls where each key says. */
function sorted(rows: readonly ShowcaseRow[], sorting: readonly GridSort[]): ShowcaseRow[] {
  return rows.toSorted((left, right) => {
    for (const { field, direction, nulls } of sorting) {
      const a = cellOf(left, field);
      const b = cellOf(right, field);
      if (isEmpty(a) !== isEmpty(b)) return isEmpty(a) === (nulls === "first") ? -1 : 1;
      const order = isEmpty(a) ? 0 : compareCells(a, b);
      if (order !== 0) return direction === "asc" ? order : -order;
    }
    return 0;
  });
}

/** The page of `rows` a grid query asks for. A cursor is the offset of its first row. */
export function pageOf(rows: readonly ShowcaseRow[], query: GridQuery): GridPage<ShowcaseRow> {
  const found = sorted(matching(rows, query.filter, query.search), query.sorting);
  const { pagination } = query;
  const start = pagination.kind === "offset" ? pagination.pageIndex * pagination.pageSize : Number(pagination.cursor ?? "0");
  const end = start + pagination.pageSize;
  const nextCursor = pagination.kind === "cursor" && end < found.length ? String(end) : null;
  return { rows: found.slice(start, end), total: found.length, nextCursor };
}

/** How often each value of the asked fields occurs among the matching rows, most frequent first. */
export function facetsOf(rows: readonly ShowcaseRow[], request: GridFacetRequest): GridFacets {
  const found = matching(rows, request.match.filter, request.match.search);
  return {
    facets: request.fields.map((field) => {
      const counts = new Map<string, number>();
      for (const row of found) {
        const cell = cellOf(row, field);
        for (const item of itemsOf(cell)) {
          if (!isEmpty(item)) counts.set(String(item), (counts.get(String(item)) ?? 0) + 1);
        }
      }
      const values = [...counts].map(([value, count]) => ({ value, count })).toSorted((a, b) => b.count - a.count);
      return { field, values, otherCount: 0 };
    }),
  };
}

/** The API of one stored dataset: pages, counts and its description; other datasets answer as empty. */
export function storedApi(variantId: string, answers: ShowcaseAnswers = {}): ShowcaseApiFake {
  return fixtureApi(variantId, storedDataset(variantId).rows, answers);
}

/** A dataset a fake API serves: its rows and its description. */
export interface FixtureDataset {
  readonly rows: readonly ShowcaseRow[];
  readonly meta: ShowcaseDatasetMeta;
  /** Of tree rows, the field that holds a row's parent id: a page is then one level, as the API reads it. */
  readonly parentField?: string | null;
}

/** The stored description of `variantId`, under the id `datasetId`, counting `rows`. */
export function fixtureDataset(variantId: string, rows: readonly ShowcaseRow[], datasetId: string = variantId): FixtureDataset {
  const { meta, parentField } = storedDataset(variantId);
  return { rows, meta: { ...meta, id: datasetId, total: rows.length }, parentField };
}

/**
 * The API of one dataset holding `rows` (a generated dataset stores none: the API makes them when it starts), with
 * the stored description; other datasets answer as empty.
 */
export function fixtureApi(variantId: string, rows: readonly ShowcaseRow[], answers: ShowcaseAnswers = {}): ShowcaseApiFake {
  return fixturesApi(new Map([[variantId, fixtureDataset(variantId, rows)]]), answers);
}

/**
 * The API of some datasets, by id: pages, counts and descriptions, and a change of a row kept in its dataset (a
 * later page shows it), answered with the row's next version. Other datasets answer as empty.
 */
export function fixturesApi(datasets: ReadonlyMap<string, FixtureDataset>, answers: ShowcaseAnswers = {}): ShowcaseApiFake {
  const held = new Map(
    [...datasets].map(([id, dataset]): [string, ShowcaseRow[]] => [id, dataset.rows.map((row) => ({ ...row }))]),
  );
  const none: readonly ShowcaseRow[] = [];
  const rowsOf = (id: string): readonly ShowcaseRow[] => held.get(id) ?? none;
  /** The page a query asks for: of a tree, the level it names, and of SLOs under the what-if, as the API reads it. */
  const pageAnswer = ({ datasetId, query, whatIf }: AskedQuery): GridPage<ShowcaseRow> => {
    const dataset = datasets.get(datasetId);
    const parentField = dataset?.parentField ?? null;
    if (dataset === undefined || parentField === null) return pageOf(slosUnder(rowsOf(datasetId), whatIf), query);
    return treePageOf(dataset.meta, parentField, rowsOf(datasetId), query);
  };
  return fakeShowcaseApi(pageAnswer, {
    meta: (id: string) => datasets.get(id)?.meta ?? null,
    facets: ({ datasetId, request }: AskedFacets) => facetsOf(rowsOf(datasetId), request),
    analytics: ({ datasetId, request, whatIf }: AskedAnalytics) => {
      const dataset = datasets.get(datasetId);
      if (dataset === undefined) throw new Error(`No fixture dataset ${datasetId}`);
      return analyticsOf(dataset.meta, slosUnder(rowsOf(datasetId), whatIf), request, dataset.parentField ?? null);
    },
    export: ({ datasetId, request }) => {
      const meta = datasets.get(datasetId)?.meta;
      if (meta === undefined) throw new Error(`No fixture dataset ${datasetId}`);
      return exportOf(meta, rowsOf(datasetId), request);
    },
    change: ({ datasetId, rowId, change }) => {
      const rows = held.get(datasetId) ?? [];
      const at = rows.findIndex((row) => row.id === rowId);
      const row = rows.at(at);
      if (at >= 0 && row !== undefined) {
        rows.splice(at, 1, recountedLine(sloAfterChange({ ...row, ...change.changes }, change.changes), change.changes));
      }
      if (Object.hasOwn(change.changes, "score")) scoresRolledUp(rows, rowId);
      return { rowId, version: (change.version ?? 1) + 1 };
    },
    ...rowAnswers(held),
    ...visitAnswers(held),
    ...answers,
  });
}

/** The days each SLO window covers. */
const SLO_WINDOW_DAYS = new Map([
  ["7d", 7],
  ["28d", 28],
  ["30d", 30],
  ["90d", 90],
]);

/**
 * An SLO measured again at an objective and over a window, as the API's SLO rule does (#51, D4): the level is the
 * mean of the window's last daily levels, the budget left what its errors leave of the objective's budget, and the
 * state follows from it. A row with no daily levels is no SLO, and is left.
 */
function measuredSlo(row: ShowcaseRow, objective: number, window: string): ShowcaseRow {
  const days = z.array(z.number()).safeParse(row["dailyLevels"]);
  if (!days.success) return row;
  const levels = days.data.slice(-(SLO_WINDOW_DAYS.get(window) ?? days.data.length));
  const level = Math.round((levels.reduce((sum, day) => sum + day, 0) / Math.max(1, levels.length)) * 1000) / 1000;
  const spent = (100 - level) / (100 - objective);
  const budgetLeft = Math.round(Math.min(100, Math.max(0, (1 - spent) * 100)) * 10) / 10;
  const state = budgetLeft <= 0 ? "exhausted" : budgetLeft < 25 ? "at-risk" : "healthy";
  return { ...row, objective, window, level, budgetLeft, state };
}

/** The rows under an SLO what-if, as the API reads them; as they are with none. */
export function slosUnder(rows: readonly ShowcaseRow[], whatIf: ShowcaseSloWhatIf | undefined): readonly ShowcaseRow[] {
  const { objective, window } = whatIf ?? {};
  if (objective === undefined && window === undefined) return rows;
  return rows.map((row) => measuredSlo(row, objective ?? Number(row["objective"]), window ?? String(row["window"])));
}

/** A changed row after the API's SLO rule: an SLO whose objective or window changed is measured again. */
function sloAfterChange(row: ShowcaseRow, changes: ShowcaseRowChange["changes"]): ShowcaseRow {
  if (!Object.hasOwn(changes, "objective") && !Object.hasOwn(changes, "window")) return row;
  return measuredSlo(row, Number(row["objective"]), String(row["window"]));
}

/**
 * A changed stock line after the API's inventory rule (#51): a new month-end count works its variance, value, reorder
 * flag, purchase order and status out again.
 */
function recountedLine(row: ShowcaseRow, changes: ShowcaseRowChange["changes"]): ShowcaseRow {
  if (!Object.hasOwn(changes, "monthEndCount")) return row;
  const count = Number(row["monthEndCount"]);
  const unitCost = Number(row["unitCost"]);
  const reorderPoint = Number(row["reorderPoint"]);
  const needsReorder = count <= reorderPoint;
  let status = needsReorder ? "low" : "in stock";
  if (count === 0) status = "out of stock";
  return {
    ...row,
    countVariance: count - Number(row["closing"]),
    stockValue: count * unitCost,
    needsReorder,
    poValue: needsReorder ? Number(row["reorderQuantity"]) * unitCost : 0,
    status,
  };
}

/** The status of a scorecard node with `score`, as the API's roll-up reads it: on track from 75, at risk from 55. */
function scoreStatus(score: number): string {
  if (score >= 75) return "on-track";
  return score >= 55 ? "at-risk" : "off-track";
}

/**
 * The nodes of a scorecard tree after a KPI's score changed, as the API's roll-up leaves them (#51): the KPI's status
 * and count from its score, then every node above it scored from its children by weight, to one decimal place.
 */
function scoresRolledUp(rows: ShowcaseRow[], rowId: string): void {
  const number = (row: ShowcaseRow, name: string): number => Number(row[name] ?? 0);
  const at = (id: string): number => rows.findIndex((row) => row["id"] === id);
  const kpi = rows.at(at(rowId));
  if (kpi === undefined) return;
  const own = scoreStatus(number(kpi, "score"));
  rows.splice(at(rowId), 1, { ...kpi, status: own, offTrackKpis: own === "off-track" ? 1 : 0 });
  for (let parent = kpi["parentId"]; parent !== null && parent !== undefined;) {
    const node = rows.at(at(String(parent)));
    if (node === undefined) return;
    const children = rows.filter((row) => row["parentId"] === node["id"]);
    const weight = children.reduce((sum, child) => sum + number(child, "weight"), 0);
    const score =
      Math.round((children.reduce((sum, child) => sum + number(child, "weight") * number(child, "score"), 0) / weight) * 10) / 10;
    const offTrackKpis = children.reduce((sum, child) => sum + number(child, "offTrackKpis"), 0);
    rows.splice(at(String(node["id"])), 1, { ...node, score, status: scoreStatus(score), offTrackKpis });
    parent = node["parentId"];
  }
}

/** The start of a visit plan's day fields. */
const VISIT_FIELD = "visit-";

/**
 * A site of a visit plan with each of its days that holds `from` (and is in `days`, when given) set to `to`, its
 * coverage and counts worked out again, as the API's visit plan rule does; the days it moved go to `moved`.
 */
function movedSite(
  row: ShowcaseRow,
  from: string,
  to: string,
  moved: ShowcaseVisit[],
  days: readonly string[] | null,
): ShowcaseRow {
  const next: ShowcaseRow = { ...row };
  for (const [field, visit] of Object.entries(row)) {
    const day = field.slice(VISIT_FIELD.length);
    if (field.startsWith(VISIT_FIELD) && visit === from && (days === null || days.includes(day))) {
      next[field] = to;
      moved.push({ rowId: String(row["id"]), day });
    }
  }
  const visits = Object.entries(next)
    .filter(([field]) => field.startsWith(VISIT_FIELD))
    .map(([, visit]) => visit);
  const covered = visits.filter((visit) => visit === "completed" || visit === "booked").length;
  next["coverage"] = Math.round((covered / Number(row["visitsDue"])) * 1000) / 10;
  next["unbooked"] = visits.filter((visit) => visit === "unbooked").length;
  next["missed"] = visits.filter((visit) => visit === "missed").length;
  return next;
}

/** The ids of a booking's sites among `rows`, or `null` when "all matching" no longer matches its count. */
function bookedSites(rows: readonly ShowcaseRow[], target: ShowcaseVisitTarget): readonly string[] | null {
  if (target.kind === "rows") return target.rowIds;
  const ids = matching(rows, target.match.filter, target.match.search)
    .map((row) => String(row["id"]))
    .filter((id) => !target.excludedRowIds.includes(id));
  return ids.length === target.count ? ids : null;
}

/** The answers of a removal, a copy and a restore, over the rows a fake holds: a copy is `<id>-copy-<n>`. */
function rowAnswers(held: ReadonlyMap<string, ShowcaseRow[]>): ShowcaseAnswers {
  const removed = new Map<string, { readonly row: ShowcaseRow; readonly at: number }>();
  let copies = 0;
  return {
    remove: ({ datasetId, rowId }) => {
      const rows = held.get(datasetId) ?? [];
      const at = rows.findIndex((row) => String(row["id"]) === rowId);
      const [row] = rows.splice(at, 1);
      if (row !== undefined) removed.set(rowId, { row, at });
      return "removed";
    },
    restore: ({ datasetId, rowId }) => {
      const gone = removed.get(rowId);
      if (gone === undefined) return "NOT_FOUND";
      removed.delete(rowId);
      held.get(datasetId)?.splice(gone.at, 0, gone.row);
      return { rowId, version: 2 };
    },
    copy: ({ datasetId, rowId, changes }) => {
      const rows = held.get(datasetId) ?? [];
      const row = rows.find((candidate) => String(candidate["id"]) === rowId);
      if (row === undefined) return "NOT_FOUND";
      copies += 1;
      const id = `${rowId}-copy-${String(copies)}`;
      rows.push({ ...row, ...changes, id });
      return { rowId: id, version: 1 };
    },
  };
}

/** The answers of a visit plan's booking and release, over the rows a fake holds. */
function visitAnswers(held: ReadonlyMap<string, ShowcaseRow[]>): ShowcaseAnswers {
  return {
    bookVisits: ({ datasetId, booking }) => {
      const rows = held.get(datasetId) ?? [];
      const sites = bookedSites(rows, booking.target);
      if (sites === null) return "CONFLICT";
      const visits: ShowcaseVisit[] = [];
      rows.forEach((row, at) => {
        if (sites.includes(String(row["id"]))) rows.splice(at, 1, movedSite(row, "unbooked", "booked", visits, null));
      });
      return { visits };
    },
    releaseVisits: ({ datasetId, release }) => {
      const rows = held.get(datasetId) ?? [];
      const released: ShowcaseVisit[] = [];
      rows.forEach((row, at) => {
        const days = release.visits.filter((visit) => visit.rowId === String(row["id"])).map((visit) => visit.day);
        rows.splice(at, 1, movedSite(row, "booked", "unbooked", released, days));
      });
      return { released: released.length };
    },
  };
}

/** The last grid query a table sent, or `undefined` before the first. */
export function lastQuery(asked: readonly AskedQuery[]): GridQuery | undefined {
  return asked.at(-1)?.query;
}

/** Renders an example over a fake API, then waits until the first page of rows, or the first analytics answer, is drawn. */
export async function renderOver(api: ShowcaseApiFake, element: React.ReactElement): Promise<RenderResult> {
  // The preview frame's Suspense boundary: an example that reads its dataset's description waits for it.
  const view = render(<Suspense fallback="Loading the dataset">{element}</Suspense>, { wrapper: api.Providers });
  await waitFor((): void => {
    expect(api.asked.length + api.analyses.length).toBeGreaterThan(0);
    expect(document.querySelector("tbody tr[data-row-id]")).not.toBeNull();
  });
  return view;
}

/** Waits until the table has asked for, and drawn, what `check` expects. */
export async function settle(check: () => void): Promise<void> {
  await waitFor(check);
}

/**
 * Checks the first query a scenario sent: its opening sort, no filter or search, and its first page (every row, for a
 * scenario without a pager).
 */
export function expectOpeningQuery(
  api: ShowcaseApiFake,
  datasetId: string,
  sorting: readonly GridSort[],
  pageSize: number = 100,
): void {
  expect(api.asked.at(0)).toEqual({
    datasetId,
    query: { sorting, filter: null, search: "", pagination: { kind: "offset", pageIndex: 0, pageSize }, grouping: [] },
  });
}

/**
 * Checks that a grouped scenario asked the API for its groups, not for pages of rows: its first analytics request,
 * grouped level by level by `levels`, with no filter or search.
 */
export function expectOpeningAnalytics(api: ShowcaseApiFake, datasetId: string, levels: readonly string[]): void {
  expect(api.asked).toEqual([]);
  // A view with no groups asks for a dataset's figures only (useShowcaseDatasetFigures).
  const first = api.analyses.find(({ request }): boolean => request.kind === "pivot" || request.levels.length > 0);
  expect(first?.datasetId).toBe(datasetId);
  expect(first?.request.match).toEqual({ filter: null, search: "" });
  const grouped = first?.request.kind === "groups" ? first.request.levels.map(({ field }): string => field) : [];
  expect(grouped).toEqual(levels);
}
