import { isKnownCurrencyCode } from "@repo/ui-kit-logic";
import * as fc from "fast-check";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { APAC_MARKETS, MALAYSIAN_REGIONS, MALAYSIAN_STATES } from "../sample-places";
import { createSampleRandom } from "../sample-random";
import {
  addDays,
  DAY_MS,
  instantBetween,
  isWeekend,
  localDateOf,
  localDates,
  MAX_SAMPLE_DAYS,
  preciseInstant,
  SAMPLE_AS_OF_MS,
  SAMPLE_MONTHS,
  SAMPLE_WINDOW_END_MS,
  SAMPLE_WINDOW_START_MS,
  sampleInstant,
  startOfLocalDate,
} from "../sample-time";
import {
  MAX_SERIES_LENGTH,
  moneyBetween,
  percentBetween,
  percentOf,
  recordId,
  ringgit,
  roundMoneyBetween,
  SAMPLE_CURRENCY,
  SAMPLE_LOCALE,
  sampleSeries,
  sampleSku,
  sumMinorUnits,
} from "../sample-values";

beforeAll(() => {
  fc.configureGlobal({ seed: 51_012, numRuns: 100 });
});

describe("places", () => {
  it("lists Malaysia's 16 states and territories, each in a known region, with unique codes", () => {
    expect(MALAYSIAN_STATES).toHaveLength(16);
    expect(new Set(MALAYSIAN_STATES.map((state): string => state.code)).size).toBe(16);
    for (const state of MALAYSIAN_STATES) {
      expect(MALAYSIAN_REGIONS).toContain(state.region);
    }
  });

  it("lists APAC markets with real ISO 4217 currencies, Malaysia first", () => {
    expect(APAC_MARKETS.at(0)?.currency).toBe("MYR");
    for (const market of APAC_MARKETS) {
      expect(isKnownCurrencyCode(market.currency), market.currency).toBe(true);
      expect(market.iso2).toMatch(/^[A-Z]{2}$/u);
    }
  });
});

describe("time", () => {
  it("fixes the window to 2026 in Kuala Lumpur, so screenshots are stable", () => {
    expect(new Date(SAMPLE_WINDOW_START_MS).toISOString()).toBe("2025-12-31T16:00:00.000Z");
    expect(new Date(SAMPLE_WINDOW_END_MS).toISOString()).toBe("2026-12-31T16:00:00.000Z");
    expect(SAMPLE_AS_OF_MS).toBe(SAMPLE_WINDOW_END_MS);
    expect(SAMPLE_MONTHS.map((month): string => month.id)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(SAMPLE_MONTHS.at(11)).toEqual({ id: "2026-12", label: "Dec", firstDay: "2026-12-01" });
  });

  it("draws instants on whole minutes inside the window, and to the millisecond when asked", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        const random = createSampleRandom(seed);
        const instant = sampleInstant(random);
        expect(instant >= SAMPLE_WINDOW_START_MS && instant < SAMPLE_WINDOW_END_MS).toBe(true);
        expect(instant % 60_000).toBe(0);
        const precise = preciseInstant(random);
        expect(precise >= SAMPLE_WINDOW_START_MS && precise < SAMPLE_WINDOW_END_MS).toBe(true);
      }),
    );
    expect(instantBetween(createSampleRandom(1), 1000, 1000)).toBe(1000);
  });

  it("counts calendar days in Malaysia's calendar", () => {
    expect(localDateOf(SAMPLE_WINDOW_START_MS)).toBe("2026-01-01");
    expect(localDateOf(SAMPLE_WINDOW_END_MS - 1)).toBe("2026-12-31");
    expect(startOfLocalDate("2026-01-01")).toBe(SAMPLE_WINDOW_START_MS);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(startOfLocalDate("2026-01-02") - startOfLocalDate("2026-01-01")).toBe(DAY_MS);
    // 2026-01-03 is a Saturday, 2026-01-05 a Monday.
    expect(isWeekend("2026-01-03")).toBe(true);
    expect(isWeekend("2026-01-05")).toBe(false);
  });

  it("lists consecutive dates or workdays, bounded", () => {
    expect(localDates("2026-01-01", 3)).toEqual(["2026-01-01", "2026-01-02", "2026-01-03"]);
    expect(localDates("2026-01-01", 3, true)).toEqual(["2026-01-01", "2026-01-02", "2026-01-05"]);
    expect(localDates("2026-01-01", -1)).toEqual([]);
    expect(localDates("2026-01-01", Number.MAX_SAFE_INTEGER)).toHaveLength(MAX_SAMPLE_DAYS);
  });
});

describe("values", () => {
  it("uses en-MY and MYR (answer 27)", () => {
    expect(SAMPLE_LOCALE).toBe("en-MY");
    expect(SAMPLE_CURRENCY).toBe("MYR");
  });

  it("writes money as whole sen", () => {
    expect(ringgit(12.5)).toBe(1250);
    expect(ringgit(0.1 + 0.2)).toBe(30);
    fc.assert(
      fc.property(
        fc.integer(),
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (seed, low, span) => {
          const random = createSampleRandom(seed);
          const amount = moneyBetween(random, low, low + span);
          expect(Number.isSafeInteger(amount) && amount >= low * 100 && amount <= (low + span) * 100).toBe(true);
          const round = roundMoneyBetween(random, low, low + span);
          expect(round % 100).toBe(0);
        },
      ),
    );
  });

  it("sums minor units exactly, and refuses a total too large to hold", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -1_000_000_000, max: 1_000_000_000 }), { maxLength: 200 }), (amounts) => {
        const expected = amounts.reduce((sum, amount): bigint => sum + BigInt(amount), 0n);
        expect(BigInt(sumMinorUnits(amounts))).toBe(expected);
      }),
    );
    expect(() => sumMinorUnits([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError);
  });

  it("works out percentages, and 0 % of nothing", () => {
    expect(percentOf(1, 8)).toBe(12.5);
    expect(percentOf(1, 3, 2)).toBe(33.33);
    expect(percentOf(5, 0)).toBe(0);
    const value = percentBetween(createSampleRandom(1), 10, 20);
    expect(value >= 10 && value <= 20).toBe(true);
  });

  it("makes bounded, rounded series of the asked length", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: -5, max: 60 }), (seed, length) => {
        const points = sampleSeries(createSampleRandom(seed), { length, start: 50, drift: 1, volatility: 30, min: 0, max: 100 });
        expect(points).toHaveLength(Math.max(0, length));
        for (const point of points) {
          expect(point >= 0 && point <= 100).toBe(true);
          expect(Math.round(point * 10)).toBeCloseTo(point * 10, 9);
        }
      }),
    );
    expect(sampleSeries(createSampleRandom(1), { length: 3, start: 1, volatility: 0, decimals: 0 })).toEqual([1, 1, 1]);
    expect(sampleSeries(createSampleRandom(1), { length: 10_000, start: 0, volatility: 1 })).toHaveLength(MAX_SERIES_LENGTH);
  });

  it("writes record ids and SKUs", () => {
    expect(recordId("INV", 42)).toBe("INV-00042");
    expect(recordId("SO", 7, 3)).toBe("SO-007");
    expect(sampleSku(createSampleRandom(1), "HW")).toMatch(/^HW-\d{4}-[A-Z]$/u);
  });
});
