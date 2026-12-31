import { describe, expect, it } from "vite-plus/test";

import { GridDuplicateIdError } from "../../selection/selection-layout";
import {
  areGridModelsEqual,
  createGridModelDraft,
  createGridRecordModel,
  GRID_MAX_CELL_TEXT_LENGTH,
  GridCellValueSchema,
  gridCellValue,
  gridModelSnapshot,
} from "../record-model";

const model = createGridRecordModel(
  ["name", "qty"],
  [
    {
      rowId: "a",
      values: [
        { columnId: "name", value: "Apple" },
        { columnId: "qty", value: 3 },
      ],
    },
    {
      rowId: "b",
      values: [
        { columnId: "name", value: "Bean" },
        { columnId: "ghost", value: "x" },
        { columnId: "qty", value: null },
      ],
    },
  ],
);

describe("the record model", () => {
  it("keeps known columns' values and reads an empty, unknown or missing cell as null", () => {
    expect(gridCellValue(model, "a", "qty")).toBe(3);
    expect(gridCellValue(model, "b", "qty")).toBeNull();
    expect(gridCellValue(model, "b", "ghost")).toBeNull();
    expect(gridCellValue(model, "zz", "name")).toBeNull();
    expect(gridModelSnapshot(model)).toEqual([
      {
        rowId: "a",
        values: [
          { columnId: "name", value: "Apple" },
          { columnId: "qty", value: 3 },
        ],
      },
      { rowId: "b", values: [{ columnId: "name", value: "Bean" }] },
    ]);
  });

  it("throws for a duplicate row or column id", () => {
    expect(() => createGridRecordModel(["a", "a"], [])).toThrow(GridDuplicateIdError);
    expect(() =>
      createGridRecordModel(
        ["a"],
        [
          { rowId: "r", values: [] },
          { rowId: "r", values: [] },
        ],
      ),
    ).toThrow(GridDuplicateIdError);
  });

  it("compares models by columns, order and values", () => {
    const same = createGridRecordModel(["name", "qty"], gridModelSnapshot(model));
    expect(areGridModelsEqual(model, same)).toBe(true);
    const reordered = createGridRecordModel(["name", "qty"], gridModelSnapshot(model).toReversed());
    expect(areGridModelsEqual(model, reordered)).toBe(false);
  });

  it("bounds a cell's text and refuses numbers that are not finite", () => {
    expect(GridCellValueSchema.safeParse("x".repeat(GRID_MAX_CELL_TEXT_LENGTH)).success).toBe(true);
    expect(GridCellValueSchema.safeParse("x".repeat(GRID_MAX_CELL_TEXT_LENGTH + 1)).success).toBe(false);
    expect(GridCellValueSchema.safeParse(Number.NaN).success).toBe(false);
    expect(GridCellValueSchema.safeParse(true).success).toBe(true);
  });
});

describe("a draft", () => {
  it("returns the same model when nothing was written", () => {
    const draft = createGridModelDraft(model);
    expect(draft.value("a", "name")).toBe("Apple");
    expect(draft.rowIds()).toBe(model.rowIds);
    expect(draft.finish()).toBe(model);
  });

  it("sees its own writes and never changes the model it started from", () => {
    const draft = createGridModelDraft(model);
    draft.setValue("a", "qty", 4);
    draft.setValue("a", "qty", 5);
    draft.setValue("a", "name", null);
    expect(draft.value("a", "qty")).toBe(5);
    expect(draft.value("nope", "qty")).toBeNull();
    expect(draft.hasRow("a")).toBe(true);
    expect(draft.hasColumn("ghost")).toBe(false);
    const next = draft.finish();
    expect(gridCellValue(next, "a", "qty")).toBe(5);
    expect(gridCellValue(next, "a", "name")).toBeNull();
    expect(next.rowIds).toBe(model.rowIds);
    expect(gridCellValue(model, "a", "qty")).toBe(3);
    expect(gridCellValue(model, "a", "name")).toBe("Apple");
  });

  it("inserts and removes rows, reporting where each removed row was and what it held", () => {
    const draft = createGridModelDraft(model);
    draft.insertRow("c", 1, [{ columnId: "name", value: "Corn" }]);
    draft.setValue("c", "qty", 9);
    expect(draft.rowIds()).toEqual(["a", "c", "b"]);
    const removed = draft.removeRows(new Set(["a", "b"]));
    expect(removed).toEqual([
      {
        rowId: "a",
        index: 0,
        values: [
          { columnId: "name", value: "Apple" },
          { columnId: "qty", value: 3 },
        ],
      },
      { rowId: "b", index: 2, values: [{ columnId: "name", value: "Bean" }] },
    ]);
    draft.setValue("c", "name", "Cob");
    const next = draft.finish();
    expect(gridModelSnapshot(next)).toEqual([
      {
        rowId: "c",
        values: [
          { columnId: "name", value: "Cob" },
          { columnId: "qty", value: 9 },
        ],
      },
    ]);
    expect(model.rowIds).toEqual(["a", "b"]);
  });
});
