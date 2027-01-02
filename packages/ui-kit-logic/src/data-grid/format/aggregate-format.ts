/**
 * An aggregate written for a person to read: the one place a group's subtotal, a grand total, a pivot cell or a KPI
 * tile turns an {@link AggregateValue} into text, so they always agree. Every number stays exact on its way to
 * `Intl`: money goes as integer minor units, decimals as decimal text. An aggregate that is not a number (an empty
 * group, a division by zero, an error) is named, never written as 0.
 */
import type { AggregateErrorCode, AggregateValue } from "../aggregation/aggregate-value";
import type { GridDecimal } from "../decimal/decimal";
import type { ColumnFormat } from "./column-format";
import { EMPTY_FORMAT_RESULT, type EmptyValue, type FormatResult, type FormattedValue, type InvalidValue } from "./format-result";
import { type DecimalString, minorUnitsToDecimalString } from "./minor-units";
import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatDecimalStringValue,
  formatNumberValue,
  formatPercentageDecimalStringValue,
  NumberFormatSpecSchema,
  PercentageFormatSpecSchema,
} from "./number-format";

/** What an aggregate reads as: formatted text, or the reason there is no number to write. */
export type AggregateDisplay =
  | FormattedValue
  | EmptyValue
  | InvalidValue
  | { readonly kind: "division-by-zero" }
  | { readonly kind: "error"; readonly code: AggregateErrorCode; readonly message: string };

/** How to write one aggregate. */
export interface AggregateFormatOptions {
  /** The aggregator that gave the value: a share of the total is always a percentage. */
  readonly aggregator: string;
  /** The measure column's own format. Money and decimals follow it; counts never do. */
  readonly format?: ColumnFormat | undefined;
  readonly locale: string;
}

/** The words for the aggregates that are not numbers, for {@link aggregateDisplayText}. */
export interface AggregateDisplayWords {
  readonly empty: string;
  readonly divisionByZero: string;
  readonly error: string;
  readonly invalid: string;
}

/** The aggregators whose decimal result is a fraction of a total (0.25 is 25%). */
const RATIO_AGGREGATORS: ReadonlySet<string> = new Set(["percentOfTotal"]);

/** A count: a whole number with separators. */
const COUNT_SPEC = NumberFormatSpecSchema.parse({ maximumFractionDigits: 0 });

/** A plain decimal when the column names no number format. */
const DEFAULT_NUMBER_SPEC = NumberFormatSpecSchema.parse({});

/** A share of a total. */
const RATIO_SPEC = PercentageFormatSpecSchema.parse({ input: "ratio" });

/** Money when the column names no currency format. */
const DEFAULT_CURRENCY_SPEC = CurrencyFormatSpecSchema.parse({});

/** A decimal as exact decimal text. */
function decimalText(value: GridDecimal): DecimalString {
  const scale = value.scale();
  return minorUnitsToDecimalString(value.toScaledBigInt(scale, "half-even"), scale);
}

/** A decimal aggregate written with the column's format. */
function formatDecimal(value: GridDecimal, options: AggregateFormatOptions): FormatResult {
  if (RATIO_AGGREGATORS.has(options.aggregator)) {
    return formatPercentageDecimalStringValue(decimalText(value), RATIO_SPEC, options.locale);
  }
  const format = options.format;
  switch (format?.type) {
    case "number":
      return formatDecimalStringValue(decimalText(value), format, options.locale);
    case "percentage":
      return formatPercentageDecimalStringValue(decimalText(value), format, options.locale);
    case "currency":
      // A decimal measure in a currency column holds minor units: an average of them is rounded to a whole unit.
      return formatCurrencyValue(value.toBigInt("half-even"), format.currency, format, options.locale);
    default:
      return formatDecimalStringValue(decimalText(value), DEFAULT_NUMBER_SPEC, options.locale);
  }
}

/** Writes one aggregate: money in its currency, decimals with the column's format, counts as whole numbers. */
export function formatAggregateValue(value: AggregateValue, options: AggregateFormatOptions): AggregateDisplay {
  switch (value.kind) {
    case "money": {
      const spec = options.format?.type === "currency" ? options.format : DEFAULT_CURRENCY_SPEC;
      return formatCurrencyValue(value.value.minor, value.value.unit.code, spec, options.locale);
    }
    case "decimal":
      return formatDecimal(value.value, options);
    case "count":
      return formatNumberValue(value.value, COUNT_SPEC, options.locale);
    case "empty":
      return EMPTY_FORMAT_RESULT;
    case "division-by-zero":
      return { kind: "division-by-zero" };
    case "error":
      return { kind: "error", code: value.code, message: value.message };
  }
}

/** The text of a display, with `words` for the aggregates that are not numbers: for exports and accessible names. */
export function aggregateDisplayText(display: AggregateDisplay, words: AggregateDisplayWords): string {
  switch (display.kind) {
    case "formatted":
      return display.text;
    case "empty":
      return words.empty;
    case "division-by-zero":
      return words.divisionByZero;
    case "error":
      return words.error;
    case "invalid":
      return words.invalid;
  }
}
