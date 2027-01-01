import { MALAYSIAN_STATE_NAMES } from "./sample-places.js";
import { createSampleRandom } from "./sample-random.js";
import { instantBetween, MINUTE_MS, SAMPLE_AS_OF_MS, SAMPLE_WINDOW_END_MS, SAMPLE_WINDOW_START_MS } from "./sample-time.js";
import {
  MAX_SERIES_LENGTH,
  moneyBetween,
  recordId,
  ringgit,
  roundMoneyBetween,
  sampleSeries,
  sampleSku,
  SEN_PER_RINGGIT,
} from "./sample-values.js";

describe("places", () => {
  it("lists Malaysia's 16 states and territories, each once", () => {
    expect(MALAYSIAN_STATE_NAMES).toHaveLength(16);
    expect(new Set(MALAYSIAN_STATE_NAMES).size).toBe(16);
    expect(MALAYSIAN_STATE_NAMES.at(0)).toBe("Kuala Lumpur");
    expect(MALAYSIAN_STATE_NAMES.at(-1)).toBe("Labuan");
  });
});

describe("time", () => {
  it("fixes the window to 2026 in Kuala Lumpur, so screenshots are stable", () => {
    expect(new Date(SAMPLE_WINDOW_START_MS).toISOString()).toBe("2025-12-31T16:00:00.000Z");
    expect(new Date(SAMPLE_WINDOW_END_MS).toISOString()).toBe("2026-12-31T16:00:00.000Z");
    expect(SAMPLE_AS_OF_MS).toBe(SAMPLE_WINDOW_END_MS);
  });

  it("draws instants on whole minutes inside the window, and the start of a window too narrow for a minute", () => {
    const random = createSampleRandom(8);
    for (let draw = 0; draw < 500; draw += 1) {
      const instant = instantBetween(random, SAMPLE_WINDOW_START_MS, SAMPLE_WINDOW_END_MS);
      expect(instant >= SAMPLE_WINDOW_START_MS && instant < SAMPLE_WINDOW_END_MS).toBe(true);
      expect(instant % MINUTE_MS).toBe(0);
    }
    expect(instantBetween(createSampleRandom(1), 1000, 1000)).toBe(1000);
  });
});

describe("values", () => {
  it("writes money as whole sen", () => {
    expect(SEN_PER_RINGGIT).toBe(100);
    expect(ringgit(12.5)).toBe(1250);
    expect(ringgit(0.1 + 0.2)).toBe(30);
    const random = createSampleRandom(6);
    for (let draw = 0; draw < 500; draw += 1) {
      const amount = moneyBetween(random, 2, 180);
      expect(Number.isSafeInteger(amount) && amount >= 200 && amount <= 18_000).toBe(true);
      const round = roundMoneyBetween(random, 2000.5, 250_000);
      expect(round % 100).toBe(0);
      expect(round >= 200_100 && round <= 25_000_000).toBe(true);
    }
  });

  it("makes series of the asked length, floored, rounded and bounded in length", () => {
    const random = createSampleRandom(4);
    for (const length of [-5, 0, 1, 12, 60]) {
      const points = sampleSeries(random, { length, start: 50, volatility: 30, min: 0, decimals: 1 });
      expect(points).toHaveLength(Math.max(0, length));
      for (const point of points) {
        expect(point >= 0).toBe(true);
        expect(Math.round(point * 10)).toBeCloseTo(point * 10, 9);
      }
    }
    expect(sampleSeries(random, { length: 3, start: 1, volatility: 0, min: 0, decimals: 0 })).toEqual([1, 1, 1]);
    expect(sampleSeries(random, { length: 2, start: -4, volatility: 0, min: 0, decimals: 0 })).toEqual([0, 0]);
    expect(sampleSeries(random, { length: 10_000, start: 0, volatility: 1, min: 0, decimals: 0 })).toHaveLength(
      MAX_SERIES_LENGTH,
    );
  });

  it("writes record ids and SKUs", () => {
    expect(recordId("INV", 42, 5)).toBe("INV-00042");
    expect(recordId("SO", 7, 3)).toBe("SO-007");
    expect(recordId("EVT", 100_000, 7)).toBe("EVT-0100000");
    const random = createSampleRandom(1);
    for (let draw = 0; draw < 200; draw += 1) {
      expect(sampleSku(random, "HW")).toMatch(/^HW-\d{4}-[A-HJ-NP-Z]$/u);
    }
  });
});
