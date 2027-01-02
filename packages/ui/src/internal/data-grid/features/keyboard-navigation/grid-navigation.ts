// Where a key moves the active cell of a DataTable in grid mode (spec §5.12 keyboard navigation, the WAI-ARIA grid
// pattern). The key is read by the spreadsheet's key map (`resolveGridKey` in `@repo/ui-kit-logic`), so the table and
// the sheet agree on every key, the platform's shortcut modifier and right-to-left arrows. This applies the map's
// navigation commands to a position. Pure: positions are 0-based over the navigable rows (the header rows, then the
// shown rows) and the visible leaf columns. The renderer turns positions into cells and mounts what a window has not.

import type { GridKeyCommand, GridKeyMotion } from "@repo/ui-kit-logic";

/** A cell's place in the navigable grid. */
export interface GridCellPosition {
  readonly row: number;
  readonly column: number;
}

/** The navigable grid's size and how a page moves. */
export interface GridNavigationBounds {
  readonly rows: number;
  readonly columns: number;
  /** Rows a PageUp or PageDown moves. */
  readonly pageRows: number;
}

/** Keeps `value` within `0` and `size - 1`. */
function clampIndex(value: number, size: number): number {
  return Math.min(Math.max(value, 0), Math.max(size - 1, 0));
}

/** A position moved by `rows` and `columns`, kept inside the grid. */
function moved(position: GridCellPosition, bounds: GridNavigationBounds, rows: number, columns: number): GridCellPosition {
  return {
    row: clampIndex(position.row + rows, bounds.rows),
    column: clampIndex(position.column + columns, bounds.columns),
  };
}

/** One step of a direction, as rows and columns. */
const STEPS = {
  up: { rows: -1, columns: 0 },
  down: { rows: 1, columns: 0 },
  left: { rows: 0, columns: -1 },
  right: { rows: 0, columns: 1 },
} satisfies Record<string, { readonly rows: number; readonly columns: number }>;

/**
 * Where a motion goes. A table has no empty cells to stop at, so the edge of the data is the edge of the grid: the
 * first or last row or column.
 */
function motionTarget(motion: GridKeyMotion, position: GridCellPosition, bounds: GridNavigationBounds): GridCellPosition {
  switch (motion.unit) {
    case "cell": {
      const step = STEPS[motion.direction];
      return moved(position, bounds, step.rows, step.columns);
    }
    case "data-edge": {
      const step = STEPS[motion.direction];
      return moved(position, bounds, step.rows * bounds.rows, step.columns * bounds.columns);
    }
    case "row-start":
      return { row: position.row, column: 0 };
    case "row-end":
      return { row: position.row, column: bounds.columns - 1 };
    case "sheet-start":
      return { row: 0, column: 0 };
    case "sheet-end":
      return { row: bounds.rows - 1, column: bounds.columns - 1 };
  }
}

/**
 * Where a key command moves the active cell from `position`, or `null` when the table does not navigate on it (so the
 * browser or the cell's control has the key). Arrows move one cell and, with the shortcut modifier, to the grid's
 * edge; PageUp and PageDown a page of rows; Home and End to the row's first and last cell, and with the modifier to
 * the grid's first and last cell. With Shift the same moves apply: a table selects rows, not ranges of cells. Nothing
 * moves past an edge.
 */
export function nextGridPosition(
  command: GridKeyCommand,
  position: GridCellPosition,
  bounds: GridNavigationBounds,
): GridCellPosition | null {
  if (bounds.rows === 0 || bounds.columns === 0) return null;
  const from = moved(position, bounds, 0, 0);
  if (command.type === "move") return motionTarget(command.motion, from, bounds);
  if (command.type === "page") return moved(from, bounds, command.direction === "up" ? -bounds.pageRows : bounds.pageRows, 0);
  return null;
}
