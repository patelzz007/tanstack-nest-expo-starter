// Where a fill reads and writes (spec §5.7 "Fill operations"): Ctrl/Cmd+D and +R, the toolbar's fill up and left, and a
// drag of the fill handle, turned into the FillRange command. The command handler then works out the values; this only
// picks the source and target blocks from the selection, as Excel does.

import {
  gridRangeBounds,
  activeGridRange,
  type GridCellBlock,
  type GridCellSelection,
  type GridRangeBounds,
} from "../selection/cell-selection";
import type { GridSelectionLayout } from "../selection/selection-layout";
import type { GridCommand, GridFillDirection } from "../transactions/commands";
import type { GridFillMode } from "../transactions/fill-series";

/** The ids of the rows and columns between two pairs of inclusive indices. */
function block(layout: GridSelectionLayout, top: number, bottom: number, left: number, right: number): GridCellBlock {
  return { rowIds: layout.rowIds.slice(top, bottom + 1), columnIds: layout.columnIds.slice(left, right + 1) };
}

/** Whether a block has no cell. */
function isEmptyBlock(part: GridCellBlock): boolean {
  return part.rowIds.length === 0 || part.columnIds.length === 0;
}

/** The FillRange command of a source and target, or `null` when either is empty (a fill at the grid's edge). */
function fillCommand(
  direction: GridFillDirection,
  mode: GridFillMode,
  source: GridCellBlock,
  target: GridCellBlock,
): GridCommand | null {
  return isEmptyBlock(source) || isEmptyBlock(target) ? null : { type: "fill-range", direction, mode, source, target };
}

/**
 * The fill of the active range in one direction. Down copies the range's top row into the rest of it (Ctrl/Cmd+D);
 * with one row selected, it copies the row above into it. Up, right (Ctrl/Cmd+R) and left are the same from the
 * other edges. `null` when there is nothing to fill from.
 */
export function gridSelectionFillCommand(
  selection: GridCellSelection,
  layout: GridSelectionLayout,
  direction: GridFillDirection,
  mode: GridFillMode = "copy",
): GridCommand | null {
  const { top, bottom, left, right } = gridRangeBounds(activeGridRange(selection), layout);
  switch (direction) {
    case "down":
      return top === bottom
        ? fillCommand(direction, mode, block(layout, top - 1, top - 1, left, right), block(layout, top, top, left, right))
        : fillCommand(direction, mode, block(layout, top, top, left, right), block(layout, top + 1, bottom, left, right));
    case "up":
      return top === bottom
        ? fillCommand(direction, mode, block(layout, top + 1, top + 1, left, right), block(layout, top, top, left, right))
        : fillCommand(direction, mode, block(layout, bottom, bottom, left, right), block(layout, top, bottom - 1, left, right));
    case "right":
      return left === right
        ? fillCommand(direction, mode, block(layout, top, bottom, left - 1, left - 1), block(layout, top, bottom, left, left))
        : fillCommand(direction, mode, block(layout, top, bottom, left, left), block(layout, top, bottom, left + 1, right));
    case "left":
      return left === right
        ? fillCommand(direction, mode, block(layout, top, bottom, left + 1, left + 1), block(layout, top, bottom, left, left))
        : fillCommand(direction, mode, block(layout, top, bottom, right, right), block(layout, top, bottom, left, right - 1));
  }
}

/** A drag of the fill handle: the direction, the region it would write, and the command. */
export interface GridFillDrag {
  readonly direction: GridFillDirection;
  /** The cells the fill writes, for the drag's outline. */
  readonly target: GridRangeBounds;
  readonly command: GridCommand;
}

/**
 * The fill a drag of the handle from `source` to the cell at (`rowIndex`, `columnIndex`) makes: a series past the
 * source's edge along the axis the pointer has moved further on. `null` while the pointer is still over the source. The
 * indices are a cell of the layout, which the pointer is over.
 */
export function gridFillDrag(
  source: GridRangeBounds,
  layout: GridSelectionLayout,
  rowIndex: number,
  columnIndex: number,
  mode: GridFillMode = "series",
): GridFillDrag | null {
  const below = rowIndex - source.bottom;
  const above = source.top - rowIndex;
  const after = columnIndex - source.right;
  const before = source.left - columnIndex;
  const vertical = Math.max(below, above);
  const horizontal = Math.max(after, before);
  if (vertical <= 0 && horizontal <= 0) {
    return null;
  }
  const from = block(layout, source.top, source.bottom, source.left, source.right);
  let direction: GridFillDirection;
  let target: GridRangeBounds;
  if (vertical >= horizontal) {
    direction = below > 0 ? "down" : "up";
    target =
      direction === "down"
        ? { ...source, top: source.bottom + 1, bottom: rowIndex }
        : { ...source, top: rowIndex, bottom: source.top - 1 };
  } else {
    direction = after > 0 ? "right" : "left";
    target =
      direction === "right"
        ? { ...source, left: source.right + 1, right: columnIndex }
        : { ...source, left: columnIndex, right: source.left - 1 };
  }
  const to = block(layout, target.top, target.bottom, target.left, target.right);
  return { direction, target, command: { type: "fill-range", direction, mode, source: from, target: to } };
}
