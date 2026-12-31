// The spreadsheet's cell selection (spec §5.7 "Selection"): one cell, a rectangular range, several ranges, whole rows,
// whole columns and everything, each range with an anchor (where it started) and a focus (the corner that moves), plus
// the active cell that typing edits. Pure and immutable; every operation takes a `GridSelectionLayout` and returns a
// new selection.
//
// **Invariants** (held by every function here, and checked by `isValidGridCellSelection` in the property tests):
// a range always contains its anchor and its focus; the active cell is inside the last (active) range; every cell's
// index is the index of its id in the layout.

import { itemAt } from "../../list/item-at";
import type { GridSelectionLayout } from "./selection-layout";

/** One cell, by id and by its index in the layout's display order. */
export interface GridCellRef {
  readonly rowId: string;
  readonly columnId: string;
  readonly rowIndex: number;
  readonly columnIndex: number;
}

/**
 * What a range spans: the rectangle between anchor and focus (`cells`), every column of the rows between them
 * (`rows`), every row of the columns between them (`columns`), or the whole grid (`all`).
 */
export type GridRangeKind = "cells" | "rows" | "columns" | "all";

/** One range of a selection. */
export interface GridCellRange {
  readonly kind: GridRangeKind;
  readonly anchor: GridCellRef;
  readonly focus: GridCellRef;
}

/** A selection: at least one range (the last is the active one) and the active cell. `null` stands for "nothing". */
export interface GridCellSelection {
  readonly ranges: readonly [GridCellRange, ...GridCellRange[]];
  readonly active: GridCellRef;
}

