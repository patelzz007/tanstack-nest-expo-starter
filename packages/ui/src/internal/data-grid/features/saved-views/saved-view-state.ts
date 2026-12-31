// A saved view's snapshot and the table's state slices, both ways (answer 36, ADR-0033). The slices are TanStack's
// own (sorting, column filters, the global filter, column visibility, order, sizing and pinning) plus the density and
// the grouping; a view restores exactly these. A column filter's value is kept only when it is bounded JSON, since a
// store holds text; one that is not (a function, a `Date`, something too deep) is left out and named, so the caller
// can warn. An empty null order in a view means the grid's own, which a TanStack sort cannot state.

import {
  type GridDensity,
  PreferencesJsonSchema,
  type SavedFilter,
  type SavedSort,
  type SavedViewSnapshot,
} from "@repo/ui-kit-logic";
import type {
  ColumnFilter,
  ColumnFiltersState,
  ColumnOrderState,
  ColumnPinningState,
  ColumnSizingState,
  ColumnSort,
  ColumnVisibilityState,
  SortingState,
} from "@tanstack/react-table";

/** The slices of a grid's state that a saved view restores. */
export interface SavedViewGridState {
  readonly sorting: SortingState;
  readonly columnFilters: ColumnFiltersState;
  readonly globalFilter: string;
  readonly columnVisibility: ColumnVisibilityState;
  readonly columnOrder: ColumnOrderState;
  readonly columnSizing: ColumnSizingState;
  readonly columnPinning: ColumnPinningState;
  readonly density: GridDensity;
  readonly grouping: readonly string[];
}

/** A snapshot of the slices, and the columns whose filter value could not be kept. */
export interface SavedViewSnapshotOfState {
  readonly snapshot: SavedViewSnapshot;
  /** The ids of the columns whose filter was left out, because its value is not bounded JSON. */
  readonly droppedFilters: readonly string[];
}

/** What a view would restore of the grid's state now. */
export function snapshotFromGridState(state: SavedViewGridState): SavedViewSnapshotOfState {
  const droppedFilters: string[] = [];
  const filters = state.columnFilters.flatMap((filter: ColumnFilter): readonly SavedFilter[] => {
    const value = PreferencesJsonSchema.safeParse(filter.value);
    if (value.success) return [{ columnId: filter.id, value: value.data }];
    droppedFilters.push(filter.id);
    return [];
  });
  const sorting = state.sorting.map((sort: ColumnSort): SavedSort => ({
    columnId: sort.id,
    direction: sort.desc ? "desc" : "asc",
    nulls: null,
  }));
  return {
    snapshot: {
      query: { sorting, filters, globalSearch: state.globalFilter },
      layout: {
        columns: {
          order: [...state.columnOrder],
          widths: { ...state.columnSizing },
          visibility: { ...state.columnVisibility },
          pinning: { start: [...state.columnPinning.start], end: [...state.columnPinning.end] },
        },
        density: state.density,
      },
      grouping: [...state.grouping],
    },
    droppedFilters,
  };
}

/** The slices a view restores, `density` falling back to the grid's own when the view keeps none. */
export function gridStateFromSnapshot(snapshot: SavedViewSnapshot, defaultDensity: GridDensity): SavedViewGridState {
  const { query, layout, grouping } = snapshot;
  return {
    sorting: query.sorting.map((sort: SavedSort): ColumnSort => ({ id: sort.columnId, desc: sort.direction === "desc" })),
    columnFilters: query.filters.map((filter: SavedFilter): ColumnFilter => ({ id: filter.columnId, value: filter.value })),
    globalFilter: query.globalSearch,
    columnVisibility: { ...layout.columns.visibility },
    columnOrder: [...layout.columns.order],
    columnSizing: { ...layout.columns.widths },
    columnPinning: { start: [...layout.columns.pinning.start], end: [...layout.columns.pinning.end] },
    density: layout.density ?? defaultDensity,
    grouping: [...grouping],
  };
}
