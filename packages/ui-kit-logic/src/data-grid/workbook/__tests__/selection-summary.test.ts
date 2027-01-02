import { describe, expect, it } from "vite-plus/test";

import type { FormulaValue } from "../../formulas/values";
import {
  addGridRange,
  extendGridSelection,
  gridCellAt,
  selectAllGridCells,
  selectGridCell,
} from "../../selection/cell-selection";
import { createGridSelectionLayout } from "../../selection/selection-layout";
import { GRID_MAX_SUMMARY_CELLS, summarizeGridSelection } from "../selection-summary";

const layout = createGridSelectionLayout({ rowIds: ["r1", "r2", "r3"], columnIds: ["a", "b"] });
const values = new Map<string, FormulaValue>([
  ["r1:a", { kind: "number", value: 0.1 }],
  ["r2:a", { kind: "number", value: 0.2 }],
  ["r3:a", { kind: "number", value: -1 }],
  ["r1:b", { kind: "text", value: "Rent" }],
  ["r2:b", { kind: "boolean", value: true }],
  ["r3:b", { kind: "error", code: "#DIV/0!", reason: "divide-by-zero" }],
]);

/** A cell's value from the fixture. */
const read = (rowId: string, columnId: string): FormulaValue => values.get(`${rowId}:${columnId}`) ?? { kind: "empty" };

/** The cell at two indices of the fixture's layout. */
function cell(rowIndex: number, columnIndex: number): NonNullable<ReturnType<typeof gridCellAt>> {
  const found = gridCellAt(layout, rowIndex, columnIndex);
  if (found === null) {
    throw new Error("no such cell");
  }
  return found;
}

describe("the selection summary", () => {
  it("is empty with nothing selected", () => {
    expect(summarizeGridSelection(null, layout, read)).toEqual({
      count: 0,
      numericCount: 0,
      sum: null,
      average: null,
      min: null,
      max: null,
      truncated: false,
    });
  });

  it("counts values and sums numbers exactly", () => {
    const selection = selectAllGridCells(layout, null);
    const summary = summarizeGridSelection(selection, layout, read);
    expect(summary.count).toBe(6);
    expect(summary.numericCount).toBe(3);
    expect(summary.sum?.toString()).toBe("-0.7");
    expect(summary.average?.toString()).toBe("-0.233333333333333");
    expect(summary.min?.toString()).toBe("-1");
    expect(summary.max?.toString()).toBe("0.2");
  });

  it("counts an overlapping cell once, and sums 0.1 + 0.2 to 0.3", () => {
    const two = extendGridSelection(selectGridCell(cell(0, 0)), layout, cell(1, 0));
    const overlapping = addGridRange(two, cell(1, 0));
    const summary = summarizeGridSelection(overlapping, layout, read);
    expect(summary.count).toBe(2);
    expect(summary.sum?.toString()).toBe("0.3");
  });

  it("counts cells with no number but sums nothing", () => {
    const text = extendGridSelection(selectGridCell(cell(0, 1)), layout, cell(2, 1));
    expect(summarizeGridSelection(text, layout, read)).toMatchObject({ count: 3, numericCount: 0, sum: null });
  });

  it("leaves empty cells out of the count", () => {
    const summary = summarizeGridSelection(selectGridCell(cell(0, 0)), layout, () => ({ kind: "empty" }));
    expect(summary).toMatchObject({ count: 0, numericCount: 0 });
  });

  it("leaves out a number that is not finite", () => {
    const summary = summarizeGridSelection(selectGridCell(cell(0, 0)), layout, () => ({ kind: "number", value: Number.NaN }));
    expect(summary).toMatchObject({ count: 1, numericCount: 0, sum: null });
  });

  it("does not read a selection past the bound", () => {
    const rowIds = Array.from({ length: GRID_MAX_SUMMARY_CELLS / 2 + 1 }, (_, index) => `r${String(index)}`);
    const big = createGridSelectionLayout({ rowIds, columnIds: ["a", "b"] });
    let reads = 0;
    const summary = summarizeGridSelection(selectAllGridCells(big, null), big, () => {
      reads += 1;
      return { kind: "empty" };
    });
    expect(summary).toMatchObject({ truncated: true, count: 0, sum: null });
    expect(reads).toBe(0);
  });
});
