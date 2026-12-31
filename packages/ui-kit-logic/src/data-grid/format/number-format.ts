/**
 * Numbers, money and percentages written for a cell, in the consumer's locale (answer 27). Each formatter takes its
 * options as a parsed value object and returns a {@link FormatResult}; none reads the runtime's default locale, so the
 * server and the browser write the same text.
 */
import { z } from "zod";

import { minorUnitExponentOf } from "./currency";
import { EMPTY_FORMAT_RESULT, formatted, invalid, type CellScalar, type FormatResult } from "./format-result";
import { cachedNumberFormat, normalizeIntlSpace } from "./intl-cache";
import { type DecimalString, DecimalStringSchema, MinorUnitsSchema, minorUnitsToDecimalString } from "./minor-units";

/** The most fraction digits `Intl` accepts. */
const MAX_FRACTION_DIGITS = 20;

/**
 * How a negative amount is written: `minus` "-1,234.50"; `parentheses` "(1,234.50)", the accounting style; `tone`
 * "-1,234.50" with the `danger` tone, so the colour is never the only sign that it is negative.
 */
export const NegativeStyleSchema = z.enum(["minus", "parentheses", "tone"]);

/** One negative style. */
export type NegativeStyle = z.output<typeof NegativeStyleSchema>;

/** `standard` "1,234,567"; `compact` "1.2M", for tight cells and chart labels. */
export const NumberNotationSchema = z.enum(["standard", "compact"]);

/** One notation. */
export type NumberNotation = z.output<typeof NumberNotationSchema>;

/** `auto` signs negatives only; `exceptZero` signs every non-zero value, for a change ("+12", "-3", "0"). */
export const SignDisplaySchema = z.enum(["auto", "exceptZero"]);

/** One sign display. */
export type SignDisplay = z.output<typeof SignDisplaySchema>;

const FractionDigitsSchema = z.int().min(0).max(MAX_FRACTION_DIGITS);

/** Precision, separators and the negative style of a plain number. A maximum below the minimum is raised to it. */
export const NumberFormatSpecSchema = z.object({
  minimumFractionDigits: FractionDigitsSchema.default(0),
  maximumFractionDigits: FractionDigitsSchema.default(2),
  useGrouping: z.boolean().default(true),
  negative: NegativeStyleSchema.default("minus"),
  notation: NumberNotationSchema.default("standard"),
  signDisplay: SignDisplaySchema.default("auto"),
});

/** A parsed number format. */
export type NumberFormatSpec = z.output<typeof NumberFormatSpecSchema>;

/** What a number format may be given: every field has a default. */
export type NumberFormatInput = z.input<typeof NumberFormatSpecSchema>;

/** How the currency is named: `symbol` "RM", `narrowSymbol` "$" for USD, `code` "MYR", `name` "Malaysian ringgits". */
export const CurrencyDisplaySchema = z.enum(["symbol", "narrowSymbol", "code", "name"]);

/** One currency display. */
export type CurrencyDisplay = z.output<typeof CurrencyDisplaySchema>;

/** The currency display and negative style of a money amount. Precision is the currency's ISO 4217 exponent. */
export const CurrencyFormatSpecSchema = z.object({
  display: CurrencyDisplaySchema.default("symbol"),
  negative: NegativeStyleSchema.default("minus"),
  notation: NumberNotationSchema.default("standard"),
  signDisplay: SignDisplaySchema.default("auto"),
});

/** A parsed currency format. */
export type CurrencyFormatSpec = z.output<typeof CurrencyFormatSpecSchema>;

/** What a currency format may be given. */
export type CurrencyFormatInput = z.input<typeof CurrencyFormatSpecSchema>;

/**
 * The unit a percentage arrives in: `ratio` (`0.125` is 12.5 %) or `percent` (`12.5` is 12.5 %, what the API sends).
 */
export const PercentInputSchema = z.enum(["ratio", "percent"]);

/** One percentage input unit. */
export type PercentInput = z.output<typeof PercentInputSchema>;

/** Precision, input unit, sign and negative style of a percentage. */
export const PercentageFormatSpecSchema = z.object({
  input: PercentInputSchema.default("percent"),
  minimumFractionDigits: FractionDigitsSchema.default(0),
  maximumFractionDigits: FractionDigitsSchema.default(1),
  negative: NegativeStyleSchema.default("minus"),
  signDisplay: SignDisplaySchema.default("auto"),
});

