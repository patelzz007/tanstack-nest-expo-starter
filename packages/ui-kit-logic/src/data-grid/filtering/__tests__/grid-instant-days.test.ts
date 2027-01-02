import { describe, expect, it } from "vite-plus/test";

import {
  createFixedGridClock,
  type GridDayComparison,
  gridInstantDayFilter,
  gridInstantDayRangeFilter,
  gridInstantLastDaysFilter,
} from "../../index";

const KL = "Asia/Kuala_Lumpur";
const NEW_YORK = "America/New_York";
/** 2027-01-01T00:00 in Kuala Lumpur (UTC+8). */
const KL_NEW_YEAR = Date.UTC(2026, 11, 31, 16);
const DAY = 86_400_000;

describe("gridInstantDayFilter", () => {
  it("reads a day in the viewer's zone, so one instant falls on different days for different viewers", () => {
    // 1 January 2027, 01:00 in Kuala Lumpur is 31 December 2026, 12:00 in New York.
    const instant = KL_NEW_YEAR + 3_600_000;
    const inKl = gridInstantDayFilter("updatedAt", "on", "2027-01-01", KL);
    expect(inKl).toEqual({
      ok: true,
      value: {
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "updatedAt", operator: "gte", value: KL_NEW_YEAR },
          { kind: "condition", field: "updatedAt", operator: "lt", value: KL_NEW_YEAR + DAY },
        ],
      },
    });
    const inNewYork = gridInstantDayFilter("updatedAt", "on", "2026-12-31", NEW_YORK);
    expect(inNewYork.ok && inNewYork.value).toMatchObject({
      children: [{ value: Date.UTC(2026, 11, 31, 5) }, { value: Date.UTC(2027, 0, 1, 5) }],
    });
    expect(instant).toBeGreaterThanOrEqual(Date.UTC(2026, 11, 31, 5));
    expect(instant).toBeLessThan(Date.UTC(2027, 0, 1, 5));
  });

  it("builds before, after and the inclusive comparisons from the day's bounds", () => {
    const value = (comparison: GridDayComparison): object => {
      const result = gridInstantDayFilter("t", comparison, "2027-01-01", KL);
      return result.ok ? result.value : result.error;
    };
    expect(value("before")).toEqual({ kind: "condition", field: "t", operator: "lt", value: KL_NEW_YEAR });
    expect(value("onOrAfter")).toEqual({ kind: "condition", field: "t", operator: "gte", value: KL_NEW_YEAR });
    expect(value("after")).toEqual({ kind: "condition", field: "t", operator: "gte", value: KL_NEW_YEAR + DAY });
    expect(value("onOrBefore")).toEqual({ kind: "condition", field: "t", operator: "lt", value: KL_NEW_YEAR + DAY });
    expect(value("notOn")).toEqual({
      kind: "group",
      combinator: "or",
      children: [
        { kind: "condition", field: "t", operator: "lt", value: KL_NEW_YEAR },
        { kind: "condition", field: "t", operator: "gte", value: KL_NEW_YEAR + DAY },
        { kind: "condition", field: "t", operator: "isEmpty" },
      ],
    });
  });

  it("gives a day of 23 hours where the clocks go forward", () => {
    const spring = gridInstantDayFilter("t", "on", "2027-03-14", NEW_YORK);
    expect(spring.ok && spring.value).toMatchObject({
      children: [{ value: Date.UTC(2027, 2, 14, 5) }, { value: Date.UTC(2027, 2, 15, 4) }],
    });
  });

  it("refuses a day that is not YYYY-MM-DD and a zone the runtime does not know", () => {
    expect(gridInstantDayFilter("t", "on", "1 Jan", KL)).toEqual({
      ok: false,
      error: { code: "invalid-day", message: '"1 Jan" is not a YYYY-MM-DD day' },
    });
    expect(gridInstantDayFilter("t", "on", "2027-01-01", "Mars/Olympus")).toEqual({
      ok: false,
      error: { code: "invalid-time-zone", message: '"Mars/Olympus" is not a time zone' },
    });
  });
});

describe("gridInstantDayRangeFilter", () => {
  it("covers every instant from the first day's start to the last day's end", () => {
    expect(gridInstantDayRangeFilter("t", "2027-01-01", "2027-01-03", KL)).toEqual({
      ok: true,
      value: {
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "t", operator: "gte", value: KL_NEW_YEAR },
          { kind: "condition", field: "t", operator: "lt", value: KL_NEW_YEAR + 3 * DAY },
        ],
      },
    });
  });

  it("refuses a range that ends before it starts, and bad days at either end", () => {
    expect(gridInstantDayRangeFilter("t", "2027-01-03", "2027-01-01", KL)).toEqual({
      ok: false,
      error: { code: "invalid-range", message: "The range ends (2027-01-01) before it starts (2027-01-03)" },
    });
    expect(gridInstantDayRangeFilter("t", "x", "2027-01-01", KL).ok).toBe(false);
    expect(gridInstantDayRangeFilter("t", "2027-01-01", "y", KL).ok).toBe(false);
  });
});

describe("gridInstantLastDaysFilter", () => {
  it("covers the last days up to the end of today, as the clock reads in the viewer's zone", () => {
    // 1 January 2027, 01:00 in Kuala Lumpur: today there is 1 January.
    const clock = createFixedGridClock(KL_NEW_YEAR + 3_600_000);
    expect(gridInstantLastDaysFilter("t", 7, clock, KL)).toEqual({
      ok: true,
      value: {
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "t", operator: "gte", value: KL_NEW_YEAR - 6 * DAY },
          { kind: "condition", field: "t", operator: "lt", value: KL_NEW_YEAR + DAY },
        ],
      },
    });
  });

  it("refuses less than one day, a fraction of a day and an unknown zone", () => {
    const clock = createFixedGridClock(0);
    expect(gridInstantLastDaysFilter("t", 0, clock, KL).ok).toBe(false);
    expect(gridInstantLastDaysFilter("t", 1.5, clock, KL).ok).toBe(false);
    expect(gridInstantLastDaysFilter("t", 1, clock, "Nowhere")).toEqual({
      ok: false,
      error: { code: "invalid-time-zone", message: '"Nowhere" is not a time zone' },
    });
  });
});
