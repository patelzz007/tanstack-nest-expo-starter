import { describe, expect, it } from "vite-plus/test";

import { STOCK_MIX_CATEGORIES, STOCK_MIX_SEASONS, stockMixDataset } from "../scenarios/stock-mix";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 6, Stock Mix", () => {
  it("passes every dataset check, its workbook included", () => {
    checkDataset(stockMixDataset);
  });

  it("gives every store and the target a mix of whole percentages that adds up to 100", () => {
    for (const row of stockMixDataset.rows().toArray()) {
      expect(Object.keys(row.shares)).toEqual([...STOCK_MIX_CATEGORIES]);
      expect(Object.values(row.shares).reduce((sum, share): number => sum + share, 0)).toBe(100);
      expect(Object.values(row.targetShares).reduce((sum, share): number => sum + share, 0)).toBe(100);
      for (const category of STOCK_MIX_CATEGORIES) {
        expect(row.orderUnits[category]).toBe(Math.round((row.capacity * (row.shares[category] ?? 0)) / 100));
      }
    }
  });

  it("has one sheet per season, and the rows are the first season's sheet", () => {
    const workbook = stockMixDataset.workbook?.();
    expect(workbook?.sheets.map((sheet): string => sheet.name)).toEqual(STOCK_MIX_SEASONS.map((season): string => season.name));
    const rows = stockMixDataset.rows().toArray();
    const first = rows.at(0);
    const cell = workbook?.cells.find(
      (edit): boolean => edit.cell.sheetId === "cny" && edit.cell.rowId === first?.id && edit.cell.columnId === "apparel",
    );
    expect(cell?.input).toEqual({ kind: "number", value: first?.shares["apparel"] });
    expect(fingerprintOf(stockMixDataset)).toMatchInlineSnapshot(`"6d94c2d9"`);
  });
});
