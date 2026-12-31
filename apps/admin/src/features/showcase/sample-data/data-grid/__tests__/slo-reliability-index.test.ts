import { describe, expect, it } from "vite-plus/test";

import { SLO_COUNT, sloReliabilityIndexDataset } from "../scenarios/slo-reliability-index";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 4, SLO Reliability Index", () => {
  it("passes every dataset check", () => {
    checkDataset(sloReliabilityIndexDataset);
  });

  it("has 18 SLOs, with SLOs on every tab, and budgets that agree with their state", () => {
    const rows = sloReliabilityIndexDataset.rows().toArray();
    expect(rows).toHaveLength(SLO_COUNT);
    expect(rows.filter((row): boolean => row.state === "exhausted")).toHaveLength(3);
    expect(rows.filter((row): boolean => row.state === "at-risk")).toHaveLength(5);
    expect(rows.filter((row): boolean => row.state === "healthy")).toHaveLength(10);
    for (const row of rows) {
      if (row.state === "exhausted") {
        expect(row.budgetLeft).toBe(0);
        expect(row.level).toBeLessThanOrEqual(row.objective);
      } else {
        expect(row.level).toBeGreaterThanOrEqual(row.objective - 0.001);
        expect(row.budgetLeft < 25).toBe(row.state === "at-risk");
      }
    }
  });

  it("counts the tabs", () => {
    const rows = sloReliabilityIndexDataset.rows().toArray();
    const tiles = new Map(sloReliabilityIndexDataset.kpis(rows).map((tile): [string, number] => [tile.id, tile.value.current]));
    expect([tiles.get("slos"), tiles.get("exhausted"), tiles.get("at-risk"), tiles.get("healthy")]).toEqual([18, 3, 5, 10]);
    expect(fingerprintOf(sloReliabilityIndexDataset)).toMatchInlineSnapshot(`"292e1d7c"`);
  });
});
