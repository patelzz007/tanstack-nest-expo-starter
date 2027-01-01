// The seeded random numbers the generated showcase datasets are drawn from. Same seed, same numbers, on every machine
// and every run: mulberry32 uses only 32-bit integer arithmetic (`Math.imul`, shifts), so no platform's floating point
// can make two runs disagree, and the showcase's screenshots stay stable. It is not for anything secret. This is the
// admin showcase's generator, moved here whole: a change to any draw changes every row the admin pinned.

/** 2^32, to turn a 32-bit integer into a fraction in [0, 1). */
const UINT32_RANGE = 4_294_967_296;
/** FNV-1a's offset basis and prime (32-bit). */
const FNV_OFFSET = 0x81_1c_9d_c5;
const FNV_PRIME = 0x01_00_01_93;
/** mulberry32's increment. */
const MULBERRY_INCREMENT = 0x6d_2b_79_f5;
/** The golden-ratio constant, which keeps neighbouring indexes apart when a seed is mixed with one. */
const GOLDEN_GAMMA = 0x9e_37_79_b9;
/** Murmur3's finaliser constants. */
const MURMUR_C1 = 0x85_eb_ca_6b;
const MURMUR_C2 = 0xc2_b2_ae_35;

/** A list with at least one item, so a draw from it always has something to return. */
export type NonEmptyList<TItem> = readonly [TItem, ...TItem[]];

/** A 32-bit seed from text, with FNV-1a over its UTF-16 units: `seedOf("audit-log")` is the same everywhere. */
export function seedOf(text: string): number {
  let hash = FNV_OFFSET;
  for (let position = 0; position < text.length; position += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(position), FNV_PRIME) >>> 0;
  }
  return hash;
}

/**
 * A seed for the `index`th item of a stream seeded by `seed`, so a row can be made on its own (random access) and a
 * dataset of 100,000 rows never has to make the rows before it. Murmur3's finaliser spreads the bits.
 */
export function mixSeed(seed: number, index: number): number {
  let hash = (seed ^ Math.imul(index + 1, GOLDEN_GAMMA)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), MURMUR_C1) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), MURMUR_C2) >>> 0;
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** One weighted choice: the value and how often it comes up relative to the others (a whole number, at least 0). */
export interface SampleWeight<TValue> {
  readonly value: TValue;
  readonly weight: number;
}

/** A list with a hole where a draw landed: a list the caller built with gaps, which no dataset here has. */
export class SampleListHoleError extends Error {
  /** The error for the hole at `position`. */
  public constructor(position: number) {
    super(`The list has no item at ${String(position)}.`);
    this.name = "SampleListHoleError";
  }
}

/** The item at `position`, which a draw has already kept inside the list. */
function itemAt<TItem>(items: readonly (TItem | undefined)[], position: number): TItem {
  const item = items.at(position);
  if (item === undefined) {
    throw new SampleListHoleError(position);
  }
  return item;
}

/** A weight, refused when it is negative or not a whole number. */
function checkedWeight(weight: number): number {
  if (!Number.isSafeInteger(weight) || weight < 0) {
    throw new RangeError(`A weight must be a whole number of at least 0, not ${String(weight)}.`);
  }
  return weight;
}

/** A stream of seeded random numbers, and the draws built on it. */
export class SampleRandom {
  private state: number;

  /** A stream that starts from `seed` (any number; only its low 32 bits count). */
  public constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** The next number in [0, 1), from mulberry32. */
  public next(): number {
    this.state = (this.state + MULBERRY_INCREMENT) >>> 0;
    let mixed = this.state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
  }

  /** An integer from `min` to `max`, both included. Throws for bounds that are not safe integers in order. */
  public integer(min: number, max: number): number {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min) {
      throw new RangeError(`No integer lies between ${String(min)} and ${String(max)}.`);
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** Whether an event of probability `probability` happens. */
  public chance(probability: number): boolean {
    return this.next() < probability;
  }

  /** One item of `items`, each as likely as the others. Throws for an empty list. */
  public pick<TItem>(items: readonly TItem[]): TItem {
    return itemAt(items, this.integer(0, items.length - 1));
  }

  /**
   * One value, chosen in proportion to its weight. The weights are whole numbers, so the draw is exact integer
   * arithmetic. Throws for a weight that is negative or not whole, or for no positive weight.
   */
  public weighted<TValue>(choices: NonEmptyList<SampleWeight<TValue>>): TValue {
    const total = choices.reduce((sum, choice): number => sum + checkedWeight(choice.weight), 0);
    if (total === 0) {
      throw new RangeError("A weighted draw needs at least one positive weight.");
    }
    const target = this.integer(0, total - 1);
    // The chosen value is the last positive one whose span starts at or before the target.
    const [first] = choices;
    let start = 0;
    let chosen = first.value;
    for (const choice of choices) {
      if (choice.weight > 0 && start <= target) {
        chosen = choice.value;
      }
      start += choice.weight;
    }
    return chosen;
  }

  /** `count` different items of `items` (all of them when `count` is larger), in a random order. */
  public sample<TItem>(items: readonly TItem[], count: number): TItem[] {
    const pool = [...items];
    const wanted = Math.min(Math.max(0, Math.floor(count)), pool.length);
    // A partial Fisher–Yates shuffle: the first `wanted` places end up holding the sample.
    for (let place = 0; place < wanted; place += 1) {
      const other = this.integer(place, pool.length - 1);
      const held = itemAt(pool, place);
      pool.splice(place, 1, itemAt(pool, other));
      pool.splice(other, 1, held);
    }
    return pool.slice(0, wanted);
  }
}

/** A stream seeded by `seed`. */
export function createSampleRandom(seed: number): SampleRandom {
  return new SampleRandom(seed);
}

/** The stream of the `index`th row of the dataset whose id is `datasetId`: the admin's per-row seeding, exactly. */
export function rowStream(datasetId: string, index: number): SampleRandom {
  return createSampleRandom(mixSeed(seedOf(datasetId), index));
}
