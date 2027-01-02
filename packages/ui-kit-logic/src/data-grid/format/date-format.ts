/**
 * Dates and times written for a cell (Phase 0 answer 2). An instant is epoch milliseconds and is shown on the wall clock
 * of the viewer's zone, which the caller passes in a {@link DisplayRegion}: the same instant reads "1 Jan 2027, 01:00"
 * in Kuala Lumpur and "31 Dec 2026, 12:00" in New York. A date-only value is a {@link LocalDate} and is written in UTC,
 * so it never moves to the day before or after in any zone.
 *
 * date-fns writes the text, not `Intl.DateTimeFormat`: ICU versions disagree on month abbreviations ("Sep" or
 * "Sept"), and server-rendered text must equal the first client render.
 */
import { TZDate } from "@date-fns/tz";
import { formatDistanceStrict, format as formatDate, type Locale } from "date-fns";
import { ar, de, enGB, enUS, ms, ta, zhCN } from "date-fns/locale";
import { z } from "zod";

import type { DisplayRegion } from "../../time/display-region";
import { LocalDateSchema } from "../../time/local-date";
import { EMPTY_FORMAT_RESULT, formatted, invalid, type CellScalar, type FormatResult } from "./format-result";
import { normalizeIntlSpace } from "./intl-cache";

/** The zone a date-only value is written in: UTC has no offset and no daylight saving, so the day never shifts. */
const DATE_ONLY_TIME_ZONE = "UTC";

/** The latest instant a JavaScript `Date` can hold (±8.64e15 ms around the epoch). */
const MAX_EPOCH_MS = 8_640_000_000_000_000;

/**
 * How an instant is written: `date` "15 Nov 2026", `dateTime` "15 Nov 2026, 14:05", `fullDate` "Sunday, 15 November
 * 2026", `dayMonth` "15 Nov", `monthYear` "Nov 2026", `time` "14:05", `timeWithSeconds` "14:05:09".
 */
export const DateStyleSchema = z.enum(["date", "dateTime", "fullDate", "dayMonth", "monthYear", "time", "timeWithSeconds"]);

/** One date style. */
export type DateStyle = z.output<typeof DateStyleSchema>;

/** A display locale's date-fns locale and the patterns date-fns has no localised token for. */
interface DateLocale {
  readonly locale: Locale;
  /** Day and month without the year: "15 Nov" or "Nov 15". */
  readonly dayMonth: string;
}

const BRITISH_ENGLISH: DateLocale = { locale: enGB, dayMonth: "d MMM" };
const AMERICAN_ENGLISH: DateLocale = { locale: enUS, dayMonth: "MMM d" };

/**
 * The display locales dates are written in, by BCP 47 tag. date-fns has no `en-MY`: Malaysian English writes dates the
 * British way. An unknown tag falls back to its language, then to American English. A `Map`, so a tag such as
 * `__proto__` reads nothing from a prototype.
 */
const DATE_LOCALES: ReadonlyMap<string, DateLocale> = new Map<string, DateLocale>([
  ["en", AMERICAN_ENGLISH],
  ["en-US", AMERICAN_ENGLISH],
  ["en-GB", BRITISH_ENGLISH],
  ["en-MY", BRITISH_ENGLISH],
  ["de", { locale: de, dayMonth: "d. MMM" }],
  ["ms", { locale: ms, dayMonth: "d MMM" }],
  ["zh", { locale: zhCN, dayMonth: "M月d日" }],
  ["ta", { locale: ta, dayMonth: "d MMM" }],
  ["ar", { locale: ar, dayMonth: "d MMM" }],
]);

/** The date locale for a BCP 47 tag: the tag itself, then its language, then American English. */
function dateLocale(tag: string): DateLocale {
  const [language = tag] = tag.split("-");
  return DATE_LOCALES.get(tag) ?? DATE_LOCALES.get(language) ?? AMERICAN_ENGLISH;
}

/** The date-fns pattern of a style: `PP` is the locale's medium date, `p` its short time. */
function stylePattern(style: DateStyle, locale: DateLocale): string {
  switch (style) {
    case "date":
      return "PP";
    case "dateTime":
      return "PP, p";
    case "fullDate":
      return "PPPP";
    case "dayMonth":
      return locale.dayMonth;
    case "monthYear":
      return "MMM yyyy";
    case "time":
      return "p";
    case "timeWithSeconds":
      return "pp";
  }
}

