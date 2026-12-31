import { describe, expect, it } from "vite-plus/test";

import { fillGridLine, isGridFormula, type GridFillLineOptions, type GridFormulaFiller } from "../fill-series";
import type { GridCellValue } from "../record-model";

const series: GridFillLineOptions = { kind: "auto", mode: "series", axis: "rows", forwards: true };

/** A fill of `count` cells from `source`, with options over the series default. */
function fill(source: readonly GridCellValue[], count: number, options: Partial<GridFillLineOptions> = {}): GridCellValue[] {
  return fillGridLine(source, count, { ...series, ...options });
}

/** The epoch day of a UTC calendar date. */
function day(year: number, month: number, date: number): number {
  return Date.UTC(year, month - 1, date) / 86_400_000;
}

describe("copy", () => {
  it("repeats the source cyclically", () => {
    expect(fill(["a", 1, true], 5, { mode: "copy" })).toEqual(["a", 1, true, "a", 1]);
    expect(fill([1, 2], 3, { mode: "copy" })).toEqual([1, 2, 1]);
  });

  it("copies a single number, booleans, empty cells and mixed values", () => {
    expect(fill([7], 3)).toEqual([7, 7, 7]);
    expect(fill([true, false], 3)).toEqual([true, false, true]);
    expect(fill([null], 2)).toEqual([null, null]);
    expect(fill([1, "a"], 2)).toEqual([1, "a"]);
  });

  it("fills nothing for no target, and empty cells for no source", () => {
    expect(fill([1, 2], 0)).toEqual([]);
    expect(fill([], 2)).toEqual([null, null]);
    expect(fill([], -1)).toEqual([]);
  });
});

describe("number series", () => {
  it("continues a steady step, exactly", () => {
    expect(fill([1, 2], 3)).toEqual([3, 4, 5]);
    expect(fill([10, 7, 4], 2)).toEqual([1, -2]);
    expect(fill([0.1, 0.2], 3)).toEqual([0.3, 0.4, 0.5]);
    expect(fill([1.5, 1.75], 2)).toEqual([2, 2.25]);
    expect(fill([1e-7, 2e-7], 1)).toEqual([3e-7]);
  });

  it("copies numbers whose steps differ", () => {
    expect(fill([1, 2, 4], 4)).toEqual([1, 2, 4, 1]);
  });

  it("runs backwards for a fill up or left, given the source nearest-first", () => {
    // A fill up from 5, 6 (top to bottom) receives the source reversed: 6, 5.
    expect(fill([6, 5], 2, { forwards: false })).toEqual([4, 3]);
  });
});

describe("date series (epoch days)", () => {
  it("counts on a day at a time from one date", () => {
    expect(fill([day(2026, 12, 31)], 2, { kind: "date" })).toEqual([day(2027, 1, 1), day(2027, 1, 2)]);
  });

  it("keeps a steady number of days", () => {
    expect(fill([day(2027, 1, 1), day(2027, 1, 8)], 1, { kind: "date" })).toEqual([day(2027, 1, 15)]);
  });

  it("counts in months when every date falls on the same day of the month, clamping to the month's length", () => {
    expect(fill([day(2027, 1, 1), day(2027, 2, 1)], 2, { kind: "date" })).toEqual([day(2027, 3, 1), day(2027, 4, 1)]);
    expect(fill([day(2027, 1, 31), day(2027, 3, 31)], 2, { kind: "date" })).toEqual([day(2027, 5, 31), day(2027, 7, 31)]);
    expect(fill([day(2026, 11, 30), day(2027, 1, 30)], 1, { kind: "date" })).toEqual([day(2027, 3, 30)]);
    expect(fill([day(2027, 1, 31), day(2027, 2, 28)], 1, { kind: "date" })).toEqual([day(2027, 3, 28)]);
  });

  it("counts back a day at a time for a fill up or left from one date", () => {
    expect(fill([day(2027, 1, 1)], 2, { kind: "date", forwards: false })).toEqual([day(2026, 12, 31), day(2026, 12, 30)]);
  });

  it("adds whole months across a year end and clamps 29 February", () => {
    expect(fill([day(2027, 11, 15), day(2027, 12, 15)], 2, { kind: "date" })).toEqual([day(2028, 1, 15), day(2028, 2, 15)]);
    expect(fill([day(2023, 2, 28), day(2024, 2, 28)], 1, { kind: "date" })).toEqual([day(2025, 2, 28)]);
  });

  it("copies dates that follow no step, and anything that is not a date", () => {
    expect(fill([day(2027, 1, 1), day(2027, 1, 3), day(2027, 2, 9)], 1, { kind: "date" })).toEqual([day(2027, 1, 1)]);
    expect(fill([day(2027, 1, 1), day(2027, 1, 1) + 400], 1, { kind: "date" })).toEqual([day(2027, 1, 1) + 800]);
    expect(fill([day(2027, 1, 5), day(2027, 1, 5)], 1, { kind: "date" })).toEqual([day(2027, 1, 5)]);
    expect(fill(["Item 1"], 1, { kind: "date" })).toEqual(["Item 1"]);
  });
});

