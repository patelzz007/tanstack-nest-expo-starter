import { describe, expect, it } from "vite-plus/test";

import { AnalyticsIntervalSchema } from "../../src/time/analytics-interval";

describe("AnalyticsIntervalSchema", () => {
  it("accepts a day, a week or a month", () => {
    expect(AnalyticsIntervalSchema.options).toEqual(["day", "week", "month"]);
    expect(AnalyticsIntervalSchema.safeParse("year").success).toBe(false);
  });
});