/** Whether `epochMs` is an instant a `Date` can hold. */
export function isRepresentableInstant(epochMs: number): boolean {
  return Number.isFinite(epochMs) && Math.abs(epochMs) <= MAX_EPOCH_MS;
}

/** The most zone answers remembered; past it the memory starts again. */
const MAX_REMEMBERED_ZONES = 64;

const knownZones = new Map<string, boolean>();

/** Whether `Intl` accepts `timeZone`, asked once per zone (building a formatter is slow; a table asks per cell). */
export function isKnownTimeZone(timeZone: string): boolean {
  const remembered = knownZones.get(timeZone);
  if (remembered !== undefined) {
    return remembered;
  }
  if (knownZones.size >= MAX_REMEMBERED_ZONES) {
    knownZones.clear();
  }
  const known = acceptsTimeZone(timeZone);
  knownZones.set(timeZone, known);
  return known;
}

/** Whether `Intl.DateTimeFormat` accepts `timeZone` (it throws a `RangeError` for an unknown one). */
function acceptsTimeZone(timeZone: string): boolean {
  try {
    return new Intl.DateTimeFormat("en", { timeZone }).resolvedOptions().timeZone !== "";
  } catch {
    return false;
  }
}

/** Writes `epochMs` with a date-fns `pattern` on the wall clock of `region.timeZone`. */
export function formatInstantWithPattern(epochMs: number, pattern: string, region: DisplayRegion): string {
  const locale = dateLocale(region.locale);
  return normalizeIntlSpace(formatDate(new TZDate(epochMs, region.timeZone), pattern, { locale: locale.locale }));
}

/**
 * An instant (epoch ms) in `style`, on the wall clock of `region.timeZone` and in `region.locale`. A value that is not
 * a finite number, or an unknown zone, is an invalid result.
 */
export function formatInstantValue(value: CellScalar, style: DateStyle, region: DisplayRegion): FormatResult {
  if (value === null || value === undefined) {
    return EMPTY_FORMAT_RESULT;
  }
  const epochMs = z.number().safeParse(value);
  if (!epochMs.success || !isRepresentableInstant(epochMs.data) || !isKnownTimeZone(region.timeZone)) {
    return invalid("invalid-date");
  }
  return formatted(formatInstantWithPattern(epochMs.data, stylePattern(style, dateLocale(region.locale)), region));
}

/**
 * A calendar date (`YYYY-MM-DD`) in `style`, in `locale`. It is written in UTC, never in a viewer's zone, so
 * `2026-12-31` reads "31 Dec 2026" in Kuala Lumpur and in New York alike. Time styles write midnight.
 */
export function formatLocalDateValue(value: CellScalar, style: DateStyle, locale: string): FormatResult {
  if (value === null || value === undefined) {
    return EMPTY_FORMAT_RESULT;
  }
  const date = LocalDateSchema.safeParse(value);
  if (!date.success) {
    return invalid("invalid-date");
  }
  const midnightUtc = Date.parse(`${date.data}T00:00:00.000Z`);
  return formatted(
    formatInstantWithPattern(midnightUtc, stylePattern(style, dateLocale(locale)), { locale, timeZone: DATE_ONLY_TIME_ZONE }),
  );
}

/**
 * An instant relative to `nowMs` in `locale`: "5 minutes ago", "in 2 hours". Pure: the caller supplies the time, so a
 * server render never computes it (the renderer shows the absolute time until it has a clock). Truncates toward zero,
 * so 119 seconds ago reads "1 minute ago".
 */
export function formatRelativeInstantValue(value: CellScalar, nowMs: number, locale: string): FormatResult {
  if (value === null || value === undefined) {
    return EMPTY_FORMAT_RESULT;
  }
  const epochMs = z.number().safeParse(value);
  if (!epochMs.success || !isRepresentableInstant(epochMs.data) || !isRepresentableInstant(nowMs)) {
    return invalid("invalid-date");
  }
  return formatted(
    normalizeIntlSpace(
      formatDistanceStrict(epochMs.data, nowMs, {
        addSuffix: true,
        roundingMethod: "trunc",
        locale: dateLocale(locale).locale,
      }),
    ),
  );
}

/** ISO 8601 in UTC (`2026-12-31T17:00:00.000Z`): the machine-readable `dateTime` of a `<time>` element. */
export function instantToIsoString(epochMs: number): string {
  return new Date(epochMs).toISOString();
}
