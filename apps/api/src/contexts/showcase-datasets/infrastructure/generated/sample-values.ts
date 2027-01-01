// The values the generated datasets are made of: money as whole minor units (sen for MYR), time series for
// sparklines, record ids and SKUs.

import type { SampleRandom } from "./sample-random.js";

/** Sen in a ringgit: MYR's ISO 4217 exponent is 2. */
export const SEN_PER_RINGGIT = 100;
/** The most points a generated series may hold, so a bad length cannot run long. */
export const MAX_SERIES_LENGTH = 1000;
/** The letters a SKU's variant is written with (no I or O, which read as digits). */
const SKU_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

/** Whole ringgit (or a ringgit amount with sen) as sen: `ringgit(12.5)` is 1250. */
export function ringgit(amount: number): number {
  return Math.round(amount * SEN_PER_RINGGIT);
}

/** An amount between two ringgit bounds, in whole sen. */
export function moneyBetween(random: SampleRandom, minRinggit: number, maxRinggit: number): number {
  return random.integer(ringgit(minRinggit), ringgit(maxRinggit));
}

/** An amount between two ringgit bounds, rounded to whole ringgit (a budget line, a deal's value), in sen. */
export function roundMoneyBetween(random: SampleRandom, minRinggit: number, maxRinggit: number): number {
  return random.integer(Math.ceil(minRinggit), Math.floor(maxRinggit)) * SEN_PER_RINGGIT;
}

/** How a generated series moves: where it starts, its noise per step, its floor and its precision. */
export interface SampleSeriesOptions {
  readonly length: number;
  readonly start: number;
  /** The largest random move at a step, either way. */
  readonly volatility: number;
  readonly min: number;
  readonly decimals: number;
}

/** A random walk for a sparkline: bounded below, rounded, at most {@link MAX_SERIES_LENGTH} points. */
export function sampleSeries(random: SampleRandom, options: SampleSeriesOptions): number[] {
  const length = Math.min(Math.max(0, Math.floor(options.length)), MAX_SERIES_LENGTH);
  const factor = 10 ** options.decimals;
  const points: number[] = [];
  let value = options.start;
  while (points.length < length) {
    const bounded = Math.max(options.min, value);
    points.push(Math.round(bounded * factor) / factor);
    value = bounded + (random.next() * 2 - 1) * options.volatility;
  }
  return points;
}

/** A record id: a prefix and a zero-padded serial, `INV-00042`. */
export function recordId(prefix: string, serial: number, width: number): string {
  return `${prefix}-${String(serial).padStart(width, "0")}`;
}

/** A SKU: a department code, four digits and a variant letter, `HW-4821-B`. */
export function sampleSku(random: SampleRandom, department: string): string {
  return `${department}-${String(random.integer(1000, 9999))}-${SKU_LETTERS.charAt(random.integer(0, SKU_LETTERS.length - 1))}`;
}
