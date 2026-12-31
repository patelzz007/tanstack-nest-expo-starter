// Rounding modes of the grid's exact arithmetic. Every operation that can lose digits (a division, a fixed number of
// places, a money amount in minor units) names its mode, so no result is rounded by an unstated default. Half-even
// ("banker's rounding") is the grid's default for money and aggregates: over many values it does not drift upwards.

import { z } from "zod";

/**
 * The rounding modes, by what they do to a value that lies between two results:
 * - `half-even`: to the nearer; a tie goes to the even neighbour (2.5 → 2, 3.5 → 4, -2.5 → -2).
 * - `half-up`: to the nearer; a tie goes away from zero (2.5 → 3, -2.5 → -3).
 * - `toward-zero`: always towards zero, truncating (2.9 → 2, -2.9 → -2).
 * - `away-from-zero`: always away from zero (2.1 → 3, -2.1 → -3).
 */
export const GRID_ROUNDING_MODES: readonly ["half-even", "half-up", "toward-zero", "away-from-zero"] = [
  "half-even",
  "half-up",
  "toward-zero",
  "away-from-zero",
];

export const GridRoundingModeSchema = z.enum(GRID_ROUNDING_MODES);

/** One rounding mode. */
export type GridRoundingMode = z.infer<typeof GridRoundingModeSchema>;

/** The mode the grid uses when a caller states none: half-even. */
export const DEFAULT_GRID_ROUNDING_MODE: GridRoundingMode = "half-even";

/** The absolute value of a bigint. */
function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/**
 * Divides two bigints and rounds the quotient to an integer with `mode`, exactly. Throws a `RangeError` for a zero
 * divisor, as bigint division does: a caller that can meet one checks first and reports it as a value.
 */
export function divideBigIntRounded(numerator: bigint, denominator: bigint, mode: GridRoundingMode): bigint {
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  if (remainder === 0n) {
    return quotient;
  }
  const step = numerator < 0n === denominator < 0n ? 1n : -1n;
  const twiceRemainder = absolute(remainder) * 2n;
  const divisor = absolute(denominator);
  switch (mode) {
    case "toward-zero":
      return quotient;
    case "away-from-zero":
      return quotient + step;
    case "half-up":
      return twiceRemainder >= divisor ? quotient + step : quotient;
    case "half-even":
      if (twiceRemainder > divisor) {
        return quotient + step;
      }
      return twiceRemainder === divisor && quotient % 2n !== 0n ? quotient + step : quotient;
  }
}
