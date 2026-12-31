// Spec §11.4: "a valid selection range should always contain its anchor and focus", over long random sequences of
// every selection operation, including layout changes (sorting, rows and columns disappearing).

import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  addGridRange,
  advanceGridActiveCell,
  extendGridSelection,
  isValidGridCellSelection,
  moveGridSelection,
  reconcileGridSelection,
  selectAllGridCells,
  selectGridCell,
  selectGridColumns,
  selectGridColumnsOfSelection,
  selectGridRows,
  selectGridRowsOfSelection,
  type GridAdvanceDirection,
  type GridCellRef,
  type GridCellSelection,
  type GridDirection,
  type GridMotion,
} from "../cell-selection";
import { createGridSelectionLayout, type GridSelectionLayout } from "../selection-layout";
import { at, ids } from "./selection-test-kit";

const direction = fc.constantFrom<GridDirection>("up", "down", "left", "right");
const advance = fc.constantFrom<GridAdvanceDirection>("next-column", "previous-column", "next-row", "previous-row");
const motion: fc.Arbitrary<GridMotion> = fc.oneof(
  direction.map((value): GridMotion => ({ unit: "cell", direction: value })),
  direction.map((value): GridMotion => ({ unit: "data-edge", direction: value })),
  fc
    .record({ direction: fc.constantFrom<"up" | "down">("up", "down"), rows: fc.integer({ min: 0, max: 12 }) })
    .map((page): GridMotion => ({ unit: "page", direction: page.direction, rows: page.rows })),
  fc.constantFrom<GridMotion>({ unit: "row-start" }, { unit: "row-end" }, { unit: "sheet-start" }, { unit: "sheet-end" }),
);

type Operation =
  | { readonly type: "select" | "extend" | "add" | "rows" | "columns"; readonly row: number; readonly column: number }
  | { readonly type: "rows-of" | "columns-of" | "all" }
  | { readonly type: "move"; readonly motion: GridMotion; readonly extend: boolean }
  | { readonly type: "advance"; readonly direction: GridAdvanceDirection }
  | { readonly type: "relayout"; readonly rows: number; readonly columns: number; readonly seed: number };

const operation: fc.Arbitrary<Operation> = fc.oneof(
  fc
    .record({
      type: fc.constantFrom<"select" | "extend" | "add" | "rows" | "columns">("select", "extend", "add", "rows", "columns"),
      row: fc.nat(),
      column: fc.nat(),
    })
    .map((value): Operation => value),
  fc.constantFrom<Operation>({ type: "rows-of" }, { type: "columns-of" }, { type: "all" }),
  fc.record({ motion, extend: fc.boolean() }).map((value): Operation => ({ type: "move", ...value })),
  advance.map((value): Operation => ({ type: "advance", direction: value })),
  fc
    .record({ rows: fc.integer({ min: 0, max: 8 }), columns: fc.integer({ min: 0, max: 6 }), seed: fc.nat() })
    .map((value): Operation => ({ type: "relayout", ...value })),
);

/** A layout of up to `rows` × `columns` cells whose ids are a shuffled subset of a pool, so ids move and disappear. */
function relayout(rows: number, columns: number, seed: number): GridSelectionLayout {
  const rotate = (list: string[], by: number): string[] => [...list.slice(by % list.length), ...list.slice(0, by % list.length)];
  const rowIds = rotate(ids("r", 10), seed).slice(0, rows);
  const columnIds = rotate(ids("c", 7), seed * 3).slice(0, columns);
  return createGridSelectionLayout({ rowIds, columnIds, pinnedStartColumnCount: seed % 2, pinnedEndColumnCount: seed % 3 });
}

/** The cell at indices taken modulo the layout's size. */
function cellOf(layout: GridSelectionLayout, row: number, column: number): GridCellRef {
  return at(layout, row % layout.rowIds.length, column % layout.columnIds.length);
}

/** One operation, on a layout that has cells. */
function apply(selection: GridCellSelection | null, layout: GridSelectionLayout, op: Operation): GridCellSelection | null {
  if (op.type === "select" || op.type === "extend" || op.type === "add" || op.type === "rows" || op.type === "columns") {
    const cell = cellOf(layout, op.row, op.column);
    if (op.type === "rows") {
      return selectGridRows(selection?.active ?? cell, cell);
    }
    if (op.type === "columns") {
      return selectGridColumns(selection?.active ?? cell, cell);
    }
    if (selection === null || op.type === "select") {
      return selectGridCell(cell);
    }
    return op.type === "extend" ? extendGridSelection(selection, layout, cell) : addGridRange(selection, cell);
  }
  if (op.type === "all") {
    return selectAllGridCells(layout, selection?.active ?? null);
  }
  if (selection === null) {
    return null;
  }
  if (op.type === "rows-of") {
    return selectGridRowsOfSelection(selection, layout);
  }
  if (op.type === "columns-of") {
    return selectGridColumnsOfSelection(selection, layout);
  }
  if (op.type === "move") {
    return moveGridSelection(selection, layout, op.motion, op.extend, (row, column) => (row + column) % 3 === 0);
  }
  if (op.type === "advance") {
    return advanceGridActiveCell(selection, layout, op.direction);
  }
  return selection;
}

describe("cell selection properties", () => {
  it("keeps every range around its anchor and focus, and the active cell in the active range, after any sequence", () => {
    fc.assert(
      fc.property(fc.array(operation, { maxLength: 80 }), (operations): void => {
        let layout = relayout(6, 4, 0);
        let selection: GridCellSelection | null = null;
        for (const op of operations) {
          if (op.type === "relayout") {
            layout = relayout(op.rows, op.columns, op.seed);
            selection = selection === null ? null : reconcileGridSelection(selection, layout);
          } else if (layout.rowIds.length > 0 && layout.columnIds.length > 0) {
            selection = apply(selection, layout, op);
          }
          expect(selection === null || isValidGridCellSelection(selection, layout)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});
