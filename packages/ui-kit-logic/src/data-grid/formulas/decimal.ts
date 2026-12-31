// The number model's decimal arithmetic, behind one small anti-corruption layer so nothing else sees big.js.
//
// Values are IEEE doubles, as in every spreadsheet. Each arithmetic step converts its operands to big.js through
// their shortest round-trip decimal text (0.1 is "0.1", not 0.1000000000000000055…), works in exact decimal, and
// converts the result back. So 0.1 + 0.2 is 0.3, SUM(0.1, 0.2) = 0.3 is TRUE, and ROUND(1.005, 2) is 1.01. A result
// that does not fit a double (an overflow) is `null`, which the caller turns into `#NUM!`.

import { Big } from "big.js";

/** A constructor of our own, so changing its precision never touches another module's big.js settings. */
const Decimal = Big();

/** Significant digits a quotient keeps: two more than a double holds, so the final conversion rounds once. */
const QUOTIENT_SIGNIFICANT_DIGITS = 19;
/** A double's smallest magnitude is about 5e-324, so a quotient never needs more decimal places than this. */
const MAX_QUOTIENT_PLACES = 400;
const MAX_ROUND_PLACES = 330;

/** A decimal as a finite double, or `null` when it does not fit one. */
function toFiniteNumber(value: Big): number | null {
  const number = value.toNumber();
  return Number.isFinite(number) ? number : null;
}

/** `left + right`, exact in decimal. Both operands are finite. */
export function decimalAdd(left: number, right: number): number | null {
  return toFiniteNumber(new Decimal(left).plus(right));
}

/** `left - right`, exact in decimal. Both operands are finite. */
export function decimalSubtract(left: number, right: number): number | null {
  return toFiniteNumber(new Decimal(left).minus(right));
}

/** `left * right`, exact in decimal. Both operands are finite. */
export function decimalMultiply(left: number, right: number): number | null {
  return toFiniteNumber(new Decimal(left).times(right));
}

/**
 * `left / right` to a double's precision, whatever the quotient's magnitude. The divisor is not zero (the caller
 * gives `#DIV/0!` first). The places big.js keeps follow the quotient's size, so a tiny quotient does not round to 0.
 */
export function decimalDivide(left: number, right: number): number | null {
  const estimate = Math.abs(left / right);
  const magnitude = estimate === 0 || !Number.isFinite(estimate) ? 0 : Math.floor(Math.log10(estimate));
  Decimal.DP = Math.min(MAX_QUOTIENT_PLACES, Math.max(0, QUOTIENT_SIGNIFICANT_DIGITS - magnitude));
  return toFiniteNumber(new Decimal(left).div(right));
}

/** The exact decimal sum of finite numbers; `null` when it does not fit a double. */
export function decimalSum(numbers: readonly number[]): number | null {
  let total = new Decimal(0);
  for (const number of numbers) {
    total = total.plus(number);
  }
  return toFiniteNumber(total);
}

/** The exact decimal mean of at least one finite number; `null` when it does not fit a double. */
export function decimalAverage(numbers: readonly number[]): number | null {
  const sum = decimalSum(numbers);
  return sum === null ? null : decimalDivide(sum, numbers.length);
}

/**
 * `number` rounded to `places` decimal places, half away from zero (as ROUND does); negative places round to tens,
 * hundreds and so on. `places` is a whole number. A double has no digits past about 330 places either way, so places
 * beyond that are clamped: the result is then the number itself (more places) or 0 (fewer).
 */
export function decimalRound(number: number, places: number): number {
  const clamped = Math.min(MAX_ROUND_PLACES, Math.max(-MAX_ROUND_PLACES, places));
  return new Decimal(number).round(clamped, Big.roundHalfUp).toNumber();
}
