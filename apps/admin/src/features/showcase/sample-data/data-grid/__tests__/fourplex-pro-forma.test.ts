import { createFormulaEngine } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { FOURPLEX_HORIZONS, FOURPLEX_YEARS, fourplexProFormaDataset } from "../scenarios/fourplex-pro-forma";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 7, Fourplex Pro Forma", () => {
  it("passes every dataset check, its workbook included", () => {
    checkDataset(fourplexProFormaDataset);
  });

  it("has 20 year columns, horizons of 5 to 20 years, and inputs only on input lines", () => {
    expect(FOURPLEX_YEARS).toHaveLength(20);
    expect(FOURPLEX_HORIZONS).toEqual([5, 10, 15, 20]);
    const lines = fourplexProFormaDataset.rows().toArray();
    for (const line of lines) {
      expect(line.editable).toBe(line.kind === "input");
      expect(line.years["y1"] !== null).toBe(line.kind === "input");
      expect(line.years["y2"]).toBeNull();
    }
    const engine = createFormulaEngine(fourplexProFormaDataset.workbook?.() ?? {});
    const roi = (year: string): number => {
      const value = engine.valueOf({ sheetId: "pro-forma", rowId: "roi", columnId: year });
      return value.kind === "number" ? value.value : Number.NaN;
    };
    // The workbook holds money in ringgit, as a spreadsheet does; the lines hold it in sen.
    const otherIncome = lines.find((line): boolean => line.id === "otherIncome");
    expect(engine.valueOf({ sheetId: "pro-forma", rowId: "otherIncome", columnId: "y1" })).toEqual({
      kind: "number",
      value: (otherIncome?.years["y1"] ?? Number.NaN) / 100,
    });
    // Rent grows faster than nothing: the twentieth year's ROI is above the first's.
    expect(roi("y20")).toBeGreaterThan(roi("y1"));
    expect(fingerprintOf(fourplexProFormaDataset)).toMatchInlineSnapshot(`"e96d720e"`);
  });
});
