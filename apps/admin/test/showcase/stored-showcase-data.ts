// The showcase's stored datasets in its tests (#51): the rows and descriptions the API stores
// (apps/api/src/contexts/showcase-datasets/data), read from the files, not imported, and a small, plain stand-in for the
// API's query executor: enough to sort, filter, search, page and count those rows as the API would, so a test checks
// what a table asks for and what it shows. The API's own tests check its executor.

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
} from "@repo/contracts";
import { ShowcaseFieldSchema, ShowcaseScenarioSchema } from "@repo/contracts";
import { z } from "zod";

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
  orderField: z.string().optional(),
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
  /** The field that holds a row's parent id when the rows form a tree, as the API reads one level a page; else `null`. */
  readonly parentField: string | null;
  /** The number field that holds each row's place in a manual order, which only a move changes; else `null`. */
  readonly orderField: string | null;
}

const STORED = new Map<string, StoredDataset>();

/** The file that serves `variantId`: its own, or the one whose id it extends (`team-members` of `team-members-200`). */
function fileOf(variantId: string): string {
  let name = variantId;
  while (!existsSync(join(DATA_FOLDER, `${name}.json`)) && name.includes("-")) name = name.slice(0, name.lastIndexOf("-"));
  return name;
}

/** The dataset the API serves under `variantId` (`team-members` or `team-members-200`), from its stored file. */
export function storedDataset(variantId: string): StoredDataset {
  const held = STORED.get(variantId);
  if (held !== undefined) return held;
  const name = fileOf(variantId);
  const file = StoredFileSchema.parse(JSON.parse(readFileSync(join(DATA_FOLDER, `${name}.json`), "utf8")));
  const variant = file.variants.find(({ id }) => id === variantId);
  if (variant === undefined) throw new Error(`No stored variant ${variantId}`);
  const { rowId, fields, scenario, columns, workbook } = file;
  const dataset: StoredDataset = {
    rows: file.rows.slice(0, variant.size),
    meta: { id: variantId, rowId, total: variant.size, fields, scenario, columns, kpis: variant.kpis, workbook },
    parentField: file.parentField ?? null,
    orderField: file.orderField ?? null,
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

/** The fields a search reads: those named in `searched`, or, without it, every field. */
function searchedCells(row: ShowcaseRow, searched: ReadonlySet<string> | undefined): readonly Cell[] {
  return Object.entries(row).flatMap(([field, cell]): readonly Cell[] =>
    searched === undefined || searched.has(field) ? [cell] : [],
  );
}

/** The rows a filter and a search match. The search reads the fields in `searched`, or every field without it. */
function matching(
  rows: readonly ShowcaseRow[],
  filter: GridFilterGroup | null,
  search: string,
  searched?: ReadonlySet<string>,
): ShowcaseRow[] {
  const words = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (filter === null || matches(row, filter)) &&
      (words === "" || searchedCells(row, searched).some((cell) => textOf(cell).includes(words))),
  );
}

/** The fields of a stored dataset its search reads, as the API's allow-list marks them. */
export function searchedFields(variantId: string): ReadonlySet<string> {
  return new Set(
    storedDataset(variantId)
      .meta.fields.filter(({ searchable }) => searchable)
      .map(({ name }) => name),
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

/** The page of `rows` a grid query asks for, the search reading `searched` (every field without it). A cursor is the offset of its first row. */
export function pageOf(rows: readonly ShowcaseRow[], query: GridQuery, searched?: ReadonlySet<string>): GridPage<ShowcaseRow> {
  const found = sorted(matching(rows, query.filter, query.search, searched), query.sorting);
  const { pagination } = query;
  const start = pagination.kind === "offset" ? pagination.pageIndex * pagination.pageSize : Number(pagination.cursor ?? "0");
  const end = start + pagination.pageSize;
  const nextCursor = pagination.kind === "cursor" && end < found.length ? String(end) : null;
  return { rows: found.slice(start, end), total: found.length, nextCursor };
}

/** How often each value of the asked fields occurs among the matching rows (the search reading `searched`), most frequent first. */
export function facetsOf(rows: readonly ShowcaseRow[], request: GridFacetRequest, searched?: ReadonlySet<string>): GridFacets {
  const found = matching(rows, request.match.filter, request.match.search, searched);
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

/** The last grid query a table sent, or `undefined` before the first. */
export function lastQuery(asked: readonly { readonly query: GridQuery }[]): GridQuery | undefined {
  return asked.at(-1)?.query;
}
