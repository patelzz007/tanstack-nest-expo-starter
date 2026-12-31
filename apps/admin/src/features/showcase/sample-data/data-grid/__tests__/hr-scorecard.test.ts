import { describe, expect, it } from "vite-plus/test";

import { HR_SCORECARD_GROUPS, hrScorecardDataset } from "../scenarios/hr-scorecard";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 13, HR Scorecard", () => {
  it("passes every dataset check", () => {
    checkDataset(hrScorecardDataset);
  });

  it("has 24 KPIs in six groups of four, each with a 12-month trend and an index that matches its status", () => {
    const rows = hrScorecardDataset.rows().toArray();
    expect(rows).toHaveLength(24);
    expect(HR_SCORECARD_GROUPS).toHaveLength(6);
    for (const group of HR_SCORECARD_GROUPS) {
      expect(rows.filter((row): boolean => row.group === group)).toHaveLength(4);
    }
    for (const row of rows) {
      expect(row.trend).toHaveLength(12);
      const better = row.polarity === "higher" ? row.actual / row.target : row.target / Math.max(row.actual, 0.1);
      expect(row.index).toBeCloseTo(Math.round(better * 1000) / 10, 6);
      expect(row.status === "on-track").toBe(row.index >= 100);
      expect(row.status === "off-track").toBe(row.index < 90);
    }
    expect(new Set(rows.map((row): string => row.status)).size).toBe(3);
    expect(hrScorecardDataset.rows({ size: 4 }).length).toBe(4);
    expect(fingerprintOf(hrScorecardDataset)).toMatchInlineSnapshot(`"b153ee5d"`);
  });
});
