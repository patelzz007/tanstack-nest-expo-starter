/**
 * Integer minor units written as an exact decimal string (`123450` at exponent 2 is `"1234.50"`). The division is done
 * on digits, never in floating point, so `Intl.NumberFormat` receives the exact amount and a bigint total past
 * `Number.MAX_SAFE_INTEGER` stays exact.
 */
import { z } from "zod";

/** A count of minor units: a safe integer, or a bigint for totals past `Number.MAX_SAFE_INTEGER`. */
export const MinorUnitsSchema = z.union([z.int(), z.bigint()]);

/** A count of minor units (`z.int()` admits safe integers only). */
export type MinorUnits = z.output<typeof MinorUnitsSchema>;

/** A plain decimal numeral (`"-1234.50"`), typed as the exact-decimal input `Intl.NumberFormat` accepts. */
export const DecimalStringSchema = z.templateLiteral([z.number()]);

/** A plain decimal numeral. */
export type DecimalString = z.output<typeof DecimalStringSchema>;

/** The digit that pads a short amount on the left (`5` sen is `"0.05"`). */
const PAD_DIGIT = "0";

/**
 * `minor` at `exponent` as a plain decimal string: `123450, 2` → `"1234.50"`, `-5, 2` → `"-0.05"`, `7, 0` → `"7"`.
 * `minor` must be an integer (parse it with {@link MinorUnitsSchema}) and `exponent` a whole number of digits.
 */
export function minorUnitsToDecimalString(minor: MinorUnits, exponent: number): DecimalString {
  const amount = BigInt(minor);
  const negative = amount < 0n;
  const digits = (negative ? -amount : amount).toString();
  if (exponent === 0) {
    return DecimalStringSchema.parse(`${negative ? "-" : ""}${digits}`);
  }
  const padded = digits.padStart(exponent + 1, PAD_DIGIT);
  const whole = padded.slice(0, padded.length - exponent);
  const fraction = padded.slice(padded.length - exponent);
  return DecimalStringSchema.parse(`${negative ? "-" : ""}${whole}.${fraction}`);
}
