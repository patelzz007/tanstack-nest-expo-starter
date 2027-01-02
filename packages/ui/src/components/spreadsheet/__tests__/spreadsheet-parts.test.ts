import { GridDecimal } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { sheetTabIndex } from "../spreadsheet-sheet-tabs";
import { formatSpreadsheetFigure } from "../spreadsheet-status-bar";

describe("the tabs' keys and the status bar's figures", () => {
  it("moves tab focus with the arrows, mirrored right to left", () => {
    expect(sheetTabIndex("ArrowRight", 0, 3, "ltr")).toBe(1);
    expect(sheetTabIndex("ArrowLeft", 0, 3, "ltr")).toBe(2);
    expect(sheetTabIndex("ArrowLeft", 0, 3, "rtl")).toBe(1);
    expect(sheetTabIndex("ArrowRight", 0, 3, "rtl")).toBe(2);
    expect(sheetTabIndex("End", 0, 3, "ltr")).toBe(2);
    expect(sheetTabIndex("Home", 2, 3, "ltr")).toBe(0);
    expect(sheetTabIndex("x", 0, 3, "ltr")).toBeNull();
  });

  it("writes exact figures in the locale", () => {
    const parse = (text: string): GridDecimal => {
      const parsed = GridDecimal.parse(text);
      return parsed.ok ? parsed.value : GridDecimal.zero();
    };
    expect(formatSpreadsheetFigure(parse("12345678901234567.25"), "en-US")).toBe("12,345,678,901,234,567.25");
    expect(formatSpreadsheetFigure(parse("-0.5"), "de-DE")).toBe("-0,5");
    expect(formatSpreadsheetFigure(parse("-0.00000000001"), "en-US")).toBe("0");
    expect(formatSpreadsheetFigure(parse("x"), "en-US")).toBe("0");
  });
});
