// What the free examples' tests serve (#51): the rows the API stores for the free datasets (read from its data files,
// not imported), and a small stand-in for the API that answers a grid query over them. The examples read every page
// from `/showcase-datasets/:id`, which sorts, filters, searches and pages on the server; the stand-in does the same,
// simply, so a test sees the query take effect. The API's own tests check its semantics in full.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { GridFacet, GridFacets, GridFacetValue, GridFilterNode, GridPage, GridQuery, ShowcaseRow } from "@repo/contracts";
import {
  type CatalogueRow,
  CatalogueRowSchema,
  type OrderRow,
  OrderRowSchema,
  type PerformanceMatrixRow,
  PerformanceMatrixRowSchema,
  type TeamMemberRow,
  TeamMemberRowSchema,
} from "@repo/contracts/showcase";
import { z } from "zod";

import type { AskedFacets, AskedQuery, ShowcaseAnswer } from "../../../../../../test/showcase/fake-showcase-api";

const DATA_FOLDER = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../../../../api/src/contexts/showcase-datasets/data/",
);
const StoredRowsSchema = z.object({ rows: z.array(z.record(z.string(), z.json())) });

/** The rows the API stores in `${name}.json`, as the wire carries them. */
function storedRows(name: string): ShowcaseRow[] {
  return StoredRowsSchema.parse(JSON.parse(readFileSync(join(DATA_FOLDER, `${name}.json`), "utf8"))).rows;
}

const MEMBER_ROWS = storedRows("team-members");

/** The first `size` members the API stores, the rows of its `team-members-${size}` variant. */
export function storedMembers(size: number): TeamMemberRow[] {
  return MEMBER_ROWS.slice(0, size).map((row): TeamMemberRow => TeamMemberRowSchema.parse(row));
}

/** The 60 members of the `team-members` dataset. */
export const STORED_MEMBERS: readonly TeamMemberRow[] = storedMembers(60);

/** The other datasets the free examples read, each whole. */
const STORED_DATASETS: ReadonlySet<string> = new Set([
  "order-management",
  "order-line-items",
  "performance-matrix",
  "product-catalogue",
]);

/** The 80 orders of the `order-management` dataset. */
export const STORED_ORDERS: readonly OrderRow[] = storedRows("order-management").map((row): OrderRow =>
  OrderRowSchema.parse(row),
);

/** The products and variants of the `product-catalogue` dataset. */
export const STORED_CATALOGUE: readonly CatalogueRow[] = storedRows("product-catalogue").map((row): CatalogueRow =>
  CatalogueRowSchema.parse(row),
);

/** The thousand people of the `performance-matrix` dataset. */
export const STORED_MATRIX: readonly PerformanceMatrixRow[] = storedRows("performance-matrix").map((row): PerformanceMatrixRow =>
  PerformanceMatrixRowSchema.parse(row),
);

const NumberSchema = z.number();
const TextSchema = z.string();

/** A row's value of `field`, as the stand-in reads it: a number, text, a boolean or `null`. */
function valueOf(row: ShowcaseRow, field: string): number | string | boolean | null {
  const value = Object.hasOwn(row, field) ? row[field] : null;
  return z.union([z.number(), z.string(), z.boolean()]).nullable().catch(null).parse(value);
}

const { compare: compareText } = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** How two values compare, as the API compares them: numbers by size, anything else as text, the way a person reads it. */
function compare(left: number | string | boolean | null, right: number | string | boolean | null): number {
  const numbers = z.tuple([NumberSchema, NumberSchema]).safeParse([left, right]);
  if (numbers.success) {
    const [first, second] = numbers.data;
    return first - second;
  }
  return compareText(String(left ?? ""), String(right ?? ""));
}

