// The grid query a server table sends (ADR-0034): the state's sorting, column filters (with the filter builder's tree,
// kept as one reserved column-filter entry), search and page, in the wire contract's shape. A column filter the
// contract cannot carry (an id the wire refuses, an empty value, a value of another shape) is left out with a warning
// instead of breaking the load (ADR-0039).

import {
  type GridFilterCondition,
  GridFilterConditionSchema,
  type GridFilterGroup,
  GridFilterGroupSchema,
  type GridQuery,
  GridSortSchema,
  type GridSort,
  GRID_FILTER_MAX_CHILDREN,
  GRID_MAX_SEARCH_LENGTH,
  GRID_MAX_SORTS,
} from "@repo/contracts";
import { gridWarning, type GridWarnings } from "@repo/ui-kit-logic";
import type { ColumnFilter, ColumnSort } from "@tanstack/react-table";
import { z } from "zod";

import { filterTreeOf, GRID_FILTER_TREE_ID, isFilterTreeEntry } from "../features/filter-builder/filter-tree-slice";
import type { GridState } from "../grid-state";
import type { GridNullOrder } from "../grid-types";

const TextValueSchema = z.string();
const ScalarValueSchema = z.union([z.number(), z.boolean()]);
const SetValueSchema = z.array(z.union([z.string(), z.number()]));
/** A date range as the filtering feature keeps it: epoch milliseconds, `from` included and `to` excluded. */
const RangeValueSchema = z.strictObject({ from: z.number().finite().nullable(), to: z.number().finite().nullable() });

/**
 * The wire conditions of one column filter, or `null` when it cannot be sent: text is "contains", a number or boolean
 * is "equals", a list is "in", and a date range is "gte" its start and "lt" its end (the contract's calendar-day rule,
 * ADR-0038), so an open range sends one bound and an empty one none.
 */
function conditionsOf(filter: ColumnFilter): readonly GridFilterCondition[] | null {
  const range = RangeValueSchema.safeParse(filter.value);
  if (range.success) {
    const bounds = [
      { operator: "gte", value: range.data.from },
      { operator: "lt", value: range.data.to },
    ].flatMap((bound: { readonly operator: string; readonly value: number | null }): readonly object[] =>
      bound.value === null ? [] : [{ kind: "condition", field: filter.id, ...bound }],
    );
    const conditions: GridFilterCondition[] = [];
    for (const bound of bounds) {
      const parsed = GridFilterConditionSchema.safeParse(bound);
      if (!parsed.success) return null;
      conditions.push(parsed.data);
    }
    return conditions;
  }
  const text = TextValueSchema.safeParse(filter.value);
  const scalar = ScalarValueSchema.safeParse(filter.value);
  const set = SetValueSchema.safeParse(filter.value);
  const candidate = text.success
    ? { kind: "condition", field: filter.id, operator: "contains", value: text.data.trim() }
    : scalar.success
      ? { kind: "condition", field: filter.id, operator: "eq", value: scalar.data }
      : set.success
        ? { kind: "condition", field: filter.id, operator: "in", values: set.data }
        : null;
  const parsed = GridFilterConditionSchema.safeParse(candidate);
  return parsed.success ? [parsed.data] : null;
}

/** `items` cut to `limit`, with a warning about `subject` when that left some out. */
function bounded<TItem>(items: readonly TItem[], limit: number, subject: string, warnings: GridWarnings): readonly TItem[] {
  if (items.length > limit) {
    warnings.warn(
      gridWarning("invalid-option", subject, `A server query carries at most ${String(limit)} of these; the rest are left out.`),
    );
  }
  return items.slice(0, limit);
}

/** The column filters as one `and` group, or `null` when none can be sent. */
function columnFilterOf(filters: readonly ColumnFilter[], warnings: GridWarnings): GridFilterGroup | null {
  const conditions = filters.flatMap((filter: ColumnFilter): readonly GridFilterCondition[] => {
    const sent = conditionsOf(filter);
    if (sent !== null) return sent;
    warnings.warn(
      gridWarning(
        "filter-without-column",
        filter.id,
        `The filter on "${filter.id}" cannot be sent to the server; it is left out.`,
      ),
    );
    return [];
  });
  const kept = bounded(conditions, GRID_FILTER_MAX_CHILDREN, "columnFilters", warnings);
  return kept.length === 0 ? null : { kind: "group", combinator: "and", children: [...kept] };
}

/**
 * The column filters and the filter builder's tree (its reserved entry), joined with AND: the tree's own AND parts
 * join the column filters' directly, so nesting does not grow. A join past the contract's bounds sends the column
 * filters alone, with a warning, so the server never refuses the query.
 */
export function gridFilterOf(filters: readonly ColumnFilter[], warnings: GridWarnings): GridFilterGroup | null {
  const tree = filterTreeOf(filters);
  const columns = columnFilterOf(
    filters.filter((filter: ColumnFilter): boolean => !isFilterTreeEntry(filter)),
    warnings,
  );
  if (tree === null || columns === null) return tree ?? columns;
  const parts = tree.combinator === "and" ? tree.children : [tree];
  const joined = GridFilterGroupSchema.safeParse({ kind: "group", combinator: "and", children: [...columns.children, ...parts] });
  if (joined.success) return joined.data;
  warnings.warn(
    gridWarning(
      "invalid-option",
      GRID_FILTER_TREE_ID,
      "The filter and the column filters together are past what a query carries; the filter is left out.",
    ),
  );
  return columns;
}

/** The wire sort order, each column with its explicit place for empty values. */
function sortingOf(sorting: readonly ColumnSort[], nullsOf: (columnId: string) => GridNullOrder): readonly GridSort[] {
  return sorting.flatMap((sort: ColumnSort): readonly GridSort[] => {
    const parsed = GridSortSchema.safeParse({ field: sort.id, direction: sort.desc ? "desc" : "asc", nulls: nullsOf(sort.id) });
    return parsed.success ? [parsed.data] : [];
  });
}

/** The trimmed search, cut to the contract's length on a whole character, with a warning when it was cut. */
function searchOf(text: string, warnings: GridWarnings): string {
  const trimmed = text.trim();
  if (trimmed.length <= GRID_MAX_SEARCH_LENGTH) return trimmed;
  warnings.warn(
    gridWarning(
      "invalid-option",
      "globalFilter",
      `A server search is at most ${String(GRID_MAX_SEARCH_LENGTH)} characters; it was cut.`,
    ),
  );
  let kept = "";
  for (const character of trimmed) {
    if (kept.length + character.length > GRID_MAX_SEARCH_LENGTH) break;
    kept += character;
  }
  return kept;
}

/**
 * The query a server table asks for, from its state. It stays within the contract's bounds (sorts, filter
 * conditions, search length), leaving out what is past them with a warning, so the server never refuses it.
 */
export function gridQueryOf(state: GridState, nullsOf: (columnId: string) => GridNullOrder, warnings: GridWarnings): GridQuery {
  return {
    sorting: [...bounded(sortingOf(state.sorting, nullsOf), GRID_MAX_SORTS, "sorting", warnings)],
    filter: gridFilterOf(state.columnFilters, warnings),
    search: searchOf(state.globalFilter, warnings),
    pagination: state.pagination,
    grouping: [],
  };
}
