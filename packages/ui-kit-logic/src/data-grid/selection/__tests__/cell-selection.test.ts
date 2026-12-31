import { describe, expect, it } from "vite-plus/test";

import {
  activeGridRange,
  addGridRange,
  advanceGridActiveCell,
  extendGridSelection,
  GRID_MAX_SELECTION_RANGES,
  gridCellAt,
  gridCellById,
  gridRangeBlock,
  gridRangeBounds,
  gridSelectionCellCount,
  isGridCellSelected,
  isValidGridCellSelection,
  moveGridSelection,
  reconcileGridSelection,
  selectAllGridCells,
  selectGridCell,
  selectGridColumns,
  selectGridColumnsOfSelection,
  selectGridRows,
  selectGridRowsOfSelection,
  type GridCellSelection,
} from "../cell-selection";
import { createGridSelectionLayout } from "../selection-layout";
import { at, layoutOf } from "./selection-test-kit";

const layout = layoutOf(10, 5);

/** The active cell's indices. */
function activeOf(selection: GridCellSelection): [number, number] {
  return [selection.active.rowIndex, selection.active.columnIndex];
}

describe("finding cells", () => {
  it("finds a cell by indices or by ids, and nothing outside the layout", () => {
    expect(gridCellAt(layout, 2, 3)).toEqual({ rowId: "r2", columnId: "c3", rowIndex: 2, columnIndex: 3 });
    expect(gridCellAt(layout, 10, 0)).toBeNull();
    expect(gridCellAt(layout, 0, 5)).toBeNull();
    expect(gridCellAt(layout, -1, 0)).toBeNull();
    expect(gridCellAt(layout, 0, -1)).toBeNull();
    expect(gridCellById(layout, "r4", "c1")).toEqual({ rowId: "r4", columnId: "c1", rowIndex: 4, columnIndex: 1 });
    expect(gridCellById(layout, "nope", "c1")).toBeNull();
    expect(gridCellById(layout, "r4", "nope")).toBeNull();
  });
});

