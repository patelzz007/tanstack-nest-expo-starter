// A server-backed Spreadsheet's read side (the owner's decision, ADR-0054): the sort, the filter and the search the
// person picks, and the grid query they become. The server sorts, filters and searches; the sheet only shows the rows
// it answers, in its order, and works its formulas out over them. A column can be sorted or filtered when it reads a
// server field; a formula column is worked out in the browser, so the server cannot order or test it.

import type { GridFilterCondition, GridQuery, GridSortDirection } from "@repo/contracts";
import type { GridQueryCapabilities } from "@repo/ui-kit-logic";

import type { SpreadsheetColumn } from "./spreadsheet-model";

/** The tests a filter offers: text columns contain or equal the words, number columns equal or pass the figure. */
export type SpreadsheetFilterOperator = "contains" | "eq" | "gt" | "lt";

/** One test on one column, as the person typed it. */
export interface SpreadsheetFilter {
  readonly columnId: string;
  readonly operator: SpreadsheetFilterOperator;
  /** What was typed; a number column's text must read as a number for the filter to apply. */
  readonly value: string;
}

/** The order the person asked for: one column, one direction. */
export interface SpreadsheetSort {
  readonly columnId: string;
  readonly direction: GridSortDirection;
}

/** What the person asked the server for: a sort, a filter and a search, each optional. */
export interface SpreadsheetQuery {
  readonly sort: SpreadsheetSort | null;
  readonly filter: SpreadsheetFilter | null;
  readonly search: string;
}

/** Nothing asked: the server's own order, every row. */
export const EMPTY_SPREADSHEET_QUERY: SpreadsheetQuery = { sort: null, filter: null, search: "" };

/** How a column's values are tested. */
export type SpreadsheetFieldKind = "text" | "number" | "other";

/** A column the server can order or test: the field it reads and how it is tested. */
export interface SpreadsheetQueryColumn {
  readonly columnId: string;
  readonly header: string;
  readonly field: string;
  readonly kind: SpreadsheetFieldKind;
}

/** What the controls may offer, from the port's capabilities and the columns. */
export interface SpreadsheetQueryOptions {
  readonly sortable: readonly SpreadsheetQueryColumn[];
  readonly filterable: readonly SpreadsheetQueryColumn[];
  readonly search: boolean;
}

/** The field a column reads on the server, or `null` for a column the browser works out (a formula column). */
export function spreadsheetFieldOf<TRow>(column: SpreadsheetColumn<TRow>): string | null {
  if (column.field !== undefined) return column.field;
  return column.formulas === true ? null : column.id;
}

/** How a column's type is tested: text and numbers can be filtered; the other types only sorted. */
function kindOf<TRow>(column: SpreadsheetColumn<TRow>): SpreadsheetFieldKind {
  if (column.type === "text") return "text";
  return column.type === "number" ? "number" : "other";
}

/** The columns the server can order, and those it can test, as far as the port can. */
export function spreadsheetQueryOptions<TRow>(
  columns: readonly SpreadsheetColumn<TRow>[],
  capabilities: GridQueryCapabilities,
): SpreadsheetQueryOptions {
  const served = columns.flatMap((column: SpreadsheetColumn<TRow>): readonly SpreadsheetQueryColumn[] => {
    const field = spreadsheetFieldOf(column);
    return field === null ? [] : [{ columnId: column.id, header: column.header, field, kind: kindOf(column) }];
  });
  return {
    sortable: capabilities.sorting ? served : [],
    filterable: capabilities.filtering ? served.filter((column: SpreadsheetQueryColumn): boolean => column.kind !== "other") : [],
    search: capabilities.search,
  };
}

/** The tests a column of `kind` offers, in the order the menu lists them. */
export function spreadsheetFilterOperators(kind: SpreadsheetFieldKind): readonly SpreadsheetFilterOperator[] {
  return kind === "number" ? ["eq", "gt", "lt"] : ["contains", "eq"];
}

/** A typed figure as a number, or `null` when it does not read as one. */
export function spreadsheetFilterNumber(text: string): number | null {
  const trimmed = text.trim();
  const value = Number(trimmed.replaceAll(",", ""));
  return trimmed === "" || !Number.isFinite(value) ? null : value;
}

