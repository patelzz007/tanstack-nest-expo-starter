import { describe, expect, it } from "vite-plus/test";

import { at, layoutOf } from "../../selection/__tests__/selection-test-kit";
import { addGridRange, extendGridSelection, selectGridCell } from "../../selection/cell-selection";
import {
  copyGridSelection,
  GRID_MAX_PASTE_CELLS,
  gridClearCommand,
  gridPasteCommand,
  gridPasteTarget,
  previewGridPaste,
  type GridCellValidator,
  type GridPasteInput,
  type GridPastePreview,
} from "../clipboard";
import type { GridCellValue } from "../record-model";

const layout = layoutOf(4, 3);
const empty = (): GridCellValue => null;

/** A paste of `grid` at the bounds, with defaults for the rest. */
function paste(
  grid: string[][],
  top: number,
  left: number,
  bottom = top,
  right = left,
  extra: Partial<GridPasteInput> = {},
): GridPastePreview {
  return previewGridPaste({ grid, layout, target: { top, bottom, left, right }, value: empty, ...extra });
}

const numbers: GridCellValidator = {
  parse: ({ columnId, text }) => {
    if (columnId === "c0") {
      return { ok: false, reason: "readonly", message: "c0 is read-only" };
    }
    const value = Number(text);
    return text !== "" && Number.isFinite(value)
      ? { ok: true, value }
      : { ok: false, reason: "invalid", message: `"${text}" is not a number` };
  },
};

describe("previewing a paste", () => {
  it("writes the whole block from one cell", () => {
    const preview = paste(
      [
        ["a", "b"],
        ["c", "d"],
      ],
      1,
      1,
    );
    expect(preview).toMatchObject({
      ok: true,
      bounds: { top: 1, bottom: 2, left: 1, right: 2 },
      clipped: { rows: 0, columns: 0 },
      failures: [],
      unchanged: 0,
    });
    expect(preview.ok ? preview.changes.map((change) => [change.rowId, change.columnId, change.value]) : null).toEqual([
      ["r1", "c1", "a"],
      ["r1", "c2", "b"],
      ["r2", "c1", "c"],
      ["r2", "c2", "d"],
    ]);
  });

  it("tiles a smaller block over a larger selection, and keeps a block larger than the selection whole", () => {
    const tiled = paste([["x", "y"]], 0, 0, 1, 2);
    expect(tiled.ok ? tiled.changes.map((change) => change.value) : null).toEqual(["x", "y", "x", "x", "y", "x"]);
    const larger = paste([["1", "2", "3"]], 0, 0, 1, 1);
    expect(larger.ok ? larger.bounds : null).toEqual({ top: 0, bottom: 1, left: 0, right: 2 });
  });

  it("clips what falls past the edge, and counts it", () => {
    const preview = paste(
      [
        ["a", "b"],
        ["c", "d"],
        ["e", "f"],
      ],
      2,
      2,
    );
    expect(preview).toMatchObject({
      ok: true,
      bounds: { top: 2, bottom: 3, left: 2, right: 2 },
      clipped: { rows: 1, columns: 1 },
    });
  });

  it("pads ragged rows, and clears a cell for empty text by default", () => {
    const preview = paste([["a", "b"], ["c"]], 0, 0, 0, 0, { value: () => "old" });
    expect(preview.ok ? preview.changes.map((change) => change.value) : null).toEqual(["a", "b", "c", null]);
  });

  it("lists what fails the column's check, and counts cells that already hold the value", () => {
    const preview = paste([["1", "2", "x"]], 0, 0, 0, 0, {
      validator: numbers,
      value: (_rowId, columnId) => (columnId === "c1" ? 2 : null),
    });
    expect(preview).toMatchObject({
      ok: true,
      unchanged: 1,
      failures: [
        { rowId: "r0", columnId: "c0", text: "1", reason: "readonly", message: "c0 is read-only" },
        { rowId: "r0", columnId: "c2", text: "x", reason: "invalid", message: '"x" is not a number' },
      ],
    });
    const same = paste([["", "2"]], 0, 0, 0, 0, { validator: numbers, value: () => 2 });
    expect(same).toMatchObject({ ok: true, unchanged: 1, changes: [] });
  });

  it("refuses an empty clipboard and a paste over the size bound", () => {
    expect(paste([], 0, 0)).toEqual({ ok: false, reason: "empty" });
    expect(paste([[]], 0, 0)).toEqual({ ok: false, reason: "empty" });
    const tall = Array.from({ length: GRID_MAX_PASTE_CELLS + 1 }, () => ["x"]);
    expect(paste(tall, 0, 0)).toEqual({ ok: false, reason: "too-large", limit: GRID_MAX_PASTE_CELLS });
    const big = layoutOf(GRID_MAX_PASTE_CELLS + 1, 1);
    expect(
      previewGridPaste({
        grid: [["x"]],
        layout: big,
        target: { top: 0, bottom: GRID_MAX_PASTE_CELLS, left: 0, right: 0 },
        value: empty,
      }),
    ).toMatchObject({
      ok: false,
      reason: "too-large",
    });
  });
});

describe("the paste command", () => {
  const preview = paste([["1", "x"]], 0, 1, 0, 1, { validator: numbers });

  it("writes the valid cells by default, or nothing when any failed and the policy says all or nothing", () => {
    expect(gridPasteCommand(preview)).toEqual({ type: "paste-cells", cells: [{ rowId: "r0", columnId: "c1", value: 1 }] });
    expect(gridPasteCommand(preview, "all-or-nothing")).toBeNull();
    expect(gridPasteCommand(paste([["1"]], 0, 1, 0, 1, { validator: numbers }), "all-or-nothing")).not.toBeNull();
  });

  it("is nothing for a refused preview or one that changes nothing", () => {
    expect(gridPasteCommand({ ok: false, reason: "empty" })).toBeNull();
    expect(gridPasteCommand(paste([["1"]], 0, 1, 0, 1, { validator: numbers, value: () => 1 }))).toBeNull();
  });
});

describe("copy and cut", () => {
  it("copies the selected range as text, row by row", () => {
    const selection = extendGridSelection(selectGridCell(at(layout, 0, 1)), layout, at(layout, 1, 2));
    expect(copyGridSelection(selection, layout, (rowId, columnId) => `${rowId}:${columnId}`)).toEqual({
      ok: true,
      block: { rowIds: ["r0", "r1"], columnIds: ["c1", "c2"] },
      grid: [
        ["r0:c1", "r0:c2"],
        ["r1:c1", "r1:c2"],
      ],
    });
    expect(gridPasteTarget(selection, layout)).toEqual({ top: 0, bottom: 1, left: 1, right: 2 });
  });

  it("refuses to copy several ranges", () => {
    const selection = addGridRange(selectGridCell(at(layout, 0, 0)), at(layout, 2, 2));
    expect(copyGridSelection(selection, layout, () => "")).toEqual({ ok: false, reason: "multiple-ranges" });
  });

  it("clears a block, for Delete and the second half of a cut", () => {
    expect(gridClearCommand({ rowIds: ["r0"], columnIds: ["c0", "c1"] })).toEqual({
      type: "clear-cells",
      cells: [
        { rowId: "r0", columnId: "c0" },
        { rowId: "r0", columnId: "c1" },
      ],
    });
  });
});
