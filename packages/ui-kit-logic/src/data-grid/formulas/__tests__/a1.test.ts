import { describe, expect, it } from "vite-plus/test";

import {
  a1ColumnIndex,
  a1ColumnLetters,
  formatA1Position,
  formatFormulaSheetQualifier,
  isFormulaLogicalLiteral,
  isValidFormulaSheetName,
  looksLikeA1Reference,
} from "../a1";

describe("A1 addressing", () => {
  it("turns column indexes into letters and back", () => {
    for (const [index, letters] of [
      [0, "A"],
      [25, "Z"],
      [26, "AA"],
      [701, "ZZ"],
      [16_383, "XFD"],
    ] satisfies [number, string][]) {
      expect(a1ColumnLetters(index)).toBe(letters);
      expect(a1ColumnIndex(letters)).toBe(index);
    }
    expect(a1ColumnIndex("xfd")).toBe(16_383);
  });

  it("writes a position with its pins", () => {
    expect(formatA1Position(1, 1, false, false)).toBe("B2");
    expect(formatA1Position(1, 1, true, true)).toBe("$B$2");
    expect(formatA1Position(1, 1, true, false)).toBe("$B2");
    expect(formatA1Position(1, 1, false, true)).toBe("B$2");
  });

  it("knows text shaped like a reference or a logical", () => {
    expect(looksLikeA1Reference("XFD1048576")).toBe(true);
    expect(looksLikeA1Reference("ABCD1")).toBe(false);
    expect(looksLikeA1Reference("Tax")).toBe(false);
    expect(isFormulaLogicalLiteral("true")).toBe(true);
    expect(isFormulaLogicalLiteral("False")).toBe(true);
    expect(isFormulaLogicalLiteral("yes")).toBe(false);
  });

  it("quotes a sheet name only when it must", () => {
    expect(formatFormulaSheetQualifier("Sheet2")).toBe("Sheet2!");
    expect(formatFormulaSheetQualifier("q1.data_2")).toBe("q1.data_2!");
    expect(formatFormulaSheetQualifier("My Sheet")).toBe("'My Sheet'!");
    expect(formatFormulaSheetQualifier("it's")).toBe("'it''s'!");
    expect(formatFormulaSheetQualifier("2027")).toBe("'2027'!");
    expect(formatFormulaSheetQualifier("A1")).toBe("'A1'!");
    expect(formatFormulaSheetQualifier("TRUE")).toBe("'TRUE'!");
  });

  it("accepts the sheet names Excel accepts", () => {
    expect(isValidFormulaSheetName("Q1 sales")).toBe(true);
    expect(isValidFormulaSheetName("it's")).toBe(true);
    expect(isValidFormulaSheetName("")).toBe(false);
    expect(isValidFormulaSheetName("   ")).toBe(false);
    expect(isValidFormulaSheetName("x".repeat(32))).toBe(false);
    for (const forbidden of ["a:b", "a\\b", "a/b", "a?b", "a*b", "a[b", "a]b", "'quoted", "quoted'"]) {
      expect(isValidFormulaSheetName(forbidden)).toBe(false);
    }
  });
});
