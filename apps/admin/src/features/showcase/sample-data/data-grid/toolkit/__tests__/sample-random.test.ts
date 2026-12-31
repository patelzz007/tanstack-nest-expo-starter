import * as fc from "fast-check";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { createSampleRandom, mixSeed, SampleRandom, seedOf } from "../sample-random";

// A fixed seed, so a failing property can be run again exactly (ADR-0044).
beforeAll(() => {
  fc.configureGlobal({ seed: 51_011, numRuns: 100 });
});

/** The first `count` numbers of a stream seeded by `seed`. */
function firstNumbers(seed: number, count: number): number[] {
  const random = createSampleRandom(seed);
  return Array.from({ length: count }, (): number => random.next());
}

describe("seedOf", () => {
  it("gives the same 32-bit seed for the same text, and different seeds for different texts", () => {
    expect(seedOf("ad-campaign-performance")).toBe(seedOf("ad-campaign-performance"));
    expect(seedOf("")).toBe(0x81_1c_9d_c5);
    expect(seedOf("a")).not.toBe(seedOf("b"));
    fc.assert(
      fc.property(fc.string(), (text) => {
        const seed = seedOf(text);
        expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32).toBe(true);
      }),
    );
  });
});

describe("mixSeed", () => {
  it("is a pure 32-bit function of the seed and the index", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.nat(1_000_000), (seed, index) => {
        const mixed = mixSeed(seed, index);
        expect(mixed).toBe(mixSeed(seed, index));
        expect(mixed >= 0 && mixed < 2 ** 32).toBe(true);
      }),
    );
  });

  it("keeps neighbouring indexes apart", () => {
    const seeds = new Set(Array.from({ length: 10_000 }, (_, index): number => mixSeed(7, index)));
    expect(seeds.size).toBe(10_000);
  });
});

describe("SampleRandom", () => {
  it("draws the same numbers for the same seed (determinism, property)", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: 1, max: 50 }), (seed, count) => {
        expect(firstNumbers(seed, count)).toEqual(firstNumbers(seed, count));
      }),
    );
  });

  it("pins the first numbers of seed 1, so a change to the generator cannot pass unnoticed", () => {
    expect(firstNumbers(1, 3).map((value): string => value.toFixed(10))).toMatchInlineSnapshot(`
      [
        "0.6270739406",
        "0.0027357212",
        "0.5274470400",
      ]
    `);
  });

  it("draws numbers in [0, 1)", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        for (const value of firstNumbers(seed, 20)) {
          expect(value >= 0 && value < 1).toBe(true);
        }
      }),
    );
  });

  it("draws integers between the bounds, both included, and refuses bounds out of order", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: -1000, max: 1000 }), fc.nat(1000), (seed, min, span) => {
        const value = createSampleRandom(seed).integer(min, min + span);
        expect(Number.isInteger(value) && value >= min && value <= min + span).toBe(true);
      }),
    );
    const random = new SampleRandom(3);
    expect(random.integer(4, 4)).toBe(4);
    expect(() => random.integer(5, 4)).toThrow(RangeError);
    expect(() => random.integer(0.5, 4)).toThrow(RangeError);
    expect(() => random.integer(0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("draws decimals rounded to the places asked for", () => {
    const random = createSampleRandom(9);
    for (let draw = 0; draw < 100; draw += 1) {
      const value = random.decimal(10, 20, 1);
      expect(value >= 10 && value <= 20).toBe(true);
      expect(Math.round(value * 10)).toBeCloseTo(value * 10, 9);
    }
  });

  it("happens by chance about as often as asked", () => {
    const random = createSampleRandom(11);
    const hits = Array.from({ length: 2000 }, (): boolean => random.chance(0.25)).filter(Boolean).length;
    expect(hits).toBeGreaterThan(400);
    expect(hits).toBeLessThan(600);
    expect(random.chance(0)).toBe(false);
    expect(random.chance(1)).toBe(true);
  });

  it("picks every item of a list in time", () => {
    const random = createSampleRandom(13);
    const picked = new Set(Array.from({ length: 200 }, (): string => random.pick(["a", "b", "c"])));
    expect([...picked].toSorted()).toEqual(["a", "b", "c"]);
    expect(() => random.pick([])).toThrow(RangeError);
  });

  it("draws by weight, never a zero weight, and refuses weights that are not whole and at least 0", () => {
    const random = createSampleRandom(17);
    const counts = new Map<string, number>();
    for (let draw = 0; draw < 3000; draw += 1) {
      const value = random.weighted([
        { value: "never-first", weight: 0 },
        { value: "rare", weight: 1 },
        { value: "never", weight: 0 },
        { value: "common", weight: 9 },
      ]);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    expect(counts.has("never")).toBe(false);
    expect(counts.has("never-first")).toBe(false);
    expect(counts.get("common") ?? 0).toBeGreaterThan((counts.get("rare") ?? 0) * 5);
    expect(() => random.weighted([{ value: "x", weight: 0 }])).toThrow(RangeError);
    expect(() => random.weighted([{ value: "x", weight: -1 }])).toThrow(RangeError);
    expect(() => random.weighted([{ value: "x", weight: 0.5 }])).toThrow(RangeError);
  });

  it("samples different items, at most all of them, and none for a count below one", () => {
    fc.assert(
      fc.property(
        fc.integer(),
        fc.uniqueArray(fc.integer(), { maxLength: 30 }),
        fc.integer({ min: -3, max: 40 }),
        (seed, items, count) => {
          const taken = createSampleRandom(seed).sample(items, count);
          expect(taken.length).toBe(Math.min(Math.max(0, count), items.length));
          expect(new Set(taken).size).toBe(taken.length);
          for (const item of taken) {
            expect(items).toContain(item);
          }
        },
      ),
    );
  });

  it("forks streams that are deterministic and independent of each other", () => {
    const left = createSampleRandom(21).fork("names");
    const right = createSampleRandom(21).fork("names");
    const other = createSampleRandom(21).fork("money");
    const lefts = Array.from({ length: 5 }, (): number => left.next());
    expect(lefts).toEqual(Array.from({ length: 5 }, (): number => right.next()));
    expect(lefts).not.toEqual(Array.from({ length: 5 }, (): number => other.next()));
  });
});
