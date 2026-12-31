import { describe, expect, it } from "vite-plus/test";

import { FACTORY_COUNT, FACTORY_OTIF_GOAL, factoryScorecardDataset } from "../scenarios/factory-scorecard";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 11, Factory Scorecard", () => {
  it("passes every dataset check", () => {
    checkDataset(factoryScorecardDataset);
  });

  it("ranks 26 factories by spend, with last ranking's ranks a permutation of today's", () => {
    const rows = factoryScorecardDataset.rows().toArray();
    expect(rows).toHaveLength(FACTORY_COUNT);
    rows.forEach((row, index): void => {
      expect(row.rank).toBe(index + 1);
      expect(row.rankChange).toBe(row.previousRank - row.rank);
      expect(row.spend).toBeLessThanOrEqual(rows[Math.max(0, index - 1)]?.spend ?? 0);
    });
    expect(rows.map((row): number => row.previousRank).toSorted((left, right): number => left - right)).toEqual(
      rows.map((row): number => row.rank),
    );
    expect(rows.some((row): boolean => row.rankChange !== 0)).toBe(true);
  });

  it("makes every call, each following its OTIF band, on one shared goal", () => {
    const rows = factoryScorecardDataset.rows().toArray();
    expect(new Set(rows.map((row): string => row.call)).size).toBe(4);
    for (const row of rows) {
      expect(row.otifGoal).toBe(FACTORY_OTIF_GOAL);
      expect(row.call === "Increase").toBe(row.otif >= 96);
      expect(row.call === "Exit").toBe(row.otif < 85);
    }
    expect(factoryScorecardDataset.rows({ size: 1 }).toArray()).toHaveLength(1);
    expect(fingerprintOf(factoryScorecardDataset)).toMatchInlineSnapshot(`"ebfbe2d3"`);
  });
});
