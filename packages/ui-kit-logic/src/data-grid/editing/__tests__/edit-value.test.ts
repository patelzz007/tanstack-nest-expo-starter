import { describe, expect, it } from "vite-plus/test";

import {
  areGridEditValuesEqual,
  GRID_MAX_EDIT_CHOICES,
  GridEditCellSchema,
  gridEditCellKey,
  GridEditValueSchema,
  isSameGridEditCell,
  toGridEditValue,
} from "../edit-value";

describe("edit values", () => {
  it("accept text, finite numbers, booleans, empty and bounded lists of choices", () => {
    for (const value of ["a", 1.5, true, null, ["x", "y"]]) expect(GridEditValueSchema.safeParse(value).success).toBe(true);
    for (const value of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      { a: 1 },
      [1],
      Array.from({ length: GRID_MAX_EDIT_CHOICES + 1 }, () => "a"),
    ]) {
      expect(GridEditValueSchema.safeParse(value).success).toBe(false);
    }
  });

  it("compare lists by their choices in order, and the rest by identity", () => {
    expect(areGridEditValuesEqual(["a", "b"], ["a", "b"])).toBe(true);
    expect(areGridEditValuesEqual(["a", "b"], ["b", "a"])).toBe(false);
    expect(areGridEditValuesEqual(["a"], ["a", "b"])).toBe(false);
    expect(areGridEditValuesEqual(["a"], "a")).toBe(false);
    expect(areGridEditValuesEqual(1, 1)).toBe(true);
    expect(areGridEditValuesEqual(null, "")).toBe(false);
  });

  it("key a cell unambiguously, whatever its ids hold", () => {
    expect(gridEditCellKey({ rowId: "a", columnId: "b,c" })).not.toBe(gridEditCellKey({ rowId: "a,b", columnId: "c" }));
    expect(isSameGridEditCell({ rowId: "r", columnId: "c" }, { rowId: "r", columnId: "c" })).toBe(true);
    expect(isSameGridEditCell({ rowId: "r", columnId: "c" }, { rowId: "r", columnId: "d" })).toBe(false);
    expect(GridEditCellSchema.safeParse({ rowId: "", columnId: "c" }).success).toBe(false);
  });

  it("read a row's raw value as what an editor starts from", () => {
    expect(toGridEditValue("text")).toBe("text");
    expect(toGridEditValue(12)).toBe(12);
    expect(toGridEditValue(undefined)).toBeNull();
    expect(toGridEditValue(Number.NaN)).toBeNull();
    expect(toGridEditValue(10n)).toBeNull();
    expect(toGridEditValue({ a: 1 })).toBeNull();
    expect(toGridEditValue(["a", 2, "b"])).toEqual(["a", "b"]);
  });
});
