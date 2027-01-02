// The columns a person manages from the toolbar (hide, show, reorder), in the order the table shows them. A column the
// grid adds for its own controls (the selection checkboxes, the row actions) has no value and cannot be hidden, so it is
// left out; a data column that cannot be hidden is listed, so the person sees it is fixed.

import type { Column, RowData, Table } from "@tanstack/react-table";

import { hasTableFeature } from "../../grid-columns";
import type { GridTableFeatures } from "../../grid-types";

/** Whether the column can be hidden: only when TanStack's column visibility is registered, and the column allows it. */
export function canHideColumn<TData extends RowData>(column: Column<GridTableFeatures, TData>): boolean {
  return hasTableFeature(column.table, "columnVisibilityFeature") && column.getCanHide();
}

/** Whether the column is on screen: always, when nothing can hide columns. */
export function isColumnVisible<TData extends RowData>(column: Column<GridTableFeatures, TData>): boolean {
  return !hasTableFeature(column.table, "columnVisibilityFeature") || column.getIsVisible();
}

/** Whether a person manages the column: it holds data, or it can be hidden. */
export function isManagedColumn<TData extends RowData>(column: Column<GridTableFeatures, TData>): boolean {
  return column.accessorFn !== undefined || canHideColumn(column);
}

/**
 * The leaf columns in display order: the start-pinned block, the unpinned columns in their column order, then the
 * end-pinned block. Hidden columns keep their place.
 */
export function leafColumnsInDisplayOrder<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
): readonly Column<GridTableFeatures, TData>[] {
  const all = table.getAllLeafColumns();
  if (!hasTableFeature(table, "columnPinningFeature")) return all;
  /** The columns pinned to `side`, in the block's order. */
  const block = (side: "start" | "end" | false): readonly Column<GridTableFeatures, TData>[] =>
    all
      .filter((column: Column<GridTableFeatures, TData>): boolean => column.getIsPinned() === side)
      .toSorted(
        (a: Column<GridTableFeatures, TData>, b: Column<GridTableFeatures, TData>): number =>
          a.getPinnedIndex() - b.getPinnedIndex(),
      );
  return [...block("start"), ...block(false), ...block("end")];
}

/** The columns a person manages, in display order. */
export function managedColumns<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
): readonly Column<GridTableFeatures, TData>[] {
  return leafColumnsInDisplayOrder(table).filter(isManagedColumn);
}

/**
 * Whether hiding the column would leave no managed column on screen. The guard keeps at least one, so the table never
 * becomes a header with nothing under it.
 */
export function isLastVisibleColumn<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  column: Column<GridTableFeatures, TData>,
): boolean {
  const visible = managedColumns(table).filter((candidate: Column<GridTableFeatures, TData>): boolean =>
    candidate.getIsVisible(),
  );
  return visible.length === 1 && visible.at(0)?.id === column.id;
}

/** The element id of a grid's Columns menu button, where focus goes after a column hides itself. */
export function columnsMenuTriggerId(gridId: string): string {
  return `${gridId}-columns-menu`;
}
