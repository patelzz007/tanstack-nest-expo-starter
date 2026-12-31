// Builders the selection tests share: a layout of `r0…` rows and `c0…` columns, and a cell that must exist.

import { gridCellAt, type GridCellRef } from "../cell-selection";
import { createGridSelectionLayout, type GridSelectionLayout } from "../selection-layout";

/** The ids `prefix0` … `prefix{count - 1}`. */
export function ids(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${String(index)}`);
}

/** A layout of `rows` rows and `columns` columns, optionally with pinned columns. */
export function layoutOf(rows: number, columns: number, pinnedStart = 0, pinnedEnd = 0): GridSelectionLayout {
  return createGridSelectionLayout({
    rowIds: ids("r", rows),
    columnIds: ids("c", columns),
    pinnedStartColumnCount: pinnedStart,
    pinnedEndColumnCount: pinnedEnd,
  });
}

/** The cell at a pair of indices, which the test knows is there. */
export function at(layout: GridSelectionLayout, rowIndex: number, columnIndex: number): GridCellRef {
  const cell = gridCellAt(layout, rowIndex, columnIndex);
  if (cell === null) {
    throw new Error(`no cell at ${String(rowIndex)}, ${String(columnIndex)}`);
  }
  return cell;
}