/** A parsed percentage format. */
export type PercentageFormatSpec = z.output<typeof PercentageFormatSpecSchema>;

/** What a percentage format may be given. */
export type PercentageFormatInput = z.input<typeof PercentageFormatSpecSchema>;

/** A number or bigint to format; anything else is reported as the wrong type. */
const NumericValueSchema = z.union([z.number(), z.bigint()]);

/** `Intl`'s sign option for a sign display: `negative` never writes "-0" for a value that rounds to zero. */
function intlSignDisplay(signDisplay: SignDisplay): "negative" | "exceptZero" {
  return signDisplay === "auto" ? "negative" : "exceptZero";
}

/** A value `Intl` reads the same on every engine: a number, or an exact decimal string (Hermes cannot take a bigint). */
type IntlNumeric = number | DecimalString;

/** Whether `value` carries a minus sign: a negative number, negative zero, or a decimal string that starts with one. */
function isSignNegative(value: IntlNumeric): boolean {
  const number = z.number().safeParse(value);
  return number.success ? number.data < 0 || Object.is(number.data, -0) : String(value).startsWith("-");
}

/** `value` without its sign. */
function magnitudeOf(value: IntlNumeric): IntlNumeric {
  const number = z.number().safeParse(value);
  return number.success ? Math.abs(number.data) : DecimalStringSchema.parse(String(value).replace(/^-/u, ""));
}

/**
 * Writes `value` in `locale` with `options`, applying the negative style. It calls `format` only, never
 * `formatToParts`, which Hermes on iOS does not implement: the text without a minus is the magnitude written with the
 * `auto` sign display, and a value that rounds to the zero text is written as zero, never as "-0" (what `Intl`'s
 * `negative` sign display does, which Hermes also lacks). On a full ICU the text is the same as the parts would give.
 */
function applyNegativeStyle(
  locale: string,
  options: Intl.NumberFormatOptions,
  value: IntlNumeric,
  negative: NegativeStyle,
): FormatResult {
  const signed = normalizeIntlSpace(cachedNumberFormat(locale, options).format(value));
  if (!isSignNegative(value)) {
    return formatted(signed);
  }
  const unsigned = cachedNumberFormat(locale, { ...options, signDisplay: "auto" });
  const magnitude = normalizeIntlSpace(unsigned.format(magnitudeOf(value)));
  if (magnitude === normalizeIntlSpace(unsigned.format(0))) {
    return formatted(magnitude);
  }
  switch (negative) {
    case "minus":
      return formatted(signed, true);
    case "parentheses":
      return formatted(`(${magnitude})`, true);
    case "tone":
      return formatted(signed, true, "danger");
  }
}

/** A number or bigint as `Intl` reads it on every engine: a bigint becomes its exact decimal string. */
function intlNumericOf(value: number | bigint): IntlNumeric {
  const number = z.number().safeParse(value);
  return number.success ? number.data : DecimalStringSchema.parse(String(value));
}

/**
 * Reads a cell value as a finite number or a bigint: `null` and `undefined` are empty, `NaN` and the infinities are
 * not finite, anything else is the wrong type.
 */
function readNumeric(value: CellScalar): number | bigint | FormatResult {
  if (value === null || value === undefined) {
    return EMPTY_FORMAT_RESULT;
  }
  if (Number.isNaN(value)) {
    return invalid("not-a-number");
  }
  if (value === Number.POSITIVE_INFINITY || value === Number.NEGATIVE_INFINITY) {
    return invalid("not-finite");
  }
  const parsed = NumericValueSchema.safeParse(value);
  return parsed.success ? parsed.data : invalid("wrong-type");
}

/** Whether `read` is a value to format rather than an early result. */
function isNumeric(read: number | bigint | FormatResult): read is number | bigint {
  return NumericValueSchema.safeParse(read).success;
}

/**
 * A plain number: `1234.5` → "1,234.5" in `en-MY`; `-1234.5` with `negative: "parentheses"` → "(1,234.5)".
 * `spec` is parsed, so an invalid precision never reaches `Intl`.
 */
