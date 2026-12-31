import { describe, expect, it } from "vite-plus/test";

import { CAMPAIGN_REVIEW_WEEKS, campaignTargetReviewDataset } from "../scenarios/campaign-target-review";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 3, Campaign Target Review", () => {
  it("passes every dataset check", () => {
    checkDataset(campaignTargetReviewDataset);
  });

  it("sums the weeks into actual and target, and splits the variance around zero", () => {
    const rows = campaignTargetReviewDataset.rows().toArray();
    for (const row of rows) {
      expect(row.weeklyActuals).toHaveLength(CAMPAIGN_REVIEW_WEEKS);
      expect(row.actual).toBe(row.weeklyActuals.reduce((sum, week): number => sum + week, 0));
      expect(row.target).toBe(row.weeklyTargets.reduce((sum, week): number => sum + week, 0));
      expect(row.variance).toBe(row.actual - row.target);
    }
    expect(rows.some((row): boolean => row.variance < 0)).toBe(true);
    expect(rows.some((row): boolean => row.variance > 0)).toBe(true);
  });

  it("fills every channel band", () => {
    const channels = new Set(
      campaignTargetReviewDataset
        .rows()
        .toArray()
        .map((row): string => row.channel),
    );
    expect(channels.size).toBe(5);
    expect(fingerprintOf(campaignTargetReviewDataset)).toMatchInlineSnapshot(`"2ead7b1e"`);
  });
});
