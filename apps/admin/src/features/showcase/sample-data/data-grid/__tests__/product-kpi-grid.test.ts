import { describe, expect, it } from "vite-plus/test";

import {
  breaksGuardrails,
  PRODUCT_KPI_COUNT,
  PRODUCT_KPI_MARKETS,
  PRODUCT_KPI_PROMO_WEEKS,
  productKpiGridDataset,
} from "../scenarios/product-kpi-grid";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 8, Product KPI Grid", () => {
  it("passes every dataset check", () => {
    checkDataset(productKpiGridDataset);
  });

  it("has 29 products, a 26-week promotion calendar, ten markets and revenue that sums the weeks", () => {
    const rows = productKpiGridDataset.rows().toArray();
    expect(rows).toHaveLength(PRODUCT_KPI_COUNT);
    expect(PRODUCT_KPI_MARKETS).toHaveLength(10);
    for (const row of rows) {
      expect(row.promoWeeks).toHaveLength(PRODUCT_KPI_PROMO_WEEKS);
      expect(row.promoWeeks.some((week): boolean => week === 1)).toBe(true);
      expect(row.revenue).toBe(row.weeklyRevenue.reduce((sum, week): number => sum + week, 0));
    }
  });

  it("has products on both sides of the default guardrails, and counts the ones outside", () => {
    const rows = productKpiGridDataset.rows().toArray();
    const outside = rows.filter(breaksGuardrails).length;
    expect(outside).toBeGreaterThan(0);
    expect(outside).toBeLessThan(rows.length);
    expect(productKpiGridDataset.kpis(rows).find((tile): boolean => tile.id === "breaches")?.value.current).toBe(outside);
    expect(fingerprintOf(productKpiGridDataset)).toMatchInlineSnapshot(`"90be3d7d"`);
  });
});
