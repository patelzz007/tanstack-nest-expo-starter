// The values the sample datasets are made of: money as whole minor units (answer 42; sen for MYR), percentages, time
// series for sparklines, record ids and SKUs. Every demo is in `en-MY` and MYR (answer 27).

import type { SampleRandom } from "./sample-random";

/** The demos' locale and currency (answer 27). */
export const SAMPLE_LOCALE = "en-MY";
export const SAMPLE_CURRENCY = "MYR";
/** Sen in a ringgit: MYR's ISO 4217 exponent is 2. */
export const SEN_PER_RINGGIT = 100;
/** The most points a generated series may hold, so a bad length cannot run long. */
export const MAX_SERIES_LENGTH = 1000;

/** Whole ringgit (or a ringgit amount with sen) as sen: `ringgit(12.5)` is 1250. */
export function ringgit(amount: number): number {
  return Math.round(amount * SEN_PER_RINGGIT);
}

/** An amount between two ringgit bounds, in whole sen. */
export function moneyBetween(random: SampleRandom, minRinggit: number, maxRinggit: number): number {
  return random.integer(ringgit(minRinggit), ringgit(maxRinggit));
}

/** An amount between two ringgit bounds, rounded to whole ringgit (a budget line, a credit limit), in sen. */
export function roundMoneyBetween(random: SampleRandom, minRinggit: number, maxRinggit: number): number {
  return random.integer(Math.ceil(minRinggit), Math.floor(maxRinggit)) * SEN_PER_RINGGIT;
}

/**
 * The exact sum of whole minor units. Adds as `bigint`, so no partial sum loses a unit, and throws if the total cannot
 * be held exactly as a number.
 */
export function sumMinorUnits(amounts: readonly number[]): number {
  const total = amounts.reduce((sum, amount): bigint => sum + BigInt(amount), 0n);
  const result = Number(total);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(`A total of ${total.toString()} minor units is too large to hold exactly.`);
  }
  return result;
}

/** `part` as a percentage of `whole` (12.5 for 12.5 %), rounded to `decimals` places; 0 when `whole` is 0. */
export function percentOf(part: number, whole: number, decimals = 1): number {
  if (whole === 0) {
    return 0;
  }
  const factor = 10 ** decimals;
  return Math.round((part / whole) * 100 * factor) / factor;
}

/** A percentage between two bounds, rounded to `decimals` places. */
export function percentBetween(random: SampleRandom, min: number, max: number, decimals = 1): number {
  return random.decimal(min, max, decimals);
}

/** How a generated series moves: where it starts, its drift and noise per step, its bounds and its precision. */
export interface SampleSeriesOptions {
  readonly length: number;
  readonly start: number;
  /** Added at every step. */
  readonly drift?: number;
  /** The largest random move at a step, either way. */
  readonly volatility: number;
  readonly min?: number;
  readonly max?: number;
  readonly decimals?: number;
}

/** A random walk for a sparkline or a trend: bounded, rounded, at most {@link MAX_SERIES_LENGTH} points. */
export function sampleSeries(random: SampleRandom, options: SampleSeriesOptions): number[] {
  const length = Math.min(Math.max(0, Math.floor(options.length)), MAX_SERIES_LENGTH);
  const min = options.min ?? Number.NEGATIVE_INFINITY;
  const max = options.max ?? Number.POSITIVE_INFINITY;
  const factor = 10 ** (options.decimals ?? 1);
  const points: number[] = [];
  let value = options.start;
  while (points.length < length) {
    const bounded = Math.min(max, Math.max(min, value));
    points.push(Math.round(bounded * factor) / factor);
    value = bounded + (options.drift ?? 0) + (random.next() * 2 - 1) * options.volatility;
  }
  return points;
}

/** A record id: a prefix and a zero-padded serial, `INV-00042`. */
export function recordId(prefix: string, serial: number, width = 5): string {
  return `${prefix}-${String(serial).padStart(width, "0")}`;
}

/** A SKU: a department code, four digits and a variant letter, `HW-4821-B`. */
export function sampleSku(random: SampleRandom, department: string): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  return `${department}-${String(random.integer(1000, 9999))}-${letters.charAt(random.integer(0, letters.length - 1))}`;
}