describe("selecting", () => {
  it("selects one cell, which is the anchor, the focus and the active cell", () => {
    const selection = selectGridCell(at(layout, 1, 1));
    expect(gridRangeBounds(activeGridRange(selection), layout)).toEqual({ top: 1, bottom: 1, left: 1, right: 1 });
    expect(gridSelectionCellCount(selection, layout)).toBe(1);
  });

  it("extends with Shift or a drag from the same anchor, keeping the active cell", () => {
    const selection = extendGridSelection(selectGridCell(at(layout, 3, 3)), layout, at(layout, 1, 0));
    expect(gridRangeBounds(activeGridRange(selection), layout)).toEqual({ top: 1, bottom: 3, left: 0, right: 3 });
    expect(activeOf(selection)).toEqual([3, 3]);
    expect(gridRangeBlock(activeGridRange(selection), layout)).toEqual({
      rowIds: ["r1", "r2", "r3"],
      columnIds: ["c0", "c1", "c2", "c3"],
    });
  });

  it("adds ranges with Ctrl/Cmd+click, and the newest is the active one", () => {
    const first = extendGridSelection(selectGridCell(at(layout, 0, 0)), layout, at(layout, 1, 1));
    const selection = addGridRange(first, at(layout, 5, 4));
    expect(selection.ranges).toHaveLength(2);
    expect(activeOf(selection)).toEqual([5, 4]);
    expect(isGridCellSelected(selection, layout, 1, 1)).toBe(true);
    expect(isGridCellSelected(selection, layout, 5, 4)).toBe(true);
    expect(isGridCellSelected(selection, layout, 3, 3)).toBe(false);
    expect(isGridCellSelected(null, layout, 0, 0)).toBe(false);
    expect(gridSelectionCellCount(selection, layout)).toBe(5);
  });

  it("keeps at most the newest ranges", () => {
    let selection = selectGridCell(at(layout, 0, 0));
    for (let index = 0; index < GRID_MAX_SELECTION_RANGES + 3; index++) {
      selection = addGridRange(selection, at(layout, index % 10, index % 5));
    }
    expect(selection.ranges).toHaveLength(GRID_MAX_SELECTION_RANGES);
    expect(isValidGridCellSelection(selection, layout)).toBe(true);
  });

  it("selects whole rows and whole columns from the headers, and extends them", () => {
    const rows = selectGridRows(at(layout, 2, 1), at(layout, 4, 1));
    expect(gridRangeBounds(activeGridRange(rows), layout)).toEqual({ top: 2, bottom: 4, left: 0, right: 4 });
    const extendedRows = extendGridSelection(rows, layout, at(layout, 6, 0));
    expect(gridRangeBounds(activeGridRange(extendedRows), layout)).toEqual({ top: 2, bottom: 6, left: 0, right: 4 });
    const columns = selectGridColumns(at(layout, 0, 1), at(layout, 0, 2));
    expect(gridRangeBounds(activeGridRange(columns), layout)).toEqual({ top: 0, bottom: 9, left: 1, right: 2 });
    expect(gridSelectionCellCount(columns, layout)).toBe(20);
  });

  it("grows a range to its rows with Shift+Space and its columns with Ctrl/Cmd+Space, and to everything with both", () => {
    const range = extendGridSelection(selectGridCell(at(layout, 1, 1)), layout, at(layout, 2, 2));
    const rows = selectGridRowsOfSelection(range, layout);
    expect(activeGridRange(rows).kind).toBe("rows");
    const columns = selectGridColumnsOfSelection(range, layout);
    expect(activeGridRange(columns).kind).toBe("columns");
    expect(activeGridRange(selectGridColumnsOfSelection(rows, layout)).kind).toBe("all");
    expect(activeGridRange(selectGridRowsOfSelection(columns, layout)).kind).toBe("all");
  });

  it("selects everything with Ctrl/Cmd+A and keeps the active cell, or starts at the first cell", () => {
    const all = selectAllGridCells(layout, at(layout, 4, 2));
    expect(all === null ? null : gridSelectionCellCount(all, layout)).toBe(50);
    expect(all === null ? null : activeOf(all)).toEqual([4, 2]);
    const fresh = selectAllGridCells(layout, null);
    expect(fresh === null ? null : activeOf(fresh)).toEqual([0, 0]);
    const gone = selectAllGridCells(layout, { rowId: "gone", columnId: "c0", rowIndex: 0, columnIndex: 0 });
    expect(gone === null ? null : activeOf(gone)).toEqual([0, 0]);
    expect(selectAllGridCells(layoutOf(0, 3), null)).toBeNull();
    expect(selectAllGridCells(layoutOf(3, 0), null)).toBeNull();
  });

  it("turns everything into a rectangle from its anchor when extended", () => {
    const all = selectAllGridCells(layout, at(layout, 4, 2));
    if (all === null) {
      throw new Error("expected a selection");
    }
    const extended = extendGridSelection(all, layout, at(layout, 1, 1));
    expect(activeGridRange(extended).kind).toBe("cells");
    expect(gridRangeBounds(activeGridRange(extended), layout)).toEqual({ top: 0, bottom: 1, left: 0, right: 1 });
    expect(activeOf(extended)).toEqual([0, 0]);
  });
});

