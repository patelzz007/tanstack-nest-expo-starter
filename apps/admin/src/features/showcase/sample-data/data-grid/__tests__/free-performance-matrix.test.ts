import { describe, expect, it } from "vite-plus/test";

import { PERFORMANCE_MATRIX_WEEKS, performanceMatrixDataset } from "../free/performance-matrix";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("free-example data F2, Performance matrix", () => {
  it("passes every dataset check", () => {
    checkDataset(performanceMatrixDataset);
  });

  it("scores every one of the 36 weeks, and totals them", () => {
    expect(PERFORMANCE_MATRIX_WEEKS).toHaveLength(36);
    expect(PERFORMANCE_MATRIX_WEEKS.at(0)).toBe("2026-01-05");
    const rows = performanceMatrixDataset.rows().slice(0, 50);
    for (const row of rows) {
      const scores = PERFORMANCE_MATRIX_WEEKS.map((week): number => row.scores[week] ?? -1);
      expect(scores.every((score): boolean => score >= 0 && score <= 100)).toBe(true);
      expect(row.total).toBe(scores.reduce((sum, score): number => sum + score, 0));
    }
    expect(performanceMatrixDataset.rows().at(999)).toEqual(performanceMatrixDataset.rows().at(999));
    expect(fingerprintOf(performanceMatrixDataset)).toMatchInlineSnapshot(`"0677f367"`);
  });
});
