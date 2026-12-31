import { describe, expect, it } from "vite-plus/test";

import { WHOLESALE_APPLICATION_COUNT, wholesaleOnboardingDataset } from "../scenarios/wholesale-onboarding";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 5, Wholesale Onboarding", () => {
  it("passes every dataset check", () => {
    checkDataset(wholesaleOnboardingDataset);
  });

  it("has 24 applications, some with several doors, and credit limits in whole ringgit up to the request", () => {
    const rows = wholesaleOnboardingDataset.rows().toArray();
    expect(rows).toHaveLength(WHOLESALE_APPLICATION_COUNT);
    expect(rows.some((row): boolean => row.doors.length > 1)).toBe(true);
    for (const row of rows) {
      expect(row.creditLimit % 100).toBe(0);
      expect(row.creditLimit).toBeLessThanOrEqual(row.requestedCredit);
      expect(new Set(row.doors.map((door): string => door.id)).size).toBe(row.doors.length);
      expect(row.history.at(-1)?.at ?? 0).toBeGreaterThanOrEqual(row.submittedAt);
    }
    const checks = new Set(rows.flatMap((row): string[] => Object.values(row.checks)));
    expect([...checks].toSorted()).toEqual(["na", "no", "yes"]);
  });

  it("puts six applications in each queue tile", () => {
    const tiles = wholesaleOnboardingDataset.kpis(wholesaleOnboardingDataset.rows().toArray());
    expect(tiles.slice(0, 4).map((tile): number => tile.value.current)).toEqual([6, 6, 6, 6]);
    expect(fingerprintOf(wholesaleOnboardingDataset)).toMatchInlineSnapshot(`"ff50452b"`);
  });
});
