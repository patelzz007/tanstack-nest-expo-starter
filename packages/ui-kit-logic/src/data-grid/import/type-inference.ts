// Reading text as typed values, and inferring a column's type from a sample, for the import preview and for coercion.
// Numbers are read by the consumer's decimal separator, never with `Number()` alone (`1.234,5` in Malay or German
// is 1234.5, and `1,234.5` in English); booleans from the usual words; instants from ISO 8601, a text without an
// offset read as a wall clock in the import's zone (dates are epoch milliseconds, viewed in the viewer's zone).

import { MS_PER_MINUTE } from "../../time/units";
import { instantOfWallClock } from "../../time/wall-clock";
import { resolvedValue, type ColumnValueType, type DocumentScalar, type DocumentValue } from "../export/document-value";

/** How numbers are written: the decimal separator. Grouping separators are the other mark, spaces and apostrophes. */
export interface NumberFormat {
  readonly decimal: "." | ",";
}

/** Numbers with a decimal point, as English writes them. */
export const POINT_DECIMAL: NumberFormat = { decimal: "." };

/** The pattern of a number in `format`, built once per separator. */
const NUMBER_PATTERNS = new Map<"." | ",", RegExp>([
  [
    ".",
    /^(?<sign>[+-])?(?<whole>\d{1,3}(?:[,\u00A0\u202F' ]\d{3})+|\d+)?(?:\.(?<fraction>\d+))?(?:[eE](?<exponent>[+-]?\d+))?$/u,
  ],
  [",", /^(?<sign>[+-])?(?<whole>\d{1,3}(?:[.\u00A0\u202F' ]\d{3})+|\d+)?(?:,(?<fraction>\d+))?(?:[eE](?<exponent>[+-]?\d+))?$/u],
]);

/** Separators that group digits, removed before a number is read. */
const GROUP_SEPARATORS = /[,.\u00A0\u202F' ]/gu;

/**
 * The number `text` writes in `format`, or `null` when it is not one. Grouping must be in threes; a sign and an
 * exponent are allowed; currency symbols and percent signs are not (those columns are text, or the consumer's
 * schema reads them).
 *
 * **How to use:** `parseLocaleNumber("1.234,5", { decimal: "," })` → `1234.5`.
 */
export function parseLocaleNumber(text: string, format: NumberFormat = POINT_DECIMAL): number | null {
  const groups = NUMBER_PATTERNS.get(format.decimal)?.exec(text.trim())?.groups;
  if (groups === undefined) {
    return null;
  }
  const whole = groups["whole"]?.replace(GROUP_SEPARATORS, "") ?? "";
  const fraction = groups["fraction"] ?? "";
  if (whole.length === 0 && fraction.length === 0) {
    return null;
  }
  const exponent = groups["exponent"] === undefined ? "" : `e${groups["exponent"]}`;
  const number = Number(
    `${groups["sign"] ?? ""}${whole.length === 0 ? "0" : whole}.${fraction.length === 0 ? "0" : fraction}${exponent}`,
  );
  return Number.isFinite(number) ? number : null;
}

/** The words read as `true` and as `false`, compared without case. */
const TRUE_WORDS = new Set(["true", "yes", "y"]);
const FALSE_WORDS = new Set(["false", "no", "n"]);

/** The boolean `text` writes, or `null`. Numbers (`1`, `0`) are numbers, not booleans. */
export function parseBooleanText(text: string): boolean | null {
  const word = text.trim().toLowerCase();
  if (TRUE_WORDS.has(word)) {
    return true;
  }
  return FALSE_WORDS.has(word) ? false : null;
}

/** ISO 8601: a date, optionally a time (seconds and milliseconds optional), optionally `Z` or an offset. */
const ISO_INSTANT =
  /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})(?:[T ](?<hour>\d{2}):(?<minute>\d{2})(?::(?<second>\d{2})(?:\.(?<millisecond>\d{1,3})\d*)?)?(?<zone>Z|[+-]\d{2}:?\d{2})?)?$/u;

/** A captured number, `0` when the part is missing. */
function part(groups: Record<string, string | undefined>, name: string): number {
  return Number(groups[name] ?? "0");
}

/** The offset of `Z` or `±hh:mm` in milliseconds. */
function offsetMs(zone: string): number {
  if (zone === "Z") {
    return 0;
  }
  const digits = zone.replace(":", "");
  const sign = digits.startsWith("-") ? -1 : 1;
  return sign * (Number(digits.slice(1, 3)) * 60 + Number(digits.slice(3, 5))) * MS_PER_MINUTE;
}

/**
 * The instant an ISO 8601 text names, or `null`. With `Z` or an offset it is exact; without one it is the wall
 * clock in `timeZone`; a date alone is midnight there. Impossible dates (`2027-02-30`) are refused.
 */
export function parseInstantText(text: string, timeZone: string): number | null {
  const groups = ISO_INSTANT.exec(text.trim())?.groups;
  if (groups === undefined) {
    return null;
  }
  const year = part(groups, "year");
  const month = part(groups, "month");
  const day = part(groups, "day");
  const milliseconds = Number((groups["millisecond"] ?? "0").padEnd(3, "0"));
  const wall = Date.UTC(year, month - 1, day, part(groups, "hour"), part(groups, "minute"), part(groups, "second"));
  const check = new Date(wall);
  const valid =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day &&
    part(groups, "hour") < 24 &&
    part(groups, "minute") < 60 &&
    part(groups, "second") < 60;
  if (!valid) {
    return null;
  }
  const zone = groups["zone"];
  if (zone !== undefined) {
    return wall - offsetMs(zone) + milliseconds;
  }
  return (timeZone === "UTC" ? wall : instantOfWallClock(wall, timeZone)) + milliseconds;
}

/** How inference reads text. */
export interface InferenceOptions {
  readonly number: NumberFormat;
  readonly timeZone: string;
}

/** The most non-empty values a column's type is inferred from. */
export const INFERENCE_SAMPLE_SIZE = 1000;

/** The type one scalar is, read as text when it is text. */
function scalarType(value: DocumentScalar, options: InferenceOptions): ColumnValueType | null {
  switch (value.kind) {
    case "empty": {
      return null;
    }
    case "number": {
      return "number";
    }
    case "boolean": {
      return "boolean";
    }
    case "date": {
      return "date";
    }
    case "text": {
      if (parseLocaleNumber(value.text, options.number) !== null) {
        return "number";
      }
      if (parseBooleanText(value.text) !== null) {
        return "boolean";
      }
      return parseInstantText(value.text, options.timeZone) === null ? "text" : "date";
    }
  }
}

/**
 * The type of a column from a sample of its values: the one type every non-empty value has, else `text` (which
 * holds anything). A formula counts as its result.
 *
 * **Design:** pure function over at most {@link INFERENCE_SAMPLE_SIZE} values.
 */
export function inferColumnType(values: readonly DocumentValue[], options: InferenceOptions): ColumnValueType {
  const types = new Set<ColumnValueType>();
  let sampled = 0;
  for (const value of values) {
    const type = scalarType(resolvedValue(value), options);
    if (type !== null) {
      types.add(type);
      sampled += 1;
    }
    if (types.size > 1 || sampled >= INFERENCE_SAMPLE_SIZE) {
      break;
    }
  }
  const [only] = types;
  return types.size === 1 && only !== undefined ? only : "text";
}
