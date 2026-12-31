import { describe, expect, it } from "vite-plus/test";

import { STORE_KPI_MARKETS, STORE_KPI_MONTHS, storeKpiBoardDataset } from "../scenarios/store-kpi-board";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 16, Store KPI Board", () => {
  it("passes every dataset check", () => {
    checkDataset(storeKpiBoardDataset);
  });

  it("has 94 stores in 10 countries, each with 12 months of change and a basket worked out from sales", () => {
    const rows = storeKpiBoardDataset.rows().toArray();
    expect(rows).toHaveLength(94);
    expect(STORE_KPI_MARKETS).toHaveLength(10);
    expect(new Set(rows.map((row): string => row.countryCode)).size).toBe(10);
    for (const row of rows) {
      expect(Object.keys(row.monthlySalesChange)).toEqual(STORE_KPI_MONTHS);
      expect(row.basket).toBe(Math.round(row.sales / row.transactions));
      expect(row.salesChange).toBeCloseTo((row.sales / row.salesPriorYear - 1) * 100, 1);
    }
    expect(new Set(rows.map((row): string => row.format)).size).toBe(5);
    expect(fingerprintOf(storeKpiBoardDataset)).toMatchInlineSnapshot(`"029a0d88"`);
  });
});