describe("moving", () => {
  const start = selectGridCell(at(layout, 5, 2));

  it("moves one cell with an arrow and stops at the edge", () => {
    expect(activeOf(moveGridSelection(start, layout, { unit: "cell", direction: "up" }, false))).toEqual([4, 2]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "cell", direction: "down" }, false))).toEqual([6, 2]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "cell", direction: "left" }, false))).toEqual([5, 1]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "cell", direction: "right" }, false))).toEqual([5, 3]);
    const corner = selectGridCell(at(layout, 0, 0));
    expect(activeOf(moveGridSelection(corner, layout, { unit: "cell", direction: "up" }, false))).toEqual([0, 0]);
    expect(activeOf(moveGridSelection(corner, layout, { unit: "cell", direction: "left" }, false))).toEqual([0, 0]);
  });

  it("moves a page of rows, at least one, and stops at the edge", () => {
    expect(activeOf(moveGridSelection(start, layout, { unit: "page", direction: "down", rows: 3 }, false))).toEqual([8, 2]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "page", direction: "up", rows: 30 }, false))).toEqual([0, 2]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "page", direction: "up", rows: 0 }, false))).toEqual([4, 2]);
  });

  it("goes to the start and end of the row, and to the first and last cell", () => {
    expect(activeOf(moveGridSelection(start, layout, { unit: "row-start" }, false))).toEqual([5, 0]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "row-end" }, false))).toEqual([5, 4]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "sheet-start" }, false))).toEqual([0, 0]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "sheet-end" }, false))).toEqual([9, 4]);
  });

  it("goes to the edge of the grid with Ctrl/Cmd+arrow when it cannot tell empty cells", () => {
    expect(activeOf(moveGridSelection(start, layout, { unit: "data-edge", direction: "down" }, false))).toEqual([9, 2]);
    expect(activeOf(moveGridSelection(start, layout, { unit: "data-edge", direction: "left" }, false))).toEqual([5, 0]);
    const edge = selectGridCell(at(layout, 9, 2));
    expect(activeOf(moveGridSelection(edge, layout, { unit: "data-edge", direction: "down" }, false))).toEqual([9, 2]);
  });

  it("jumps to the edge of the data with Ctrl/Cmd+arrow, as Excel does", () => {
    // Column 0 is filled in rows 2-4 and 7; everything else is empty.
    const filled = new Set([2, 3, 4, 7]);
    const isEmpty = (rowIndex: number, columnIndex: number): boolean => columnIndex !== 0 || !filled.has(rowIndex);
    const move = (rowIndex: number, direction: "up" | "down"): number =>
      moveGridSelection(selectGridCell(at(layout, rowIndex, 0)), layout, { unit: "data-edge", direction }, false, isEmpty).active
        .rowIndex;
    expect(move(0, "down")).toBe(2); // empty → the next filled cell
    expect(move(2, "down")).toBe(4); // filled beside filled → the end of the run
    expect(move(4, "down")).toBe(7); // the end of a run → the next filled cell
    expect(move(7, "down")).toBe(9); // nothing filled below → the edge
    expect(move(3, "up")).toBe(2);
    expect(move(2, "up")).toBe(0);
    // Across a row: row 0 is filled in columns 1-4, so the run reaches the grid's edge.
    const rowEmpty = (rowIndex: number, columnIndex: number): boolean => rowIndex !== 0 || columnIndex === 0;
    const across = moveGridSelection(
      selectGridCell(at(layout, 0, 1)),
      layout,
      { unit: "data-edge", direction: "right" },
      false,
      rowEmpty,
    );
    expect(activeOf(across)).toEqual([0, 4]);
  });

  it("extends the focus with Shift and keeps the anchor and the active cell", () => {
    const once = moveGridSelection(start, layout, { unit: "cell", direction: "down" }, true);
    const twice = moveGridSelection(once, layout, { unit: "cell", direction: "right" }, true);
    expect(gridRangeBounds(activeGridRange(twice), layout)).toEqual({ top: 5, bottom: 6, left: 2, right: 3 });
    expect(activeOf(twice)).toEqual([5, 2]);
    const rows = moveGridSelection(
      selectGridRows(at(layout, 1, 0), at(layout, 1, 0)),
      layout,
      { unit: "cell", direction: "down" },
      true,
    );
    expect(activeGridRange(rows).kind).toBe("rows");
  });

  it("extends from the active cell when everything is selected", () => {
    const all = selectAllGridCells(layout, at(layout, 4, 2));
    if (all === null) {
      throw new Error("expected a selection");
    }
    const extended = moveGridSelection(all, layout, { unit: "cell", direction: "right" }, true);
    expect(gridRangeBounds(activeGridRange(extended), layout)).toEqual({ top: 4, bottom: 4, left: 2, right: 3 });
  });

  it("moves the active cell out of a range that Shift shrank away from it", () => {
    const range = extendGridSelection(selectGridCell(at(layout, 0, 0)), layout, at(layout, 1, 1));
    const cycled = advanceGridActiveCell(range, layout, "next-column");
    expect(activeOf(cycled)).toEqual([0, 1]);
    const shrunk = moveGridSelection(cycled, layout, { unit: "cell", direction: "left" }, true);
    expect(activeOf(shrunk)).toEqual([0, 0]);
  });
});

describe("Tab and Enter", () => {
  it("moves across the row with Tab, on to the next row, and stops at the last cell", () => {
    const small = layoutOf(2, 2);
    const tab = (row: number, column: number): [number, number] =>
      activeOf(advanceGridActiveCell(selectGridCell(at(small, row, column)), small, "next-column"));
    expect(tab(0, 0)).toEqual([0, 1]);
    expect(tab(0, 1)).toEqual([1, 0]);
    expect(tab(1, 1)).toEqual([1, 1]);
    expect(activeOf(advanceGridActiveCell(selectGridCell(at(small, 1, 0)), small, "previous-column"))).toEqual([0, 1]);
    expect(activeOf(advanceGridActiveCell(selectGridCell(at(small, 0, 0)), small, "previous-column"))).toEqual([0, 0]);
  });

  it("moves down with Enter and up with Shift+Enter", () => {
    const selection = selectGridCell(at(layout, 3, 3));
    expect(activeOf(advanceGridActiveCell(selection, layout, "next-row"))).toEqual([4, 3]);
    expect(activeOf(advanceGridActiveCell(selection, layout, "previous-row"))).toEqual([2, 3]);
  });

  it("cycles the active cell inside a larger range and keeps the selection", () => {
    const range = extendGridSelection(selectGridCell(at(layout, 0, 0)), layout, at(layout, 1, 1));
    const order = (direction: "next-column" | "previous-column" | "next-row" | "previous-row"): [number, number][] => {
      const visited: [number, number][] = [];
      let selection = range;
      for (let index = 0; index < 4; index++) {
        selection = advanceGridActiveCell(selection, layout, direction);
        visited.push(activeOf(selection));
      }
      expect(selection.ranges).toEqual(range.ranges);
      return visited;
    };
    expect(order("next-column")).toEqual([
      [0, 1],
      [1, 0],
      [1, 1],
      [0, 0],
    ]);
    expect(order("next-row")).toEqual([
      [1, 0],
      [0, 1],
      [1, 1],
      [0, 0],
    ]);
    expect(order("previous-column")).toEqual([
      [1, 1],
      [1, 0],
      [0, 1],
      [0, 0],
    ]);
    expect(order("previous-row").at(0)).toEqual([1, 1]);
  });

  it("cycles inside the active range when there are several, even of one cell", () => {
    const selection = addGridRange(selectGridCell(at(layout, 0, 0)), at(layout, 4, 4));
    expect(activeOf(advanceGridActiveCell(selection, layout, "next-column"))).toEqual([4, 4]);
  });
});

