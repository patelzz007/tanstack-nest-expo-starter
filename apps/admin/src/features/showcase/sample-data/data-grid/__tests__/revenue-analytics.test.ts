import { describe, expect, it } from "vite-plus/test";

import { REVENUE_CHANNELS, REVENUE_SEGMENTS, revenueAnalyticsDataset } from "../scenarios/revenue-analytics";
import { MALAYSIAN_REGIONS } from "../toolkit/sample-places";
import { SAMPLE_MONTHS } from "../toolkit/sample-time";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E4, Revenue analytics", () => {
  it("passes every dataset check", () => {
    checkDataset(revenueAnalyticsDataset);
  });

  it("holds exactly one fact for every month, segment, region and channel", () => {
    const rows = revenueAnalyticsDataset.rows().toArray();
    expect(rows).toHaveLength(
      SAMPLE_MONTHS.length * REVENUE_SEGMENTS.length * MALAYSIAN_REGIONS.length * REVENUE_CHANNELS.length,
    );
    const keys = new Set(rows.map((row): string => [row.period, row.segment, row.region, row.channel].join("|")));
    expect(keys.size).toBe(rows.length);
    expect(rows.at(0)?.quarter).toBe("Q1");
    expect(rows.at(-1)?.quarter).toBe("Q4");
    expect(revenueAnalyticsDataset.kpis([]).at(-1)?.value.current).toBe(0);
    expect(fingerprintOf(revenueAnalyticsDataset)).toMatchInlineSnapshot(`"9e13fb1e"`);
  });
});
