import { describe, expect, it } from "vite-plus/test";

import { createGridSelectionLayout, gridColumnRegion, GridDuplicateIdError } from "../selection-layout";
import { at, layoutOf } from "./selection-test-kit";

describe("grid selection layout", () => {
  it("indexes every row and column id by its display position", () => {
    const layout = layoutOf(3, 2);
    expect(layout.rowIndexById.get("r2")).toBe(2);
    expect(layout.columnIndexById.get("c1")).toBe(1);
    expect(layout.pinnedStartColumnCount).toBe(0);
    expect(layout.pinnedEndColumnCount).toBe(0);
  });

  it("throws for a duplicate row id or column id, naming the axis and the id", () => {
    expect(() => createGridSelectionLayout({ rowIds: ["a", "a"], columnIds: ["x"] })).toThrow(GridDuplicateIdError);
    try {
      createGridSelectionLayout({ rowIds: ["a"], columnIds: ["x", "y", "x"] });
    } catch (error) {
      expect(error).toBeInstanceOf(GridDuplicateIdError);
      expect(error).toMatchObject({ axis: "column", id: "x", name: "GridDuplicateIdError" });
    }
  });

  it("reads an invalid pinned count as none, and never pins more columns than there are", () => {
    const negative = createGridSelectionLayout({ rowIds: [], columnIds: ["a", "b"], pinnedStartColumnCount: -1 });
    expect(negative.pinnedStartColumnCount).toBe(0);
    const fractional = createGridSelectionLayout({ rowIds: [], columnIds: ["a", "b"], pinnedEndColumnCount: 1.5 });
    expect(fractional.pinnedEndColumnCount).toBe(0);
    const tooMany = layoutOf(1, 3, 2, 5);
    expect(tooMany.pinnedStartColumnCount).toBe(2);
    expect(tooMany.pinnedEndColumnCount).toBe(1);
  });

  it("tells pinned columns from the scrolling ones", () => {
    const layout = layoutOf(1, 5, 1, 2);
    expect([0, 1, 2, 3, 4].map((index) => gridColumnRegion(layout, index))).toEqual(["start", "center", "center", "end", "end"]);
  });
});

describe("the selection test kit", () => {
  it("refuses a cell the layout does not have, so a mistaken test fails loudly", () => {
    expect(() => at(layoutOf(1, 1), 5, 5)).toThrow("no cell at 5, 5");
  });
});
