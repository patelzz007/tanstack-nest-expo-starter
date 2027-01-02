// The number model's decimal arithmetic, over the grid's one exact decimal type, `GridDecimal` (data-grid/decimal/),
// so the formula engine never sees big.js and the package keeps a single big.js wrapper.
//
// Values are IEEE doubles, as in every spreadsheet. Each arithmetic step reads its operands through their shortest
// round-trip decimal text (0.1 is "0.1", not 0.1000000000000000055…), works in exact decimal, and converts the result
// back. So 0.1 + 0.2 is 0.3, SUM(0.1, 0.2) = 0.3 is TRUE, and ROUND(1.005, 2) is 1.01. A result that does not fit a
// double (an overflow) is `null`, which the caller turns into `#NUM!`.

import { GridDecimal } from "../decimal/decimal";

/** Significant digits a quotient keeps: more than a double holds, so the final conversion rounds once. */
const QUOTIENT_SIGNIFICANT_DIGITS = 19;
/** A double has no digits past about 330 places either way, so ROUND clamps its places to this. */
const MAX_ROUND_PLACES = 330;

/** A finite double as an exact decimal. */
function exact(number: number): GridDecimal {
  return GridDecimal.fromFiniteNumber(number);
}

/** A decimal as a finite double, or `null` when it does not fit one. */
function toFiniteNumber(value: GridDecimal): number | null {
  const number = value.toApproximateNumber();
  return Number.isFinite(number) ? number : null;
}

/** `left + right`, exact in decimal. Both operands are finite. */
export function decimalAdd(left: number, right: number): number | null {
  return toFiniteNumber(exact(left).plus(exact(right)));
}

/** `left - right`, exact in decimal. Both operands are finite. */
export function decimalSubtract(left: number, right: number): number | null {
  return toFiniteNumber(exact(left).minus(exact(right)));
}

/** `left * right`, exact in decimal. Both operands are finite. */
export function decimalMultiply(left: number, right: number): number | null {
  return toFiniteNumber(exact(left).times(exact(right)));
}

/**
 * `left / right` to a double's precision, whatever the quotient's magnitude, so a tiny quotient does not round to 0.
 * The divisor is not zero: the caller gives `#DIV/0!` first, and a zero divisor here gives `null`.
 */
export function decimalDivide(left: number, right: number): number | null {
  const quotient = exact(left).dividedToSignificantDigits(exact(right), QUOTIENT_SIGNIFICANT_DIGITS, "half-up");
  return quotient === null ? null : toFiniteNumber(quotient);
}

/** The exact decimal sum of finite numbers; `null` when it does not fit a double. */
export function decimalSum(numbers: readonly number[]): number | null {
  return toFiniteNumber(
    numbers.reduce((total: GridDecimal, number: number): GridDecimal => total.plus(exact(number)), GridDecimal.zero()),
  );
}

/** The exact decimal mean of at least one finite number; `null` when it does not fit a double. */
export function decimalAverage(numbers: readonly number[]): number | null {
  const sum = decimalSum(numbers);
  return sum === null ? null : decimalDivide(sum, numbers.length);
}

/**
 * `number` rounded to `places` decimal places, half away from zero (as ROUND does); negative places round to tens,
 * hundreds and so on. `places` is a whole number. Places beyond about 330 either way are clamped: the result is then
 * the number itself (more places) or 0 (fewer).
 */
export function decimalRound(number: number, places: number): number {
  const clamped = Math.min(MAX_ROUND_PLACES, Math.max(-MAX_ROUND_PLACES, places));
  return exact(number).roundToPlaces(clamped, "half-up").toApproximateNumber();
}
