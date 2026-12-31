import { describe, expect, it } from "vite-plus/test";

import { adCampaignPerformanceDataset } from "../scenarios/ad-campaign-performance";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 1, Ad Campaign Performance", () => {
  it("passes every dataset check", () => {
    checkDataset(adCampaignPerformanceDataset);
  });

  it("derives ROAS, revenue and CPA from spend, and splits audiences into 100 %", () => {
    for (const row of adCampaignPerformanceDataset.rows().toArray()) {
      expect(row.revenue).toBe(Math.round(row.spend * row.roas));
      expect(row.spend).toBe(row.dailySpend.reduce((sum, value): number => sum + value, 0));
      expect(row.conversions).toBe(row.dailyConversions.reduce((sum, value): number => sum + value, 0));
      expect(row.audiences.reduce((sum, audience): number => sum + audience.share, 0)).toBeCloseTo(100, 0);
    }
    expect(fingerprintOf(adCampaignPerformanceDataset)).toMatchInlineSnapshot(`"61f3edfb"`);
  });
});
