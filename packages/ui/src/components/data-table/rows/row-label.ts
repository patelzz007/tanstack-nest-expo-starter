// What the row features call a row in accessible names and announcements ("Expand Chen", "Details for Chen"). A row's
// name is the text of its first data cell, the first visible cell of a column that reads a value; the columns the
// features add read none. A grid whose first column is not a good name passes its own `rowLabel`.

import { gridVisibleCells } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import { isBigIntValue, isBooleanValue, isNumberValue, isText } from "@repo/ui/lib/core/guards";
import type { Cell, CellData, Row, RowData } from "@tanstack/react-table";

/** Names a row in words, for any row type; read its values with `row.getValue`. */
export type GridRowLabel = <TData extends RowData>(row: Row<GridTableFeatures, TData>) => string;

/** Says something about one row, for any row type, such as whether it can open. */
export type GridRowPredicate = <TData extends RowData>(row: Row<GridTableFeatures, TData>) => boolean;

/** A cell value as text, or `null` when it is empty or not a plain value. */
export function gridCellText(value: CellData): string | null {
  if (isText(value)) return value.trim() === "" ? null : value;
  if (isNumberValue(value) || isBigIntValue(value) || isBooleanValue(value)) return String(value);
  return null;
}

/** The row's name: its first data cell's text, or its id when that cell is empty. */
export function gridRowLabel<TData extends RowData>(row: Row<GridTableFeatures, TData>): string {
  const cell = gridVisibleCells(row).find(
    (each: Cell<GridTableFeatures, TData>): boolean => each.column.accessorFn !== undefined,
  );
  return (cell === undefined ? null : gridCellText(cell.getValue<CellData>())) ?? row.id;
}
