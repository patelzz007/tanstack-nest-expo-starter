// The grid query a server table sends (ADR-0034): the state's sorting, column filters, search and page, in the wire
// contract's shape. A column filter the contract cannot carry (an id the wire refuses, an empty value, a value of
// another shape) is left out with a warning instead of breaking the load (ADR-0039).

import {
  type GridFilterCondition,
  GridFilterConditionSchema,
  type GridFilterGroup,
  type GridQuery,
  GridSortSchema,
  type GridSort,
  GRID_FILTER_MAX_CHILDREN,
} from "@repo/contracts";
import { gridWarning, type GridWarnings } from "@repo/ui-kit-logic";
import type { ColumnFilter, ColumnSort } from "@tanstack/react-table";
import { z } from "zod";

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

/** The column filters as one `and` group, or `null` when none can be sent. */
function filterOf(filters: readonly ColumnFilter[], warnings: GridWarnings): GridFilterGroup | null {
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
  const kept = conditions.slice(0, GRID_FILTER_MAX_CHILDREN);
  return kept.length === 0 ? null : { kind: "group", combinator: "and", children: kept };
}

/** The wire sort order, each column with its explicit place for empty values. */
function sortingOf(sorting: readonly ColumnSort[], nullsOf: (columnId: string) => GridNullOrder): readonly GridSort[] {
  return sorting.flatMap((sort: ColumnSort): readonly GridSort[] => {
    const parsed = GridSortSchema.safeParse({ field: sort.id, direction: sort.desc ? "desc" : "asc", nulls: nullsOf(sort.id) });
    return parsed.success ? [parsed.data] : [];
  });
}

/** The query a server table asks for, from its state. */
export function gridQueryOf(state: GridState, nullsOf: (columnId: string) => GridNullOrder, warnings: GridWarnings): GridQuery {
  return {
    sorting: [...sortingOf(state.sorting, nullsOf)],
    filter: filterOf(state.columnFilters, warnings),
    search: state.globalFilter.trim(),
    pagination: state.pagination,
    grouping: [],
  };
}

/**
 * The identity of the rows a query matches: its filter and its search, not its order or page. Selecting "everything
 * matching" is tied to it, and a new identity resets the selection (answer 56). The query track's `gridQueryKey`
 * replaces this when the tracks join.
 */
export function gridMatchKey(query: Pick<GridQuery, "filter" | "search">): string {
  return JSON.stringify({ filter: query.filter, search: query.search });
}