/** A range's rectangle, as inclusive indices. */
export interface GridRangeBounds {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** The ids a range covers, in display order: what a copy serialises and a fill or a clear writes to. */
export interface GridCellBlock {
  readonly rowIds: readonly string[];
  readonly columnIds: readonly string[];
}

/** A one-step direction. */
export type GridDirection = "up" | "down" | "left" | "right";

/** Where Tab, Shift+Tab, Enter and Shift+Enter send the active cell. */
export type GridAdvanceDirection = "next-column" | "previous-column" | "next-row" | "previous-row";

/**
 * How the focus moves: by cells, by a page of rows, to the edge of the data (Ctrl/Cmd+arrow), to the start or end of
 * the row (Home, End), or to the first or last cell of the grid (Ctrl/Cmd+Home, Ctrl/Cmd+End).
 */
export type GridMotion =
  | { readonly unit: "cell"; readonly direction: GridDirection }
  | { readonly unit: "page"; readonly direction: "up" | "down"; readonly rows: number }
  | { readonly unit: "data-edge"; readonly direction: GridDirection }
  | { readonly unit: "row-start" }
  | { readonly unit: "row-end" }
  | { readonly unit: "sheet-start" }
  | { readonly unit: "sheet-end" };

/** Whether a cell holds nothing, for Ctrl/Cmd+arrow. Without one, Ctrl/Cmd+arrow goes to the edge of the grid. */
export type GridCellEmptiness = (rowIndex: number, columnIndex: number) => boolean;

/** The most ranges one selection keeps (a bound on input, spec §10). Adding one more drops the oldest. */
export const GRID_MAX_SELECTION_RANGES = 64;

/** The cell at a pair of indices, or `null` when either is outside the layout. */
export function gridCellAt(layout: GridSelectionLayout, rowIndex: number, columnIndex: number): GridCellRef | null {
  const rowId = layout.rowIds.at(rowIndex);
  const columnId = layout.columnIds.at(columnIndex);
  if (rowId === undefined || columnId === undefined || rowIndex < 0 || columnIndex < 0) {
    return null;
  }
  return { rowId, columnId, rowIndex, columnIndex };
}

/** The cell with a pair of ids, or `null` when the layout has no such row or column. */
export function gridCellById(layout: GridSelectionLayout, rowId: string, columnId: string): GridCellRef | null {
  const rowIndex = layout.rowIndexById.get(rowId);
  const columnIndex = layout.columnIndexById.get(columnId);
  if (rowIndex === undefined || columnIndex === undefined) {
    return null;
  }
  return { rowId, columnId, rowIndex, columnIndex };
}

/**
 * The cell at indices the caller keeps inside a layout that has cells. `fallback`'s ids stand in for an id the layout
 * lacks, which such indices never meet.
 */
function cellAt(layout: GridSelectionLayout, rowIndex: number, columnIndex: number, fallback: GridCellRef): GridCellRef {
  return {
    rowId: itemAt(layout.rowIds, rowIndex, fallback.rowId),
    columnId: itemAt(layout.columnIds, columnIndex, fallback.columnId),
    rowIndex,
    columnIndex,
  };
}

/** The cell nearest to a pair of indices in a layout that has cells: each index is clamped into it. */
function clampedCell(layout: GridSelectionLayout, rowIndex: number, columnIndex: number, fallback: GridCellRef): GridCellRef {
  return cellAt(
    layout,
    Math.min(Math.max(rowIndex, 0), layout.rowIds.length - 1),
    Math.min(Math.max(columnIndex, 0), layout.columnIds.length - 1),
    fallback,
  );
}

/** The active (last) range of a selection. */
export function activeGridRange(selection: GridCellSelection): GridCellRange {
  const [first] = selection.ranges;
  return itemAt(selection.ranges, -1, first);
}

/** A range's rectangle in the layout. */
export function gridRangeBounds(range: GridCellRange, layout: GridSelectionLayout): GridRangeBounds {
  const wholeRows = range.kind === "rows" || range.kind === "all";
  const wholeColumns = range.kind === "columns" || range.kind === "all";
  return {
    top: wholeColumns ? 0 : Math.min(range.anchor.rowIndex, range.focus.rowIndex),
    bottom: wholeColumns ? layout.rowIds.length - 1 : Math.max(range.anchor.rowIndex, range.focus.rowIndex),
    left: wholeRows ? 0 : Math.min(range.anchor.columnIndex, range.focus.columnIndex),
    right: wholeRows ? layout.columnIds.length - 1 : Math.max(range.anchor.columnIndex, range.focus.columnIndex),
  };
}

/** Whether a rectangle holds a pair of indices. */
export function gridBoundsContain(bounds: GridRangeBounds, rowIndex: number, columnIndex: number): boolean {
  return rowIndex >= bounds.top && rowIndex <= bounds.bottom && columnIndex >= bounds.left && columnIndex <= bounds.right;
}

/** A selection of one cell. */
export function selectGridCell(cell: GridCellRef): GridCellSelection {
  return { ranges: [{ kind: "cells", anchor: cell, focus: cell }], active: cell };
}

/** A selection whose ranges are `ranges` (at most `GRID_MAX_SELECTION_RANGES`, the newest kept) and active cell `active`. */
function withRanges(ranges: readonly GridCellRange[], last: GridCellRange, active: GridCellRef): GridCellSelection {
  const kept = ranges.slice(-(GRID_MAX_SELECTION_RANGES - 1));
  const first = kept.at(0);
  return { ranges: first === undefined ? [last] : [first, ...kept.slice(1), last], active };
}

/** The selection with its active range replaced. The active cell stays when the new range holds it, else it is the anchor. */
function replaceActiveRange(selection: GridCellSelection, layout: GridSelectionLayout, range: GridCellRange): GridCellSelection {
  const active = gridBoundsContain(gridRangeBounds(range, layout), selection.active.rowIndex, selection.active.columnIndex)
    ? selection.active
    : range.anchor;
  return withRanges(selection.ranges.slice(0, -1), range, active);
}

/**
 * Shift+click, a drag, or Shift+arrow: the active range now reaches `cell`, from the same anchor. Whole rows stay whole
 * rows and whole columns stay whole columns; "everything" becomes a rectangle from its anchor.
 */
export function extendGridSelection(
  selection: GridCellSelection,
  layout: GridSelectionLayout,
  cell: GridCellRef,
): GridCellSelection {
  const range = activeGridRange(selection);
  const kind = range.kind === "all" ? "cells" : range.kind;
  return replaceActiveRange(selection, layout, { kind, anchor: range.anchor, focus: cell });
}

/** Ctrl/Cmd+click: a new one-cell range beside the others, which becomes the active one. */
export function addGridRange(selection: GridCellSelection, cell: GridCellRef): GridCellSelection {
  return withRanges(selection.ranges, { kind: "cells", anchor: cell, focus: cell }, cell);
}

/** A click (or a Shift+click) on a row header: whole rows from `anchor` to `focus`. `anchor` is the active cell. */
export function selectGridRows(anchor: GridCellRef, focus: GridCellRef): GridCellSelection {
  return { ranges: [{ kind: "rows", anchor, focus }], active: anchor };
}

/** A click (or a Shift+click) on a column header: whole columns from `anchor` to `focus`. `anchor` is the active cell. */
export function selectGridColumns(anchor: GridCellRef, focus: GridCellRef): GridCellSelection {
  return { ranges: [{ kind: "columns", anchor, focus }], active: anchor };
}

/** Shift+Space: the active range grows to the whole rows it touches. */
export function selectGridRowsOfSelection(selection: GridCellSelection, layout: GridSelectionLayout): GridCellSelection {
  const range = activeGridRange(selection);
  return replaceActiveRange(selection, layout, { ...range, kind: range.kind === "columns" ? "all" : "rows" });
}

/** Ctrl/Cmd+Space: the active range grows to the whole columns it touches. */
export function selectGridColumnsOfSelection(selection: GridCellSelection, layout: GridSelectionLayout): GridCellSelection {
  const range = activeGridRange(selection);
  return replaceActiveRange(selection, layout, { ...range, kind: range.kind === "rows" ? "all" : "columns" });
}

/**
 * Ctrl/Cmd+A: everything. The anchor is the first cell, the focus the last, and the active cell stays where it was.
 * `null` when the layout has no cell.
 */
export function selectAllGridCells(layout: GridSelectionLayout, active: GridCellRef | null): GridCellSelection | null {
  const first = gridCellAt(layout, 0, 0);
  const last = gridCellAt(layout, layout.rowIds.length - 1, layout.columnIds.length - 1);
  if (first === null || last === null) {
    return null;
  }
  const current = active === null ? null : gridCellById(layout, active.rowId, active.columnId);
  return { ranges: [{ kind: "all", anchor: first, focus: last }], active: current ?? first };
}

/** The index one step from `index` along an axis of `length`, clamped to it. */
function step(index: number, delta: number, length: number): number {
  return Math.min(Math.max(index + delta, 0), length - 1);
}

/**
 * Excel's Ctrl+arrow along one axis: from a filled cell beside a filled cell, to the last filled cell of that run;
 * otherwise to the next filled cell; and to the edge when there is none.
 */
function dataEdge(index: number, by: number, length: number, isEmpty: (position: number) => boolean): number {
  const edge = by < 0 ? 0 : length - 1;
  if (index === edge) {
    return index;
  }
  if (!isEmpty(index) && !isEmpty(index + by)) {
    let position = index + by;
    while (position !== edge && !isEmpty(position + by)) {
      position += by;
    }
    return position;
  }
  let position = index + by;
  while (position !== edge && isEmpty(position)) {
    position += by;
  }
  return position;
}

/** The row and column delta of a direction. */
function directionDelta(direction: GridDirection): { readonly rows: number; readonly columns: number } {
  if (direction === "up" || direction === "down") {
    return { rows: direction === "up" ? -1 : 1, columns: 0 };
  }
  return { rows: 0, columns: direction === "left" ? -1 : 1 };
}

/** Where a motion takes a cell. */
function moveCell(
  layout: GridSelectionLayout,
  from: GridCellRef,
  motion: GridMotion,
  isEmpty: GridCellEmptiness | undefined,
): GridCellRef {
  const rowCount = layout.rowIds.length;
  const columnCount = layout.columnIds.length;
  let rowIndex = from.rowIndex;
  let columnIndex = from.columnIndex;
  if (motion.unit === "cell") {
    const { rows, columns } = directionDelta(motion.direction);
    rowIndex = step(rowIndex, rows, rowCount);
    columnIndex = step(columnIndex, columns, columnCount);
  } else if (motion.unit === "page") {
    rowIndex = step(rowIndex, (motion.direction === "up" ? -1 : 1) * Math.max(1, Math.floor(motion.rows)), rowCount);
  } else if (motion.unit === "data-edge") {
    const { rows, columns } = directionDelta(motion.direction);
    const empty = isEmpty ?? ((): boolean => true);
    if (rows === 0) {
      columnIndex = dataEdge(columnIndex, columns, columnCount, (position) => empty(rowIndex, position));
    } else {
      rowIndex = dataEdge(rowIndex, rows, rowCount, (position) => empty(position, columnIndex));
    }
  } else if (motion.unit === "row-start" || motion.unit === "row-end") {
    columnIndex = motion.unit === "row-start" ? 0 : columnCount - 1;
  } else {
    rowIndex = motion.unit === "sheet-start" ? 0 : rowCount - 1;
    columnIndex = motion.unit === "sheet-start" ? 0 : columnCount - 1;
  }
  return cellAt(layout, rowIndex, columnIndex, from);
}

/**
 * An arrow, Page Up or Down, Home or End, with or without Ctrl/Cmd: without `extend`, the active cell moves and the
 * selection collapses onto it; with `extend` (Shift), the active range's focus moves and its anchor stays.
 */
export function moveGridSelection(
  selection: GridCellSelection,
  layout: GridSelectionLayout,
  motion: GridMotion,
  extend: boolean,
  isEmpty?: GridCellEmptiness,
): GridCellSelection {
  if (!extend) {
    return selectGridCell(moveCell(layout, selection.active, motion, isEmpty));
  }
  const range = activeGridRange(selection);
  const from = range.kind === "all" ? selection.active : range.focus;
  const anchor = range.kind === "all" ? selection.active : range.anchor;
  const kind = range.kind === "all" ? "cells" : range.kind;
  return replaceActiveRange(selection, layout, { kind, anchor, focus: moveCell(layout, from, motion, isEmpty) });
}

/** The next index of a cycle through `count` positions, forwards or backwards. */
function cycle(position: number, count: number, forwards: boolean): number {
  return (position + (forwards ? 1 : -1) + count) % count;
}

/** Tab, Shift+Tab, Enter or Shift+Enter when only one cell is selected: the next cell, wrapping across rows for Tab. */
function advanceSingle(layout: GridSelectionLayout, from: GridCellRef, direction: GridAdvanceDirection): GridCellRef {
  const columnCount = layout.columnIds.length;
  if (direction === "next-row" || direction === "previous-row") {
    return moveCell(layout, from, { unit: "cell", direction: direction === "next-row" ? "down" : "up" }, undefined);
  }
  const flat = from.rowIndex * columnCount + from.columnIndex + (direction === "next-column" ? 1 : -1);
  const bounded = Math.min(Math.max(flat, 0), layout.rowIds.length * columnCount - 1);
  return cellAt(layout, Math.floor(bounded / columnCount), bounded % columnCount, from);
}

/**
 * Tab and Enter (and their Shift forms). With one cell selected, the active cell moves: Tab across the row and on to
 * the next row, Enter down the column, both stopping at the grid's edge. With a larger active range, the active cell
 * cycles inside it (Tab row by row, Enter column by column) and the selection stays, as in Excel.
 */
export function advanceGridActiveCell(
  selection: GridCellSelection,
  layout: GridSelectionLayout,
  direction: GridAdvanceDirection,
): GridCellSelection {
  const bounds = gridRangeBounds(activeGridRange(selection), layout);
  const width = bounds.right - bounds.left + 1;
  const height = bounds.bottom - bounds.top + 1;
  if (selection.ranges.length === 1 && width === 1 && height === 1) {
    return selectGridCell(advanceSingle(layout, selection.active, direction));
  }
  const forwards = direction === "next-column" || direction === "next-row";
  const rowOffset = selection.active.rowIndex - bounds.top;
  const columnOffset = selection.active.columnIndex - bounds.left;
  const byRow = direction === "next-column" || direction === "previous-column";
  const position = byRow ? rowOffset * width + columnOffset : columnOffset * height + rowOffset;
  const next = cycle(position, width * height, forwards);
  const rowIndex = bounds.top + (byRow ? Math.floor(next / width) : next % height);
  const columnIndex = bounds.left + (byRow ? next % width : Math.floor(next / height));
  return { ranges: selection.ranges, active: cellAt(layout, rowIndex, columnIndex, selection.active) };
}

/** A cell re-read in a layout that has cells: by its id when the id is still there, else at its old index, clamped. */
function reconcileCell(layout: GridSelectionLayout, cell: GridCellRef): GridCellRef {
  const rowIndex = layout.rowIndexById.get(cell.rowId) ?? cell.rowIndex;
  const columnIndex = layout.columnIndexById.get(cell.columnId) ?? cell.columnIndex;
  return clampedCell(layout, rowIndex, columnIndex, cell);
}

/**
 * The selection after the rows or columns changed (a sort, a filter, a deleted row, a hidden column): each cell follows
 * its id, and a cell whose row or column is gone moves to the nearest one still there. `null` when no cell is left.
 */
export function reconcileGridSelection(selection: GridCellSelection, layout: GridSelectionLayout): GridCellSelection | null {
  if (layout.rowIds.length === 0 || layout.columnIds.length === 0) {
    return null;
  }
  const reconcileRange = (range: GridCellRange): GridCellRange => ({
    kind: range.kind,
    anchor: reconcileCell(layout, range.anchor),
    focus: reconcileCell(layout, range.focus),
  });
  const [first, ...rest] = selection.ranges;
  const ranges = [reconcileRange(first), ...rest.map(reconcileRange)];
  const last = itemAt(ranges, -1, reconcileRange(first));
  const active = reconcileCell(layout, selection.active);
  const holdsActive = gridBoundsContain(gridRangeBounds(last, layout), active.rowIndex, active.columnIndex);
  return withRanges(ranges.slice(0, -1), last, holdsActive ? active : last.anchor);
}

/** Whether a cell is in any range of the selection. */
export function isGridCellSelected(
  selection: GridCellSelection | null,
  layout: GridSelectionLayout,
  rowIndex: number,
  columnIndex: number,
): boolean {
  return (
    selection !== null &&
    selection.ranges.some((range) => gridBoundsContain(gridRangeBounds(range, layout), rowIndex, columnIndex))
  );
}

/** The ids a range covers, in display order. */
export function gridRangeBlock(range: GridCellRange, layout: GridSelectionLayout): GridCellBlock {
  const bounds = gridRangeBounds(range, layout);
  return {
    rowIds: layout.rowIds.slice(bounds.top, bounds.bottom + 1),
    columnIds: layout.columnIds.slice(bounds.left, bounds.right + 1),
  };
}

/** How many cells the selection covers (overlapping ranges count each time), for the selection bar. */
export function gridSelectionCellCount(selection: GridCellSelection, layout: GridSelectionLayout): number {
  return selection.ranges.reduce((total, range): number => {
    const bounds = gridRangeBounds(range, layout);
    return total + (bounds.bottom - bounds.top + 1) * (bounds.right - bounds.left + 1);
  }, 0);
}

/** Whether a cell's ids and indices agree with the layout. */
function isConsistentCell(layout: GridSelectionLayout, cell: GridCellRef): boolean {
  return layout.rowIndexById.get(cell.rowId) === cell.rowIndex && layout.columnIndexById.get(cell.columnId) === cell.columnIndex;
}

/**
 * Whether a selection keeps every invariant in a layout: each range contains its anchor and focus, every cell's ids
 * and indices agree with the layout, and the active cell is in the active range.
 */
export function isValidGridCellSelection(selection: GridCellSelection, layout: GridSelectionLayout): boolean {
  const rangesHold = selection.ranges.every((range): boolean => {
    const bounds = gridRangeBounds(range, layout);
    return (
      isConsistentCell(layout, range.anchor) &&
      isConsistentCell(layout, range.focus) &&
      gridBoundsContain(bounds, range.anchor.rowIndex, range.anchor.columnIndex) &&
      gridBoundsContain(bounds, range.focus.rowIndex, range.focus.columnIndex)
    );
  });
  const bounds = gridRangeBounds(activeGridRange(selection), layout);
  return (
    rangesHold &&
    selection.ranges.length <= GRID_MAX_SELECTION_RANGES &&
    isConsistentCell(layout, selection.active) &&
    gridBoundsContain(bounds, selection.active.rowIndex, selection.active.columnIndex)
  );
}
