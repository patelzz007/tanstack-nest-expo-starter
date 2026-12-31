import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import {
  deriveKpiDisplay,
  historyDirectionOf,
  KpiValueSchema,
  MAX_KPI_HISTORY,
  safePercentage,
  sentimentOf,
  trendDirectionOf,
} from "../kpi";

describe("deriveKpiDisplay", () => {
  it("derives every display value from what the consumer computed", () => {
    const display = deriveKpiDisplay(
      KpiValueSchema.parse({ current: 120, previous: 100, target: 150, forecast: 160, history: [90, 100, 120] }),
    );
    expect(display).toEqual({
      current: 120,
      absoluteChange: 20,
      percentChange: { kind: "value", percent: 20 },
      direction: "up",
      sentiment: "positive",
      target: 150,
      achievement: { kind: "value", percent: 80 },
      variance: -30,
      variancePercent: { kind: "value", percent: -20 },
      forecast: 160,
      forecastVariance: 10,
      historyDirection: "up",
      history: [90, 100, 120],
    });
  });

  it("names a missing base instead of dividing by nothing", () => {
    const display = deriveKpiDisplay(KpiValueSchema.parse({ current: 5 }));
    expect(display).toMatchObject({
      absoluteChange: null,
      percentChange: { kind: "undefined", reason: "no-base" },
      direction: "flat",
      sentiment: "neutral",
      achievement: { kind: "undefined", reason: "no-base" },
      variance: null,
      variancePercent: { kind: "undefined", reason: "no-base" },
      forecastVariance: null,
      historyDirection: null,
    });
    expect(deriveKpiDisplay(KpiValueSchema.parse({ current: 5, forecast: 3 })).forecastVariance).toBeNull();
  });

  it("names a zero base instead of writing Infinity", () => {
    const display = deriveKpiDisplay(KpiValueSchema.parse({ current: 5, previous: 0, target: 0 }));
    expect(display.percentChange).toEqual({ kind: "undefined", reason: "zero-base" });
    expect(display.achievement).toEqual({ kind: "undefined", reason: "zero-base" });
    expect(display.absoluteChange).toBe(5);
  });

  it("reads a rise in a lower-is-better KPI as bad news, and a small move as flat", () => {
    expect(deriveKpiDisplay(KpiValueSchema.parse({ current: 12, previous: 10, polarity: "lower" })).sentiment).toBe("negative");
    expect(deriveKpiDisplay(KpiValueSchema.parse({ current: 8, previous: 10, polarity: "lower" })).sentiment).toBe("positive");
    expect(deriveKpiDisplay(KpiValueSchema.parse({ current: 8, previous: 10, polarity: "neutral" })).sentiment).toBe("neutral");
    expect(deriveKpiDisplay(KpiValueSchema.parse({ current: 10.4, previous: 10, flatTolerance: 0.5 })).direction).toBe("flat");
  });

  it("refuses non-finite numbers and an unbounded history", () => {
    expect(KpiValueSchema.safeParse({ current: Number.NaN }).success).toBe(false);
    expect(KpiValueSchema.safeParse({ current: 1, previous: Number.POSITIVE_INFINITY }).success).toBe(false);
    expect(KpiValueSchema.safeParse({ current: 1, history: Array.from({ length: MAX_KPI_HISTORY + 1 }, () => 1) }).success).toBe(
      false,
    );
  });
});

describe("the display derivations", () => {
  it("uses the base's magnitude, so a smaller loss is an improvement", () => {
    expect(safePercentage(5, -10)).toEqual({ kind: "value", percent: 50 });
    expect(safePercentage(1, 5e-324)).toEqual({ kind: "undefined", reason: "out-of-range" });
  });

  it("reads directions and sentiments", () => {
    expect(trendDirectionOf(3)).toBe("up");
    expect(trendDirectionOf(-3)).toBe("down");
    expect(trendDirectionOf(0)).toBe("flat");
    expect(trendDirectionOf(-0.2, 0.5)).toBe("flat");
    expect(sentimentOf("up", "higher")).toBe("positive");
    expect(sentimentOf("down", "higher")).toBe("negative");
    expect(sentimentOf("flat", "lower")).toBe("neutral");
    expect(historyDirectionOf([])).toBeNull();
    expect(historyDirectionOf([4])).toBeNull();
    expect(historyDirectionOf([4, 9, 1])).toBe("down");
  });

  it("never yields a non-finite percentage (property)", () => {
    fc.assert(
      fc.property(
        fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e9, max: 1e9 }),
        fc.option(fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e9, max: 1e9 }), { nil: null }),
        (part, base) => {
          const result = safePercentage(part, base);
          expect(result.kind === "undefined" || Number.isFinite(result.percent)).toBe(true);
        },
      ),
    );
  });

  it("agrees on direction and the sign of the change (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1e6, max: 1e6 }), fc.integer({ min: -1e6, max: 1e6 }), (current, previous) => {
        const display = deriveKpiDisplay(KpiValueSchema.parse({ current, previous }));
        const expected = ["down", "flat", "up"].at(Math.sign(current - previous) + 1);
        expect(display.direction).toBe(expected);
      }),
    );
  });
});
