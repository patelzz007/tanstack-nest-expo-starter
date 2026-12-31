import { describe, expect, it } from "vite-plus/test";

import { BRAND_SCORECARD_BRANDS, brandScorecardDataset } from "../scenarios/brand-scorecard";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 25, Brand Scorecard", () => {
  it("passes every dataset check", () => {
    checkDataset(brandScorecardDataset);
  });

  it("is transposed: one value and twelve months per brand on every metric row", () => {
    const brandIds = BRAND_SCORECARD_BRANDS.map((brand): string => brand.id);
    expect(new Set(brandIds).size).toBe(8);
    for (const brand of BRAND_SCORECARD_BRANDS) {
      expect(brand.mark).toBe(brand.name.slice(0, 2).toUpperCase());
    }
    for (const row of brandScorecardDataset.rows().toArray()) {
      expect(Object.keys(row.values)).toEqual(brandIds);
      expect(Object.keys(row.monthly)).toEqual(brandIds);
      for (const brand of brandIds) {
        expect(row.values[brand]).toBe(row.monthly[brand]?.at(-1));
      }
      if (row.format === "currency") {
        for (const value of Object.values(row.values)) {
          expect(Number.isSafeInteger(value)).toBe(true);
        }
      }
      const latest = Object.values(row.values);
      const best = row.polarity === "higher" ? Math.max(...latest) : Math.min(...latest);
      expect(row.values[row.leader]).toBe(best);
    }
  });

  it("counts the metrics each brand leads", () => {
    const rows = brandScorecardDataset.rows().toArray();
    const most = brandScorecardDataset.kpis(rows).find((kpi): boolean => kpi.id === "mostLeads")?.value.current ?? 0;
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(rows.length);
    expect(brandScorecardDataset.kpis([]).find((kpi): boolean => kpi.id === "mostLeads")?.value.current).toBe(0);
    expect(fingerprintOf(brandScorecardDataset)).toMatchInlineSnapshot(`"d5ff4579"`);
  });
});
