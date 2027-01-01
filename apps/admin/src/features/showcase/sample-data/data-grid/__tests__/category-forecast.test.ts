import { createFormulaEngine } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { CATEGORY_FORECAST_MONTHS, CATEGORY_GROWTH_RANGE, categoryForecastDataset } from "../scenarios/category-forecast";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 19, Category Forecast", () => {
  it("passes every dataset check, its workbook included", () => {
    checkDataset(categoryForecastDataset);
  });

  it("forecasts every month from last year and the growth slider, in whole sen", () => {
    const rows = categoryForecastDataset.rows().toArray();
    expect(rows).toHaveLength(18);
    expect(new Set(rows.map((row): string => row.department)).size).toBe(6);
    for (const row of rows) {
      expect(row.growth >= CATEGORY_GROWTH_RANGE.min && row.growth <= CATEGORY_GROWTH_RANGE.max).toBe(true);
      for (const month of CATEGORY_FORECAST_MONTHS) {
        expect(row.lastYear[month] % 100).toBe(0);
        expect(row.forecast[month]).toBe((row.lastYear[month] * (100 + row.growth)) / 100);
      }
      expect(row.outlook).toBe(Object.values(row.forecast).reduce((sum, amount): number => sum + amount, 0));
    }
  });

  it("works the same forecast out in the workbook as in the rows, the workbook in ringgit", () => {
    const workbook = categoryForecastDataset.workbook?.();
    // Both sheets name their lines in column A, so the history reads as well as the forecast.
    expect(workbook?.sheets.map((sheet): string | undefined => sheet.columnIds.at(0))).toEqual(["label", "label"]);
    const engine = createFormulaEngine(workbook ?? {});
    for (const row of categoryForecastDataset.rows().toArray()) {
      for (const month of CATEGORY_FORECAST_MONTHS) {
        const forecast = engine.valueOf({ sheetId: "forecast", rowId: row.id, columnId: month });
        expect(forecast.kind === "number" ? forecast.value : Number.NaN).toBeCloseTo(row.forecast[month] / 100, 6);
      }
      const vsPlan = engine.valueOf({ sheetId: "forecast", rowId: row.id, columnId: "vsPlan" });
      expect(vsPlan.kind === "number" ? vsPlan.value : Number.NaN).toBeCloseTo(row.outlookVsPlan, 0);
    }
    expect(fingerprintOf(categoryForecastDataset)).toMatchInlineSnapshot(`"63778b8b"`);
  });
});
