// The grid's state slices (ADR-0033, architecture §5.1). Every grid has every slice, whatever its features, so a slice
// can be controlled, saved or put in the URL in one way. A slice whose feature is off is simply never read. The slices
// TanStack owns a feature for are handed to TanStack as resolved values; the rest (the selection scope, the density,
// the collapsed column groups) are the grid's own.

import type { GridPagination } from "@repo/contracts";
import { type GridRowSelection, createSelectionScope } from "@repo/ui-kit-logic";
import type {
  ColumnFiltersState,
  ColumnOrderState,
  ColumnPinningState,
  ColumnSizingState,
  ColumnVisibilityState,
  ExpandedState,
  PaginationState,
  RowPinningState,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";

import type { GridSelectionModel } from "./features/selection/selection-model";

/** How much room a row takes (Phase 0 answer 10: `comfortable` is now `default`). */
export type GridDensity = "compact" | "default" | "spacious";

/** The densities, in the order a menu lists them. */
export const GRID_DENSITIES: readonly GridDensity[] = ["compact", "default", "spacious"];

/** Every slice of a grid's state. */
export interface GridState {
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
  /** Offset or cursor pages, as the wire contract has them. */
  readonly pagination: GridPagination;
  readonly columnVisibility: ColumnVisibilityState;
  readonly columnOrder: ColumnOrderState;
  readonly columnSizing: ColumnSizingState;
  readonly columnPinning: ColumnPinningState;
  readonly rowPinning: RowPinningState;
  readonly expanded: ExpandedState;
  /** Which rows are selected: picked ids, or everything the query matches (answer 56). */
  readonly rowSelection: GridRowSelection;
  readonly density: GridDensity;
  /** The ids of the column groups shown collapsed to their first column. */
  readonly collapsedColumnGroups: readonly string[];
}

/** The name of one slice. */
export type GridSliceKey = keyof GridState & string;

/** Every slice, in a fixed order. */
export const GRID_SLICE_KEYS: readonly GridSliceKey[] = [
  "sorting",
  "columnFilters",
  "globalFilter",
  "pagination",
  "columnVisibility",
  "columnOrder",
  "columnSizing",
  "columnPinning",
  "rowPinning",
  "expanded",
  "rowSelection",
  "density",
  "collapsedColumnGroups",
];

/** The rows a page holds when nobody says otherwise. */
export const GRID_DEFAULT_PAGE_SIZE = 10;

/** A grid's state before anything happened, with the consumer's `initialState` over it. */
export function createInitialGridState(initial: Partial<GridState> = {}): GridState {
  return {
    sorting: [],
    columnFilters: [],
    globalFilter: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: GRID_DEFAULT_PAGE_SIZE },
    columnVisibility: {},
    columnOrder: [],
    columnSizing: {},
    columnPinning: { start: [], end: [] },
    rowPinning: { top: [], bottom: [] },
    expanded: {},
    rowSelection: createSelectionScope(""),
    density: "default",
    collapsedColumnGroups: [],
    ...initial,
  };
}

/** TanStack's page state for the grid's pagination: a cursor grid is always on its one loaded page. */
export function tanstackPaginationOf(pagination: GridPagination): PaginationState {
  return pagination.kind === "offset"
    ? { pageIndex: pagination.pageIndex, pageSize: pagination.pageSize }
    : { pageIndex: 0, pageSize: pagination.pageSize };
}

/**
 * The grid's pagination after TanStack changed its page state. An offset grid takes it as it is; a cursor grid only
 * takes a new page size, which starts again from the first page.
 */
export function gridPaginationFrom(previous: GridPagination, next: PaginationState): GridPagination {
  if (previous.kind === "offset") return { kind: "offset", pageIndex: next.pageIndex, pageSize: next.pageSize };
  if (next.pageSize === previous.pageSize) return previous;
  return { kind: "cursor", cursor: null, pageSize: next.pageSize };
}

/** TanStack's row-selection map for the loaded rows: each row the scope holds is ticked. */
export function tanstackRowSelectionOf(
  model: GridSelectionModel,
  scope: GridRowSelection,
  loadedRowIds: readonly string[],
): RowSelectionState {
  // Picked rows keep their tick when they are not loaded, so TanStack's "all selected" counts stay right across pages.
  const ids = scope.kind === "explicit" ? [...scope.ids] : loadedRowIds.filter((id: string) => model.isSelected(scope, id));
  // `fromEntries` defines own properties, so a row id such as `__proto__` is a key like any other.
  return Object.fromEntries(ids.map((id: string): readonly [string, true] => [id, true]));
}

/**
 * The scope after TanStack changed the ticks of the loaded rows: each loaded row whose tick changed is added or taken
 * out. Rows that are not loaded keep their state, so a selection survives paging.
 */
export function gridRowSelectionFrom(
  model: GridSelectionModel,
  scope: GridRowSelection,
  loadedRowIds: readonly string[],
  next: RowSelectionState,
): GridRowSelection {
  const ticked = new Set(Object.keys(next));
  const added = loadedRowIds.filter((id: string): boolean => ticked.has(id) && !model.isSelected(scope, id));
  const removed = loadedRowIds.filter((id: string): boolean => !ticked.has(id) && model.isSelected(scope, id));
  return model.setRows(model.setRows(scope, added, true), removed, false);
}