describe("text patterns", () => {
  it("counts on a trailing number, keeping the text around it", () => {
    expect(fill(["Item 1"], 3)).toEqual(["Item 2", "Item 3", "Item 4"]);
    expect(fill(["Q1", "Q3"], 1)).toEqual(["Q5"]);
    expect(fill(["Row 2a", "Row 4a"], 2)).toEqual(["Row 6a", "Row 8a"]);
    expect(fill(["7"], 1, { kind: "text" })).toEqual(["8"]);
  });

  it("keeps zero padding", () => {
    expect(fill(["INV-0098", "INV-0099"], 2)).toEqual(["INV-0100", "INV-0101"]);
  });

  it("counts down past zero as Excel does, by the number's size", () => {
    expect(fill(["Item 1"], 3, { forwards: false })).toEqual(["Item 0", "Item 1", "Item 2"]);
    expect(fill(["Item 2", "Item 1"], 3)).toEqual(["Item 0", "Item 1", "Item 2"]);
  });

  it("copies text without a number, mismatched text, uneven steps and over-long numbers", () => {
    expect(fill(["alpha"], 2)).toEqual(["alpha", "alpha"]);
    expect(fill(["A1", "B2"], 2)).toEqual(["A1", "B2"]);
    expect(fill(["Q1 2027", "Q3 2027"], 1)).toEqual(["Q1 2027"]);
    expect(fill(["x1", "x1a"], 1)).toEqual(["x1"]);
    expect(fill(["x1", "x2", "x4"], 1)).toEqual(["x1"]);
    expect(fill(["x1", 2], 1)).toEqual(["x1"]);
    expect(fill([2, "x1"], 1)).toEqual([2]);
    expect(fill(["n1234567890123456"], 1)).toEqual(["n1234567890123456"]);
    expect(fill(["Item 1"], 1, { kind: "number" })).toEqual(["Item 1"]);
  });
});

describe("formulas", () => {
  const filler: GridFormulaFiller = {
    shift: (formula, offset) => `${formula}@${String(offset.rows)},${String(offset.columns)}`,
  };

  it("tells formulas from text", () => {
    expect(isGridFormula("=A1")).toBe(true);
    expect(isGridFormula("A1")).toBe(false);
    expect(isGridFormula(3)).toBe(false);
  });

  it("shifts each copy of a formula by its distance from the cell it copies", () => {
    expect(fill(["=A1"], 2, { formulaFiller: filler })).toEqual(["=A1@1,0", "=A1@2,0"]);
    expect(fill(["=A1", "=A2"], 3, { formulaFiller: filler })).toEqual(["=A1@2,0", "=A2@2,0", "=A1@4,0"]);
    expect(fill(["=A1"], 1, { formulaFiller: filler, axis: "columns", forwards: false })).toEqual(["=A1@0,-1"]);
  });

  it("repeats values beside formulas, and formulas themselves without a formula engine", () => {
    expect(fill(["=A1", 5, "five"], 3, { formulaFiller: filler })).toEqual(["=A1@3,0", 5, "five"]);
    expect(fill(["=A1"], 2)).toEqual(["=A1", "=A1"]);
  });
});
