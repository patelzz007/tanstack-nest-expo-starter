import { perRowOption, readCellNumber, readFiniteNumber } from "@repo/ui/components/data-table-cells/shared/cell-number";

describe("readCellNumber", () => {
  it("reads finite numbers and bigints, and names missing or unreadable values", () => {
    expect(readCellNumber(42.5)).toEqual({ kind: "number", value: 42.5 });
    expect(readCellNumber(7n)).toEqual({ kind: "number", value: 7 });
    expect(readCellNumber(null)).toEqual({ kind: "empty" });
    expect(readCellNumber(undefined)).toEqual({ kind: "empty" });
    expect(readCellNumber("12")).toEqual({ kind: "invalid" });
    expect(readCellNumber(true)).toEqual({ kind: "invalid" });
    expect(readCellNumber(Number.NaN)).toEqual({ kind: "invalid" });
    expect(readCellNumber(Number.POSITIVE_INFINITY)).toEqual({ kind: "invalid" });
    expect(readCellNumber(10n ** 400n)).toEqual({ kind: "invalid" });
  });
});

describe("readFiniteNumber", () => {
  it("keeps a finite number and drops anything else", () => {
    expect(readFiniteNumber(3)).toBe(3);
    expect(readFiniteNumber(Number.NaN)).toBeNull();
    expect(readFiniteNumber(null)).toBeNull();
    expect(readFiniteNumber(undefined)).toBeNull();
  });
});

describe("perRowOption", () => {
  it("prefers the per-row accessor, even when it answers nothing", () => {
    const row = { goal: 9 };
    expect(perRowOption(row, 5, undefined)).toBe(5);
    expect(perRowOption(row, 5, (each: { goal: number }) => each.goal)).toBe(9);
    expect(perRowOption(row, 5, () => null)).toBeNull();
    expect(perRowOption(row, undefined, undefined)).toBeUndefined();
  });
});
