import { describe, expect, it } from "vite-plus/test";

import { at, layoutOf } from "../../selection/__tests__/selection-test-kit";
import { activeGridRange, gridRangeBounds, selectGridCell } from "../../selection/cell-selection";
import { navigateGridSelection } from "../navigation";

const layout = layoutOf(30, 4);
const start = selectGridCell(at(layout, 10, 1));
const options = { pageRows: 8 };

describe("keyboard navigation", () => {
  it("moves, pages and advances the selection", () => {
    const moved = navigateGridSelection(
      start,
      layout,
      { type: "move", motion: { unit: "cell", direction: "down" }, extend: false },
      options,
    );
    expect(moved.handled).toBe(true);
    expect(moved.selection?.active.rowIndex).toBe(11);
    const paged = navigateGridSelection(start, layout, { type: "page", direction: "down", extend: true }, options);
    const pagedRange = paged.selection === null ? null : gridRangeBounds(activeGridRange(paged.selection), layout);
    expect(pagedRange).toEqual({ top: 10, bottom: 18, left: 1, right: 1 });
    const advanced = navigateGridSelection(start, layout, { type: "advance", direction: "next-column" }, options);
    expect(advanced.selection?.active.columnIndex).toBe(2);
  });

  it("jumps to the edge of the data with the view's notion of empty cells", () => {
    const isEmpty = (rowIndex: number): boolean => rowIndex > 12;
    const jumped = navigateGridSelection(
      start,
      layout,
      { type: "move", motion: { unit: "data-edge", direction: "down" }, extend: false },
      { pageRows: 8, isEmpty },
    );
    expect(jumped.selection?.active.rowIndex).toBe(12);
  });

  it("selects rows, columns and everything", () => {
    const rows = navigateGridSelection(start, layout, { type: "select-rows" }, options);
    expect(rows.selection === null ? null : activeGridRange(rows.selection).kind).toBe("rows");
    const columns = navigateGridSelection(start, layout, { type: "select-columns" }, options);
    expect(columns.selection === null ? null : activeGridRange(columns.selection).kind).toBe("columns");
    const all = navigateGridSelection(null, layout, { type: "select-all" }, options);
    expect(all.handled).toBe(true);
    expect(all.selection === null ? null : activeGridRange(all.selection).kind).toBe("all");
    const keepsActive = navigateGridSelection(start, layout, { type: "select-all" }, options);
    expect(keepsActive.selection?.active.rowIndex).toBe(10);
  });

  it("leaves editing, clipboard and history commands, and an empty selection, to others", () => {
    expect(navigateGridSelection(start, layout, { type: "copy" }, options)).toEqual({ handled: false, selection: start });
    expect(navigateGridSelection(start, layout, { type: "fill", direction: "down" }, options).handled).toBe(false);
    expect(navigateGridSelection(null, layout, { type: "move", motion: { unit: "row-end" }, extend: false }, options)).toEqual({
      handled: false,
      selection: null,
    });
  });
});
