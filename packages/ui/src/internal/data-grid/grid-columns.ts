// TanStack's column and cell lists, asked of the features that provide them (architecture §4.1). The table's type has
// every feature's API, because `GridTableFeatures` is the broad registry, but a method exists at runtime only when its
// TanStack feature is registered. These helpers check the registration first and fall back to the core lists.

import { isText } from "@repo/ui/lib/core/guards";
import type { Cell, Column, Row, RowData, Table, TableFeatures } from "@tanstack/react-table";

import type { GridTableFeatures } from "./grid-types";

/** Whether the table registered TanStack's `name` feature. */
export function hasTableFeature<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
  name: keyof TableFeatures & string,
): boolean {
  return Object.keys(table.options.features).includes(name);
}

/** The leaf columns on screen, in display order: all of them when no feature hides any. */
export function gridVisibleLeafColumns<TData extends RowData>(
  table: Table<GridTableFeatures, TData>,
): readonly Column<GridTableFeatures, TData>[] {
  return hasTableFeature(table, "columnVisibilityFeature") ? table.getVisibleLeafColumns() : table.getAllLeafColumns();
}

/** A row's cells on screen, in display order: all of them when no feature hides any. */
export function gridVisibleCells<TData extends RowData>(
  row: Row<GridTableFeatures, TData>,
): readonly Cell<GridTableFeatures, TData>[] {
  return hasTableFeature(row.table, "columnVisibilityFeature") ? row.getVisibleCells() : row.getAllCells();
}

/** A column's name in words, for menus, announcements and exports: `meta.label`, a text header, or the column's id. */
export function gridColumnLabel<TData extends RowData>(column: Column<GridTableFeatures, TData>): string {
  const { header, meta } = column.columnDef;
  return meta?.label ?? (isText(header) ? header : column.id);
}
