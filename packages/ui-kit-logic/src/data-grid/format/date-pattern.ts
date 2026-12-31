import { z } from "zod";

/**
 * Custom date formats: a pattern of whitelisted date fields and literal text, checked before date-fns ever sees it, so
 * a pattern from a saved view or a consumer can never throw or reach a token that is not listed.
 *
 * | Field                   | Writes                         |
 * | ----------------------- | ------------------------------ |
 * | `yyyy` `yy`             | year: 2026, 26                 |
 * | `MMMM` `MMM` `MM` `M`   | month: November, Nov, 11, 11   |
 * | `dd` `d`                | day of the month: 05, 5        |
 * | `EEEE` `EEE`            | weekday: Sunday, Sun           |
 * | `HH` `H` `hh` `h`       | hour: 24-hour or 12-hour       |
 * | `mm` `ss`               | minutes, seconds               |
 * | `a`                     | AM or PM                       |
 *
 * Literal text goes in single quotes (`'at'`); space, `-`, `/`, `.`, `,` and `:` need none. A pattern is at most
 * {@link MAX_DATE_PATTERN_LENGTH} characters.
 */
import type { DisplayRegion } from "../../time/display-region";
import { formatInstantWithPattern, isKnownTimeZone, isRepresentableInstant } from "./date-format";
import { EMPTY_FORMAT_RESULT, formatted, invalid, type CellScalar, type FormatResult } from "./format-result";

/** The longest pattern accepted: a bound on the parser's work. */
export const MAX_DATE_PATTERN_LENGTH = 64;

/** The fields, longest first, so `MMMM` is read before `MM`. */
const DATE_FIELDS: readonly string[] = [
  "yyyy",
  "yy",
  "MMMM",
  "MMM",
  "MM",
  "M",
  "dd",
  "d",
  "EEEE",
  "EEE",
  "HH",
  "H",
  "hh",
  "h",
  "mm",
  "ss",
  "a",
];

/** Characters written as they are, without quotes. */
const BARE_DATE_LITERALS = new Set([" ", "-", "/", ".", ",", ":"]);

/** A checked date pattern: the date-fns pattern it compiles to. Build one with {@link parseDatePattern}. */
export interface DatePattern {
  readonly dateFnsPattern: string;
}

/** Why a date pattern was refused. */
export type DatePatternError = "too-long" | "unclosed-quote" | "unexpected-character" | "no-fields";

/** The outcome of parsing a date pattern. */
export type DatePatternParse =
  | { readonly ok: true; readonly pattern: DatePattern }
  | { readonly ok: false; readonly error: DatePatternError };

/** The field that starts at `index`, if any. */
function fieldAt(source: string, index: number): string | undefined {
  return DATE_FIELDS.find((field) => source.startsWith(field, index));
}

/** A literal for date-fns: quoted, with a single quote doubled. */
function quoteLiteral(text: string): string {
  return text === "" ? "" : `'${text.replaceAll("'", "''")}'`;
}

/** Parses a date pattern such as `d MMM yyyy 'at' HH:mm`. Never throws. */
export function parseDatePattern(pattern: string): DatePatternParse {
  if (pattern.length > MAX_DATE_PATTERN_LENGTH) {
    return { ok: false, error: "too-long" };
  }
  let compiled = "";
  let fields = 0;
  let index = 0;
  while (index < pattern.length) {
    const field = fieldAt(pattern, index);
    const char = pattern.charAt(index);
    if (field !== undefined) {
      compiled += field;
      fields += 1;
      index += field.length;
    } else if (char === "'") {
      const end = pattern.indexOf("'", index + 1);
      if (end === -1) {
        return { ok: false, error: "unclosed-quote" };
      }
      compiled += quoteLiteral(pattern.slice(index + 1, end));
      index = end + 1;
    } else if (BARE_DATE_LITERALS.has(char)) {
      compiled += char;
      index += 1;
    } else {
      return { ok: false, error: "unexpected-character" };
    }
  }
  return fields === 0 ? { ok: false, error: "no-fields" } : { ok: true, pattern: { dateFnsPattern: compiled } };
}

/** An instant (epoch ms) written with a parsed pattern, on the wall clock of `region.timeZone`. */
export function formatWithDatePattern(value: CellScalar, pattern: DatePattern, region: DisplayRegion): FormatResult {
  if (value === null || value === undefined) {
    return EMPTY_FORMAT_RESULT;
  }
  const epochMs = z.number().safeParse(value);
  if (!epochMs.success || !isRepresentableInstant(epochMs.data) || !isKnownTimeZone(region.timeZone)) {
    return invalid("invalid-date");
  }
  return formatted(formatInstantWithPattern(epochMs.data, pattern.dateFnsPattern, region));
}