export function formatNumberValue(value: CellScalar, spec: NumberFormatSpec, locale: string): FormatResult {
  const read = readNumeric(value);
  if (!isNumeric(read)) {
    return read;
  }
  return applyNegativeStyle(locale, numberOptions(spec), intlNumericOf(read), spec.negative);
}

/** The `Intl` options of a plain number format. */
function numberOptions(spec: NumberFormatSpec): Intl.NumberFormatOptions {
  return {
    minimumFractionDigits: spec.minimumFractionDigits,
    maximumFractionDigits: Math.max(spec.minimumFractionDigits, spec.maximumFractionDigits),
    useGrouping: spec.useGrouping,
    notation: spec.notation,
    signDisplay: intlSignDisplay(spec.signDisplay),
  };
}

/**
 * An exact decimal (an aggregate, say) written like {@link formatNumberValue} writes a number: `"12345678901234567.25"`
 * keeps every digit, because `Intl` reads decimal text exactly and no float ever holds it.
 */
export function formatDecimalStringValue(value: DecimalString, spec: NumberFormatSpec, locale: string): FormatResult {
  return applyNegativeStyle(locale, numberOptions(spec), value, spec.negative);
}

/**
 * A money amount from integer minor units in any ISO 4217 currency: `123450, "MYR"` → "RM 1,234.50" in `en-MY`;
 * `1234, "JPY"` → "¥1,234"; `1234, "KWD"` → "KWD 1.234". The amount is passed to `Intl` as an exact decimal string,
 * so no float division ever rounds it. An unknown code or a fractional amount is an invalid result.
 */
export function formatCurrencyValue(
  minorUnits: CellScalar,
  currency: string,
  spec: CurrencyFormatSpec,
  locale: string,
): FormatResult {
  const read = readNumeric(minorUnits);
  if (!isNumeric(read)) {
    return read;
  }
  const integer = MinorUnitsSchema.safeParse(read);
  if (!integer.success) {
    return invalid("not-an-integer");
  }
  const lookup = minorUnitExponentOf(currency);
  if (lookup.kind === "unknown") {
    return invalid("unknown-currency");
  }
  const options: Intl.NumberFormatOptions = {
    style: "currency",
    currency: lookup.code,
    currencyDisplay: spec.display,
    minimumFractionDigits: spec.notation === "compact" ? 0 : lookup.exponent,
    maximumFractionDigits: spec.notation === "compact" ? 1 : lookup.exponent,
    notation: spec.notation,
    signDisplay: intlSignDisplay(spec.signDisplay),
  };
  return applyNegativeStyle(locale, options, minorUnitsToDecimalString(integer.data, lookup.exponent), spec.negative);
}

/**
 * A percentage: `12.5` (percent units) → "12.5%"; `0.125` with `input: "ratio"` → "12.5%". Percent units are written
 * with `Intl`'s `percent` unit, so they are never multiplied or divided in floating point.
 */
export function formatPercentageValue(value: CellScalar, spec: PercentageFormatSpec, locale: string): FormatResult {
  const read = readNumeric(value);
  if (!isNumeric(read)) {
    return read;
  }
  return applyNegativeStyle(locale, percentageOptions(spec), intlNumericOf(read), spec.negative);
}

/** The `Intl` options of a percentage format, for its input unit. */
function percentageOptions(spec: PercentageFormatSpec): Intl.NumberFormatOptions {
  const shared: Intl.NumberFormatOptions = {
    minimumFractionDigits: spec.minimumFractionDigits,
    maximumFractionDigits: Math.max(spec.minimumFractionDigits, spec.maximumFractionDigits),
    signDisplay: intlSignDisplay(spec.signDisplay),
  };
  return spec.input === "ratio" ? { ...shared, style: "percent" } : { ...shared, style: "unit", unit: "percent" };
}

/**
 * An exact decimal written as a percentage: `"0.78861"` with `input: "ratio"` → "78.9%". `Intl` scales decimal text
 * by 100 exactly, so a share of a total is never off by a float's error.
 */
export function formatPercentageDecimalStringValue(
  value: DecimalString,
  spec: PercentageFormatSpec,
  locale: string,
): FormatResult {
  return applyNegativeStyle(locale, percentageOptions(spec), value, spec.negative);
}