/** Whether `row` passes `node`. */
function passes(row: ShowcaseRow, node: GridFilterNode): boolean {
  if (node.kind === "group") {
    const results = node.children.map((child: GridFilterNode): boolean => passes(row, child));
    return node.combinator === "and" ? results.every(Boolean) : results.some(Boolean);
  }
  const value = valueOf(row, node.field);
  const text = String(value ?? "").toLowerCase();
  switch (node.operator) {
    case "eq":
      return value === node.value;
    case "neq":
      return value !== node.value;
    case "lt":
      return compare(value, node.value) < 0;
    case "lte":
      return compare(value, node.value) <= 0;
    case "gt":
      return compare(value, node.value) > 0;
    case "gte":
      return compare(value, node.value) >= 0;
    case "contains":
      return text.includes(node.value.toLowerCase());
    case "notContains":
      return !text.includes(node.value.toLowerCase());
    case "startsWith":
      return text.startsWith(node.value.toLowerCase());
    case "endsWith":
      return text.endsWith(node.value.toLowerCase());
    case "in":
      return node.values.some((candidate): boolean => candidate === value);
    case "notIn":
      return !node.values.some((candidate): boolean => candidate === value);
    case "between":
      return compare(value, node.from) >= 0 && compare(value, node.to) <= 0;
    case "isEmpty":
      return value === null || value === "";
    case "isNotEmpty":
      return value !== null && value !== "";
  }
}

/** Whether `row` holds `search` in any of its texts. */
function found(row: ShowcaseRow, search: string): boolean {
  const needle = search.trim().toLowerCase();
  return Object.values(row).some(
    (value): boolean => TextSchema.safeParse(value).success && String(value).toLowerCase().includes(needle),
  );
}

/** The rows that `query` matches, in its order. */
export function matchRows(rows: readonly ShowcaseRow[], query: Pick<GridQuery, "filter" | "search" | "sorting">): ShowcaseRow[] {
  const { filter, search, sorting } = query;
  return rows
    .filter((row): boolean => (filter === null || passes(row, filter)) && (search.trim() === "" || found(row, search)))
    .toSorted((left, right): number => {
      for (const { field, direction } of sorting) {
        const order = compare(valueOf(left, field), valueOf(right, field));
        if (order !== 0) return direction === "asc" ? order : -order;
      }
      return 0;
    });
}

/** The page `query` asks for: an offset page, or a cursor page whose cursor is the offset as text. */
export function pageOf(rows: readonly ShowcaseRow[], query: GridQuery): GridPage<ShowcaseRow> {
  const matched = matchRows(rows, query);
  const { pagination } = query;
  const start = pagination.kind === "offset" ? pagination.pageIndex * pagination.pageSize : Number(pagination.cursor ?? "0");
  const end = start + pagination.pageSize;
  const nextCursor = pagination.kind === "cursor" && end < matched.length ? String(end) : null;
  return { rows: matched.slice(start, end), total: matched.length, nextCursor };
}

/** The rows the API serves for `datasetId`, or `null` for a dataset the free examples do not read. */
function rowsOf(datasetId: string): readonly ShowcaseRow[] | null {
  if (STORED_DATASETS.has(datasetId)) return storedRows(datasetId);
  const size = /^team-members(?:-(\d+))?$/u.exec(datasetId);
  if (size === null) return null;
  return MEMBER_ROWS.slice(0, Number(size.at(1) ?? "60"));
}

/** A stand-in for the API over the rows it stores: each dataset the free examples read answers from its own rows. */
export const serveStored: ShowcaseAnswer = ({ datasetId, query }: AskedQuery): GridPage<ShowcaseRow> | null => {
  const rows = rowsOf(datasetId);
  return rows === null ? null : pageOf(rows, query);
};

/** The ids of `rows` in the order `query` gives them, as a test expects to see them. */
export function idsInOrder(
  rows: readonly ShowcaseRow[],
  query: Partial<Pick<GridQuery, "filter" | "search" | "sorting">>,
): string[] {
  return matchRows(rows, { filter: null, search: "", sorting: [], ...query }).map((row): string => String(row["id"]));
}

/** The counts the API gives for `request` over the rows of its dataset: each value of each field, among the matches. */
export function countStored({ datasetId, request }: AskedFacets): GridFacets {
  const matched = matchRows(rowsOf(datasetId) ?? [], { ...request.match, sorting: [] });
  return {
    facets: request.fields.map((field): GridFacet => {
      const counts = new Map<string | number | boolean | null, number>();
      for (const row of matched) {
        const value = valueOf(row, field);
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
      return { field, values: [...counts].map(([value, count]): GridFacetValue => ({ value, count })), otherCount: 0 };
    }),
  };
}
