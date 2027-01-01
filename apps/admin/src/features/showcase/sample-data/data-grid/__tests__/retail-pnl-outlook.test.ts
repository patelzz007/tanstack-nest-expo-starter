import { createFormulaEngine } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import {
  RETAIL_PNL_ACTUAL_MONTHS,
  RETAIL_PNL_FORECAST_MONTHS,
  RETAIL_PNL_MONTHS,
  RETAIL_PNL_TOLERANCE_PERCENT,
  retailPnlOutlookDataset,
} from "../scenarios/retail-pnl-outlook";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 15, Retail P&L Outlook", () => {
  it("passes every dataset check, its workbook included", () => {
    checkDataset(retailPnlOutlookDataset);
  });

  it("has 18 lines in 5 sections, actuals Jan–Sep and a forecast Oct–Dec typed into the input lines", () => {
    const lines = retailPnlOutlookDataset.rows().toArray();
    expect(lines).toHaveLength(18);
    expect(new Set(lines.map((line): string => line.section)).size).toBe(5);
    expect(RETAIL_PNL_MONTHS).toHaveLength(12);
    expect([...RETAIL_PNL_ACTUAL_MONTHS, ...RETAIL_PNL_FORECAST_MONTHS]).toEqual(RETAIL_PNL_MONTHS);
    expect(RETAIL_PNL_FORECAST_MONTHS).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(RETAIL_PNL_TOLERANCE_PERCENT).toBe(5);
    for (const line of lines) {
      const typed = Object.values(line.months).filter((amount): boolean => amount !== null);
      expect(typed).toHaveLength(line.kind === "input" ? 12 : 0);
      expect(line.editable).toBe(line.kind === "input");
      expect(line.confidence === null).toBe(line.kind !== "input");
      expect(line.budget === null).toBe(line.kind !== "input" || line.id === "priorYearProfit");
      expect(line.format).toBe(line.kind === "rate" ? "percentage" : "currency");
    }
  });

  it("works every month's operating profit out from its lines", () => {
    const workbook = retailPnlOutlookDataset.workbook?.();
    const engine = createFormulaEngine(workbook ?? {});
    const value = (rowId: string, columnId: string): number => {
      const result = engine.valueOf({ sheetId: "outlook", rowId, columnId });
      return result.kind === "number" ? result.value : Number.NaN;
    };
    for (const month of RETAIL_PNL_MONTHS) {
      expect(value("operatingProfit", month)).toBe(value("grossMargin", month) - value("opex", month));
      expect(value("netRevenue", month)).toBe(
        value("storeSales", month) + value("onlineSales", month) + value("wholesale", month),
      );
    }
    // The workbook holds money in ringgit, as a spreadsheet does; the lines hold it in sen.
    const storeSales = retailPnlOutlookDataset.rows().toArray().at(0);
    expect(value("storeSales", "2026-01")).toBe((storeSales?.months["2026-01"] ?? Number.NaN) / 100);
    expect(value("storeSales", "budget")).toBe((storeSales?.budget ?? Number.NaN) / 100);
    expect(fingerprintOf(retailPnlOutlookDataset)).toMatchInlineSnapshot(`"a7f31e47"`);
  });
});
