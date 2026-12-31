import { describe, expect, it } from "vite-plus/test";

import { CATEGORY_MARGIN_MONTHS, CATEGORY_MARGIN_WEEKS, categoryMarginDataset } from "../scenarios/category-margin";
import { sumMinorUnits } from "../toolkit/sample-values";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 24, Category Margin", () => {
  it("passes every dataset check", () => {
    checkDataset(categoryMarginDataset);
  });

  it("is a three-level tree whose parents sum their children exactly", () => {
    const rows = categoryMarginDataset.rows().toArray();
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(rows.filter((row): boolean => row.depth === 0)).toHaveLength(4);
    expect(rows.filter((row): boolean => row.depth === 2)).toHaveLength(36);
    for (const row of rows) {
      expect(row.path).toHaveLength(row.depth + 1);
      expect(row.name).toBe(row.path.at(-1));
      if (row.parentId === null) {
        expect(row.depth).toBe(0);
        continue;
      }
      const parent = byId.get(row.parentId);
      expect(parent?.depth).toBe(row.depth - 1);
      expect(row.path.slice(0, -1)).toEqual(parent?.path);
    }
    for (const parent of rows.filter((row): boolean => row.depth < 2)) {
      const children = rows.filter((row): boolean => row.parentId === parent.id);
      expect(parent.yearRevenue).toBe(sumMinorUnits(children.map((child): number => child.yearRevenue)));
      expect(parent.yearProfit).toBe(sumMinorUnits(children.map((child): number => child.yearProfit)));
      for (const month of CATEGORY_MARGIN_MONTHS) {
        expect(parent.revenue[month]).toBe(sumMinorUnits(children.map((child): number => child.revenue[month] ?? 0)));
      }
    }
  });

  it("works out rates and basis-point moves from the money, and KPIs from the roots", () => {
    const rows = categoryMarginDataset.rows().toArray();
    for (const row of rows) {
      expect(row.marginRate).toBeCloseTo((row.yearProfit / row.yearRevenue) * 100, 1);
      expect(row.momBps).toBe(Math.round(((row.margin["2026-12"] ?? 0) - (row.margin["2026-11"] ?? 0)) * 100));
      expect(row.promoWeeks).toHaveLength(CATEGORY_MARGIN_WEEKS);
    }
    const revenue = categoryMarginDataset.kpis(rows).find((kpi): boolean => kpi.id === "revenue");
    const lines = rows.filter((row): boolean => row.depth === 2);
    expect(revenue?.value.current).toBe(sumMinorUnits(lines.map((row): number => row.yearRevenue)));
    expect(categoryMarginDataset.rows({ size: 10 }).length).toBe(10);
    expect(fingerprintOf(categoryMarginDataset)).toMatchInlineSnapshot(`"2b97c1d4"`);
  });
});
