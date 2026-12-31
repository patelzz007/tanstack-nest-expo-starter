import { describe, expect, it } from "vite-plus/test";

import { SALES_TO_TARGET_MONTHS, salesToTargetDataset } from "../scenarios/sales-to-target";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 21, Sales to Target", () => {
  it("passes every dataset check", () => {
    checkDataset(salesToTargetDataset);
  });

  it("has one territory per state under five region rails, each span's variance being actual less target", () => {
    const rows = salesToTargetDataset.rows().toArray();
    expect(rows).toHaveLength(16);
    expect(new Set(rows.map((row): string => row.region)).size).toBe(5);
    for (const row of rows) {
      expect(row.monthVariance).toBe(row.monthActual - row.monthTarget);
      expect(row.quarterVariance).toBe(row.quarterActual - row.quarterTarget);
      expect(row.ytdVariance).toBe(row.ytdActual - row.ytdTarget);
      expect(row.quarterActual).toBeGreaterThan(row.monthActual);
      expect(row.ytdActual).toBeGreaterThan(row.quarterActual);
      expect(row.ytdAttainment).toBeCloseTo((row.ytdActual / row.ytdTarget) * 100, 0);
      expect(Object.keys(row.monthlyAttainment)).toEqual(SALES_TO_TARGET_MONTHS);
    }
    expect(fingerprintOf(salesToTargetDataset)).toMatchInlineSnapshot(`"e786eeea"`);
  });
});
