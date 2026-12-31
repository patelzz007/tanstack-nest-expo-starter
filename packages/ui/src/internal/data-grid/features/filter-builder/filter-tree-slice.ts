// Where the filter builder's tree lives in the grid's state (#51, FIL-012, FIL-013): one entry of the `columnFilters`
// slice the filtering feature owns, under the reserved id `__filter`, whose value is a whole `GridFilterGroup`. A
// column filter can say only "this column is that", so a tree of AND and OR groups across columns needs an entry of
// its own; keeping it in the same slice means saved views, the address bar and controlled state carry it with the
// other filters, and clearing the filters clears it too. No column has the id, so TanStack's own filtering passes it
// by; the builder's row model applies it to local rows and `gridQueryOf` sends it to a server.

import { type GridFilterGroup, GridFilterGroupSchema } from "@repo/contracts";
import type { ColumnFilter, ColumnFiltersState } from "@tanstack/react-table";

/** The reserved column-filter id of the filter builder's tree. */
export const GRID_FILTER_TREE_ID = "__filter";

/** Whether a column filter is the builder's tree entry. */
export function isFilterTreeEntry(filter: ColumnFilter): boolean {
  return filter.id === GRID_FILTER_TREE_ID;
}

/** The tree in the column filters, or `null` when there is none or its value is not a filter the contract allows. */
export function filterTreeOf(columnFilters: readonly ColumnFilter[]): GridFilterGroup | null {
  const entry = columnFilters.find(isFilterTreeEntry);
  const parsed = entry === undefined ? null : GridFilterGroupSchema.safeParse(entry.value);
  return parsed?.success === true ? parsed.data : null;
}

/** The column filters with the tree set (in the tree's own place, or last), or taken out with `null`. */
export function withFilterTree(columnFilters: ColumnFiltersState, tree: GridFilterGroup | null): ColumnFiltersState {
  const at = columnFilters.findIndex(isFilterTreeEntry);
  if (tree === null) return columnFilters.filter((filter: ColumnFilter): boolean => !isFilterTreeEntry(filter));
  const entry: ColumnFilter = { id: GRID_FILTER_TREE_ID, value: tree };
  if (at === -1) return [...columnFilters, entry];
  return columnFilters.map((filter: ColumnFilter, index: number): ColumnFilter => (index === at ? entry : filter));
}