describe("reconciling after the rows or columns change", () => {
  it("follows each cell's id when the rows are sorted", () => {
    const selection = extendGridSelection(selectGridCell(at(layout, 1, 1)), layout, at(layout, 2, 2));
    const sorted = createGridSelectionLayout({ rowIds: layout.rowIds.toReversed(), columnIds: layout.columnIds });
    const next = reconcileGridSelection(selection, sorted);
    expect(next?.active).toEqual({ rowId: "r1", columnId: "c1", rowIndex: 8, columnIndex: 1 });
    expect(next === null ? false : isValidGridCellSelection(next, sorted)).toBe(true);
  });

  it("moves a cell whose row or column is gone to the nearest one still there", () => {
    const selection = selectGridCell(at(layout, 9, 4));
    const fewer = layoutOf(4, 2);
    const next = reconcileGridSelection(selection, fewer);
    expect(next?.active).toEqual({ rowId: "r3", columnId: "c1", rowIndex: 3, columnIndex: 1 });
  });

  it("keeps the active cell in its range when a sort moved it out", () => {
    const range = extendGridSelection(selectGridCell(at(layout, 0, 0)), layout, at(layout, 2, 0));
    const cycled = advanceGridActiveCell(range, layout, "next-row");
    expect(activeOf(cycled)).toEqual([1, 0]);
    // r1 moves to the end; the range r0…r2 now spans indices 0…1 and no longer holds it.
    const moved = createGridSelectionLayout({
      rowIds: ["r0", "r2", "r3", "r4", "r5", "r6", "r7", "r8", "r9", "r1"],
      columnIds: layout.columnIds,
    });
    const next = reconcileGridSelection(cycled, moved);
    expect(next?.active.rowId).toBe("r0");
    expect(next === null ? false : isValidGridCellSelection(next, moved)).toBe(true);
  });

  it("selects nothing once no cell is left", () => {
    const selection = selectGridCell(at(layout, 0, 0));
    expect(reconcileGridSelection(selection, layoutOf(0, 5))).toBeNull();
    expect(reconcileGridSelection(selection, layoutOf(5, 0))).toBeNull();
  });
});

describe("the selection invariants", () => {
  it("rejects a selection whose cells do not match the layout, or whose active cell is outside its range", () => {
    const selection = selectGridCell(at(layout, 0, 0));
    expect(isValidGridCellSelection(selection, layout)).toBe(true);
    const stale = { ...selection, active: { ...selection.active, rowIndex: 3 } };
    expect(isValidGridCellSelection(stale, layout)).toBe(false);
    const outside = { ...selection, active: at(layout, 3, 3) };
    expect(isValidGridCellSelection(outside, layout)).toBe(false);
    const wrongAnchor: GridCellSelection = {
      ranges: [{ kind: "cells", anchor: { ...at(layout, 0, 0), columnId: "c4" }, focus: at(layout, 0, 0) }],
      active: at(layout, 0, 0),
    };
    expect(isValidGridCellSelection(wrongAnchor, layout)).toBe(false);
    const wrongFocus: GridCellSelection = {
      ranges: [{ kind: "cells", anchor: at(layout, 0, 0), focus: { ...at(layout, 0, 0), rowId: "r4" } }],
      active: at(layout, 0, 0),
    };
    expect(isValidGridCellSelection(wrongFocus, layout)).toBe(false);
  });
});
