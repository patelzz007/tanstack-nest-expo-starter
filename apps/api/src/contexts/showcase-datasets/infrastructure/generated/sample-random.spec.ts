import { createSampleRandom, mixSeed, rowStream, SampleListHoleError, SampleRandom, seedOf } from "./sample-random.js";

/** The first `count` numbers of a stream seeded by `seed`. */
function firstNumbers(seed: number, count: number): number[] {
  const random = createSampleRandom(seed);
  return Array.from({ length: count }, (): number => random.next());
}

/** Some seeds to draw from: small, large, negative and past 32 bits. */
const SEEDS: readonly number[] = [0, 1, 7, 42, 51_011, 2 ** 31, 2 ** 32 - 1, -1, -123_456, 2 ** 40 + 3];

describe("seedOf", () => {
  it("gives the same 32-bit seed for the same text, and different seeds for different texts", () => {
    expect(seedOf("audit-log")).toBe(seedOf("audit-log"));
    expect(seedOf("")).toBe(0x81_1c_9d_c5);
    expect(seedOf("a")).not.toBe(seedOf("b"));
    for (const text of ["", "a", "inventory-manager", "prospect-database", "ünïcødé ✓", "x".repeat(500)]) {
      const seed = seedOf(text);
      expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32).toBe(true);
    }
  });
});

describe("mixSeed", () => {
  it("is a pure 32-bit function of the seed and the index", () => {
    for (const seed of SEEDS) {
      for (const index of [0, 1, 99_999, 1_000_000]) {
        const mixed = mixSeed(seed, index);
        expect(mixed).toBe(mixSeed(seed, index));
        expect(mixed >= 0 && mixed < 2 ** 32).toBe(true);
      }
    }
  });

  it("keeps neighbouring indexes apart", () => {
    const seeds = new Set(Array.from({ length: 10_000 }, (_, index): number => mixSeed(7, index)));
    expect(seeds.size).toBe(10_000);
  });
});

describe("rowStream", () => {
  it("seeds a row's stream from the dataset's id and the row's index, as the admin showcase did", () => {
    const stream = rowStream("audit-log", 41);
    const expected = createSampleRandom(mixSeed(seedOf("audit-log"), 41));
    expect(Array.from({ length: 5 }, (): number => stream.next())).toEqual(
      Array.from({ length: 5 }, (): number => expected.next()),
    );
  });
});

describe("SampleRandom", () => {
  it("draws the same numbers for the same seed", () => {
    for (const seed of SEEDS) {
      expect(firstNumbers(seed, 30)).toEqual(firstNumbers(seed, 30));
    }
    expect(firstNumbers(1, 10)).not.toEqual(firstNumbers(2, 10));
  });

  it("pins the first numbers of seed 1, so a change to the generator cannot pass unnoticed", () => {
    expect(firstNumbers(1, 3).map((value): string => value.toFixed(10))).toEqual([
      "0.6270739406",
      "0.0027357212",
      "0.5274470400",
    ]);
  });

  it("draws numbers in [0, 1)", () => {
    for (const seed of SEEDS) {
      for (const value of firstNumbers(seed, 200)) {
        expect(value >= 0 && value < 1).toBe(true);
      }
    }
  });

  it("draws integers between the bounds, both included, and refuses bounds out of order", () => {
    const random = new SampleRandom(3);
    for (let draw = 0; draw < 500; draw += 1) {
      const value = random.integer(-5, 5);
      expect(Number.isInteger(value) && value >= -5 && value <= 5).toBe(true);
    }
    expect(random.integer(4, 4)).toBe(4);
    expect(() => random.integer(5, 4)).toThrow(RangeError);
    expect(() => random.integer(0.5, 4)).toThrow(RangeError);
    expect(() => random.integer(0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("happens by chance about as often as asked", () => {
    const random = createSampleRandom(11);
    const hits = Array.from({ length: 2000 }, (): boolean => random.chance(0.25)).filter(Boolean).length;
    expect(hits).toBeGreaterThan(400);
    expect(hits).toBeLessThan(600);
    expect(random.chance(0)).toBe(false);
    expect(random.chance(1)).toBe(true);
  });

  it("picks every item of a list in time, and refuses an empty list or a list with holes", () => {
    const random = createSampleRandom(13);
    const picked = new Set(Array.from({ length: 200 }, (): string => random.pick(["a", "b", "c"])));
    expect([...picked].toSorted()).toEqual(["a", "b", "c"]);
    expect(() => random.pick([])).toThrow(RangeError);
    expect(() => random.pick(Array.from<string>({ length: 3 }))).toThrow(SampleListHoleError);
    expect(() => random.pick(Array.from<string>({ length: 3 }))).toThrow(/has no item at \d/u);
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
    const items = ["a", "b", "c", "d", "e"];
    for (const seed of SEEDS) {
      for (const count of [-3, 0, 0.5, 1, 2, 3.7, 5, 40]) {
        const taken = createSampleRandom(seed).sample(items, count);
        expect(taken).toHaveLength(Math.min(Math.max(0, Math.floor(count)), items.length));
        expect(new Set(taken).size).toBe(taken.length);
        for (const item of taken) {
          expect(items).toContain(item);
        }
      }
    }
    expect(() => createSampleRandom(1).sample(Array.from<string>({ length: 2 }), 1)).toThrow(SampleListHoleError);
  });

  it("leaves the list it samples from as it was", () => {
    const items = ["a", "b", "c"];
    createSampleRandom(5).sample(items, 3);
    expect(items).toEqual(["a", "b", "c"]);
  });
});
