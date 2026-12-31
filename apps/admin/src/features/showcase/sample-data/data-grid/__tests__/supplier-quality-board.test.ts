import { describe, expect, it } from "vite-plus/test";

import { SUPPLIER_ACCEPT_SCORE, SUPPLIER_SCORE_AXIS, supplierQualityBoardDataset } from "../scenarios/supplier-quality-board";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 18, Supplier Quality Board", () => {
  it("passes every dataset check", () => {
    checkDataset(supplierQualityBoardDataset);
  });

  it("works each accept rate and spend out from the lots and the months", () => {
    for (const row of supplierQualityBoardDataset.rows().toArray()) {
      expect(row.lotScores).toHaveLength(row.lotsInspected);
      for (const score of row.lotScores) {
        expect(score >= SUPPLIER_SCORE_AXIS.min && score <= SUPPLIER_SCORE_AXIS.max).toBe(true);
      }
      const accepted = row.lotScores.filter((score): boolean => score >= SUPPLIER_ACCEPT_SCORE).length;
      expect(row.acceptRate).toBeCloseTo((accepted / row.lotsInspected) * 100, 0);
      expect(row.spend).toBe(row.spendTrend.reduce((sum, amount): number => sum + amount, 0));
    }
    expect(fingerprintOf(supplierQualityBoardDataset)).toMatchInlineSnapshot(`"8e53201d"`);
  });
});
