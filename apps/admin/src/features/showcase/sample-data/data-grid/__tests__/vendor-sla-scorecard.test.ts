import { describe, expect, it } from "vite-plus/test";

import { VENDOR_CREDIT_CAP, VENDOR_CREDIT_PER_POINT, vendorSlaScorecardDataset } from "../scenarios/vendor-sla-scorecard";
import { sumMinorUnits } from "../toolkit/sample-values";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 30, Vendor SLA Scorecard", () => {
  it("passes every dataset check", () => {
    checkDataset(vendorSlaScorecardDataset);
  });

  it("has an SLA per area at each of six sites, with gaps to target month by month", () => {
    const rows = vendorSlaScorecardDataset.rows().toArray();
    expect(new Set(rows.map((row): string => row.site)).size).toBe(6);
    expect(new Set(rows.map((row): string => row.area)).size).toBe(5);
    for (const row of rows) {
      row.attainment.forEach((value, month): void => {
        expect(row.gaps[month]).toBeCloseTo(value - row.target, 5);
      });
      expect(row.latest).toBe(row.attainment.at(-1));
      expect(row.monthsMissed).toBe(row.gaps.filter((gap): boolean => gap < 0).length);
    }
    expect(new Set(rows.map((row): string => row.status))).toEqual(new Set(["compliant", "watch", "cure notice"]));
  });

  it("credits missed months pro rata to the shortfall, capped at a share of the year's fees", () => {
    const rows = vendorSlaScorecardDataset.rows().toArray();
    for (const row of rows) {
      const uncapped = sumMinorUnits(
        row.gaps.map((gap): number => Math.round(row.monthlyFee * Math.max(0, -gap) * VENDOR_CREDIT_PER_POINT)),
      );
      expect(row.creditUncapped).toBe(uncapped);
      expect(row.creditCap).toBe(Math.round(row.monthlyFee * 12 * VENDOR_CREDIT_CAP));
      expect(row.credit).toBe(Math.min(uncapped, row.creditCap));
    }
    expect(rows.some((row): boolean => row.creditUncapped > row.creditCap)).toBe(true);
    expect(rows.some((row): boolean => row.credit > 0 && row.credit < row.creditCap)).toBe(true);
    expect(fingerprintOf(vendorSlaScorecardDataset)).toMatchInlineSnapshot(`"ca6fd0e7"`);
  });
});
