import { describe, expect, it } from "vite-plus/test";

import {
  SUPPORT_FIRST_REPLY_TARGET_MINUTES,
  SUPPORT_RESOLUTION_TARGET_HOURS,
  supportScorecardDataset,
} from "../scenarios/support-scorecard";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 17, Support Scorecard", () => {
  it("passes every dataset check", () => {
    checkDataset(supportScorecardDataset);
  });

  it("flags the SLA exactly when a time misses its target, and scales to the size asked", () => {
    const rows = supportScorecardDataset.rows().toArray();
    for (const row of rows) {
      const late =
        row.firstReplyMinutes > SUPPORT_FIRST_REPLY_TARGET_MINUTES || row.resolutionHours > SUPPORT_RESOLUTION_TARGET_HOURS;
      expect(row.sla).toBe(late ? "breached" : "met");
      expect(row.slaBreaches > 0).toBe(late);
      expect(row.qaByChannel.map((entry): string => entry.channel)).toEqual(["Email", "Chat", "Phone", "Social"]);
    }
    expect(new Set(rows.map((row): string => row.sla)).size).toBe(2);
    expect(supportScorecardDataset.rows({ size: 150 }).length).toBe(150);
    expect(new Set(rows.map((row): string => row.agent)).size).toBe(rows.length);
    expect(fingerprintOf(supportScorecardDataset)).toMatchInlineSnapshot(`"5ec8a686"`);
  });
});