/** The filter as the server's condition, or `null` while it is not complete (no value, or no number). */
export function spreadsheetFilterCondition(
  filter: SpreadsheetFilter | null,
  columns: readonly SpreadsheetQueryColumn[],
): GridFilterCondition | null {
  if (filter === null) return null;
  const column = columns.find((candidate: SpreadsheetQueryColumn): boolean => candidate.columnId === filter.columnId);
  const text = filter.value.trim();
  if (column === undefined || text === "") return null;
  if (column.kind === "text") {
    return filter.operator === "contains"
      ? { kind: "condition", field: column.field, operator: "contains", value: text }
      : { kind: "condition", field: column.field, operator: "eq", value: text };
  }
  const value = spreadsheetFilterNumber(text);
  if (value === null) return null;
  if (filter.operator === "gt" || filter.operator === "lt")
    return { kind: "condition", field: column.field, operator: filter.operator, value };
  return { kind: "condition", field: column.field, operator: "eq", value };
}

/**
 * What goes to the server: the sort (empty values last), the filter as one condition, the search, and the first
 * `pageSize` rows. A sort or filter on a column the server cannot read is left out.
 */
export function spreadsheetGridQuery(query: SpreadsheetQuery, options: SpreadsheetQueryOptions, pageSize: number): GridQuery {
  const { sort } = query;
  const sorted = options.sortable.find((column: SpreadsheetQueryColumn): boolean => column.columnId === sort?.columnId);
  const condition = spreadsheetFilterCondition(query.filter, options.filterable);
  return {
    sorting: sorted === undefined || sort === null ? [] : [{ field: sorted.field, direction: sort.direction, nulls: "last" }],
    filter: condition === null ? null : { kind: "group", combinator: "and", children: [condition] },
    search: options.search ? query.search.trim() : "",
    pagination: { kind: "offset", pageIndex: 0, pageSize },
    grouping: [],
  };
}

/** The menus' value of "no sort" and "no filter". */
export const SPREADSHEET_NO_CHOICE = "";

/** The sort menu's value of a sort: its direction and column, or no choice. */
export function spreadsheetSortValue(sort: SpreadsheetSort | null): string {
  return sort === null ? SPREADSHEET_NO_CHOICE : `${sort.direction}:${sort.columnId}`;
}

/** The query with the sort a menu `value` names; no choice, or a column the server cannot order, is no sort. */
export function spreadsheetWithSort(
  query: SpreadsheetQuery,
  columns: readonly SpreadsheetQueryColumn[],
  value: string | null,
): SpreadsheetQuery {
  const chosen = value ?? SPREADSHEET_NO_CHOICE;
  const columnId = chosen.slice(chosen.indexOf(":") + 1);
  const known = columns.some((column: SpreadsheetQueryColumn): boolean => column.columnId === columnId);
  const direction: GridSortDirection = chosen.startsWith("desc:") ? "desc" : "asc";
  return { ...query, sort: known ? { columnId, direction } : null };
}

/** The column the filter tests, when the server can test it. */
export function spreadsheetFilterColumn(
  query: SpreadsheetQuery,
  columns: readonly SpreadsheetQueryColumn[],
): SpreadsheetQueryColumn | undefined {
  const { filter } = query;
  return filter === null
    ? undefined
    : columns.find((column: SpreadsheetQueryColumn): boolean => column.columnId === filter.columnId);
}

/** The query filtering by the column a menu `value` names, with its kind's first test and the words kept; else no filter. */
export function spreadsheetWithFilterColumn(
  query: SpreadsheetQuery,
  columns: readonly SpreadsheetQueryColumn[],
  value: string | null,
): SpreadsheetQuery {
  const column = columns.find((candidate: SpreadsheetQueryColumn): boolean => candidate.columnId === value);
  if (column === undefined) return { ...query, filter: null };
  const operator: SpreadsheetFilterOperator = column.kind === "number" ? "eq" : "contains";
  return { ...query, filter: { columnId: column.columnId, operator, value: query.filter?.value ?? "" } };
}

/** The query with the test a menu `value` names, when the filter's column offers it; else the query as it was. */
export function spreadsheetWithOperator(
  query: SpreadsheetQuery,
  columns: readonly SpreadsheetQueryColumn[],
  value: string | null,
): SpreadsheetQuery {
  const column = spreadsheetFilterColumn(query, columns);
  const operator =
    column === undefined ? undefined : spreadsheetFilterOperators(column.kind).find((candidate) => candidate === value);
  return query.filter === null || operator === undefined ? query : { ...query, filter: { ...query.filter, operator } };
}

/** Whether the filter tests a number column with words that do not read as a number. */
export function spreadsheetFilterNeedsNumber(query: SpreadsheetQuery, columns: readonly SpreadsheetQueryColumn[]): boolean {
  const value = query.filter?.value.trim() ?? "";
  return spreadsheetFilterColumn(query, columns)?.kind === "number" && value !== "" && spreadsheetFilterNumber(value) === null;
}
