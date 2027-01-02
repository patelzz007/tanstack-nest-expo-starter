import { describe, expect, it } from "vite-plus/test";

import { extendGridSelection, gridCellAt, selectGridCell, type GridCellSelection } from "../../selection/cell-selection";
import { createGridSelectionLayout } from "../../selection/selection-layout";
import { gridFillDrag, gridSelectionFillCommand } from "../fill-plan";

const layout = createGridSelectionLayout({ rowIds: ["r0", "r1", "r2", "r3"], columnIds: ["a", "b", "c"] });

/** The selection from one pair of indices to another. */
function range(top: number, left: number, bottom: number, right: number): GridCellSelection {
  const anchor = gridCellAt(layout, top, left);
  const focus = gridCellAt(layout, bottom, right);
  if (anchor === null || focus === null) {
    throw new Error("no such cell");
  }
  return extendGridSelection(selectGridCell(anchor), layout, focus);
}

describe("filling the selection", () => {
  it("fills down from the top row of a range, or into one row from the row above", () => {
    expect(gridSelectionFillCommand(range(1, 0, 3, 1), layout, "down")).toEqual({
      type: "fill-range",
      direction: "down",
      mode: "copy",
      source: { rowIds: ["r1"], columnIds: ["a", "b"] },
      target: { rowIds: ["r2", "r3"], columnIds: ["a", "b"] },
    });
    expect(gridSelectionFillCommand(range(2, 1, 2, 1), layout, "down", "series")).toEqual({
      type: "fill-range",
      direction: "down",
      mode: "series",
      source: { rowIds: ["r1"], columnIds: ["b"] },
      target: { rowIds: ["r2"], columnIds: ["b"] },
    });
    expect(gridSelectionFillCommand(range(0, 0, 0, 0), layout, "down")).toBeNull();
  });

  it("fills up from the bottom row, or from the row below", () => {
    expect(gridSelectionFillCommand(range(0, 0, 2, 0), layout, "up")).toMatchObject({
      source: { rowIds: ["r2"] },
      target: { rowIds: ["r0", "r1"] },
    });
    expect(gridSelectionFillCommand(range(1, 0, 1, 0), layout, "up")).toMatchObject({
      source: { rowIds: ["r2"] },
      target: { rowIds: ["r1"] },
    });
    expect(gridSelectionFillCommand(range(3, 0, 3, 0), layout, "up")).toBeNull();
  });

  it("fills right from the first column, or from the column before", () => {
    expect(gridSelectionFillCommand(range(0, 0, 1, 2), layout, "right")).toMatchObject({
      source: { rowIds: ["r0", "r1"], columnIds: ["a"] },
      target: { columnIds: ["b", "c"] },
    });
    expect(gridSelectionFillCommand(range(0, 1, 0, 1), layout, "right")).toMatchObject({
      source: { columnIds: ["a"] },
      target: { columnIds: ["b"] },
    });
    expect(gridSelectionFillCommand(range(0, 0, 0, 0), layout, "right")).toBeNull();
  });

  it("fills left from the last column, or from the column after", () => {
    expect(gridSelectionFillCommand(range(0, 0, 0, 2), layout, "left")).toMatchObject({
      source: { columnIds: ["c"] },
      target: { columnIds: ["a", "b"] },
    });
    expect(gridSelectionFillCommand(range(0, 1, 0, 1), layout, "left")).toMatchObject({
      source: { columnIds: ["c"] },
      target: { columnIds: ["b"] },
    });
    expect(gridSelectionFillCommand(range(0, 2, 0, 2), layout, "left")).toBeNull();
  });
});

describe("dragging the fill handle", () => {
  const source = { top: 1, bottom: 1, left: 1, right: 1 };

  it("does nothing while the pointer is over the source", () => {
    expect(gridFillDrag(source, layout, 1, 1)).toBeNull();
  });

  it("fills a series down or up past the source", () => {
    expect(gridFillDrag(source, layout, 3, 1)).toEqual({
      direction: "down",
      target: { top: 2, bottom: 3, left: 1, right: 1 },
      command: {
        type: "fill-range",
        direction: "down",
        mode: "series",
        source: { rowIds: ["r1"], columnIds: ["b"] },
        target: { rowIds: ["r2", "r3"], columnIds: ["b"] },
      },
    });
    expect(gridFillDrag(source, layout, 0, 2)).toMatchObject({ direction: "up", target: { top: 0, bottom: 0 } });
  });

  it("fills right or left when the pointer moved further sideways", () => {
    expect(gridFillDrag(source, layout, 2, 2, "copy")).toMatchObject({ direction: "down" });
    expect(gridFillDrag({ top: 0, bottom: 0, left: 0, right: 0 }, layout, 1, 2)).toMatchObject({
      direction: "right",
      target: { left: 1, right: 2 },
    });
    expect(gridFillDrag(source, layout, 1, 0)).toMatchObject({ direction: "left", target: { left: 0, right: 0 } });
  });
});
