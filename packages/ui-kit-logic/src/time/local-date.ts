/**
 * Calendar dates written `YYYY-MM-DD`: a wall-clock day as a person picks it, not an instant. The date
 * components (web and native calendars, date fields, range pickers) pass days around in this form.
 */
import { z } from "zod";

import { MS_PER_DAY } from "./units";
import { instantOfWallClock } from "./wall-clock";

/** The zone a calendar uses when the app names none. */
export const UTC_TIME_ZONE = "UTC";

/** Characters of an ISO 8601 calendar date (`YYYY-MM-DD`) at the start of `Date#toISOString()`. */
const ISO_DATE_LENGTH = 10;

/** A calendar date written `YYYY-MM-DD` (ISO 8601). */
export const LocalDateSchema = z.iso.date();

/** A calendar date (`YYYY-MM-DD`): parse it with {@link LocalDateSchema}. */
export type LocalDate = z.output<typeof LocalDateSchema>;

/** Midnight UTC of a calendar date, the base of date arithmetic (UTC has no daylight saving). */
function calendarDateAsUtcMs(localDate: LocalDate): number {
  return Date.parse(`${LocalDateSchema.parse(localDate)}T00:00:00.000Z`);
}

/**
 * The instant local midnight starts `localDate` in `timeZone`: the inclusive start of a range that begins
 * that day. Safe across daylight saving, because the zone's own offset on that day is used.
 */
export function startOfLocalDateInTimeZone(localDate: LocalDate, timeZone: string): number {
  return instantOfWallClock(calendarDateAsUtcMs(localDate), timeZone);
}

/** `localDate` moved by `days` calendar days (negative is earlier), so `2026-03-01` less one is `2026-02-28`. */
export function addLocalDays(localDate: LocalDate, days: number): LocalDate {
  return new Date(calendarDateAsUtcMs(localDate) + days * MS_PER_DAY).toISOString().slice(0, ISO_DATE_LENGTH);
}

/** Calendar days from `fromDate` to `toDate`, both counted; zero or less when `toDate` is earlier. */
export function inclusiveLocalDayCount(fromDate: LocalDate, toDate: LocalDate): number {
  return Math.round((calendarDateAsUtcMs(toDate) - calendarDateAsUtcMs(fromDate)) / MS_PER_DAY) + 1;
}
