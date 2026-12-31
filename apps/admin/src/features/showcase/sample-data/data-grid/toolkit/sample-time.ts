// Time in the sample data. Every instant is epoch milliseconds (owner answer 2: stored as an instant, shown in the
// viewer's own zone), drawn from one fixed window so a screenshot never changes with the day it is taken. Calendar
// days (a schedule's columns, a due date) are `YYYY-MM-DD` local dates, which never shift across zones; they are
// counted in Malaysia's calendar, UTC+8 all year (no daylight saving), with UTC arithmetic only.

import type { SampleRandom } from "./sample-random";

/** Milliseconds in a minute, an hour and a day. */
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
/** Malaysia's offset from UTC. */
const MALAYSIA_OFFSET_MS = 8 * HOUR_MS;
/** The length of `YYYY-MM-DD`. */
const LOCAL_DATE_LENGTH = 10;
/** Saturday and Sunday, as `Date.getUTCDay` numbers them. */
const WEEKEND_DAYS: ReadonlySet<number> = new Set([0, 6]);
/** The most calendar days a list of dates may hold (ten years), so a bad count cannot run long. */
export const MAX_SAMPLE_DAYS = 3660;

/** 2026-01-01 00:00 in Kuala Lumpur: where the sample window starts. */
export const SAMPLE_WINDOW_START_MS = Date.UTC(2026, 0, 1) - MALAYSIA_OFFSET_MS;
/** 2027-01-01 00:00 in Kuala Lumpur: where it ends (excluded), and the demos' fixed "as of" moment. */
export const SAMPLE_WINDOW_END_MS = Date.UTC(2027, 0, 1) - MALAYSIA_OFFSET_MS;
/** The demos' "now": the end of the window. A relative time ("3 days ago") is measured from here. */
export const SAMPLE_AS_OF_MS = SAMPLE_WINDOW_END_MS;

/** A month of the sample year: its id (`2026-01`) and its short label (`Jan`). */
export interface SampleMonth {
  readonly id: string;
  readonly label: string;
  /** Its first day, as a local date. */
  readonly firstDay: string;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The twelve months of 2026. */
export const SAMPLE_MONTHS: readonly SampleMonth[] = MONTH_LABELS.map((label, month): SampleMonth => {
  const id = `2026-${String(month + 1).padStart(2, "0")}`;
  return { id, label, firstDay: `${id}-01` };
});

/** An instant between `startMs` (included) and `endMs` (excluded), on a whole minute. */
export function instantBetween(random: SampleRandom, startMs: number, endMs: number): number {
  const minutes = Math.max(1, Math.floor((endMs - startMs) / MINUTE_MS));
  return startMs + random.integer(0, minutes - 1) * MINUTE_MS;
}

/** An instant in the sample window, on a whole minute. */
export function sampleInstant(random: SampleRandom): number {
  return instantBetween(random, SAMPLE_WINDOW_START_MS, SAMPLE_WINDOW_END_MS);
}

/** An instant to the millisecond (an audit log's), in the sample window. */
export function preciseInstant(random: SampleRandom): number {
  return sampleInstant(random) + random.integer(0, MINUTE_MS - 1);
}

/** The Malaysian calendar date an instant falls on: `YYYY-MM-DD`. */
export function localDateOf(epochMs: number): string {
  return new Date(epochMs + MALAYSIA_OFFSET_MS).toISOString().slice(0, LOCAL_DATE_LENGTH);
}

/** The instant a Malaysian calendar date starts. */
export function startOfLocalDate(localDate: string): number {
  return Date.parse(`${localDate}T00:00:00.000Z`) - MALAYSIA_OFFSET_MS;
}

/** The local date `days` after `localDate` (before it, for a negative count). */
export function addDays(localDate: string, days: number): string {
  return localDateOf(startOfLocalDate(localDate) + days * DAY_MS);
}

/** Whether a local date is a Saturday or a Sunday. */
export function isWeekend(localDate: string): boolean {
  return WEEKEND_DAYS.has(new Date(startOfLocalDate(localDate) + MALAYSIA_OFFSET_MS).getUTCDay());
}

/** `count` consecutive local dates from `first`, skipping weekends when `workdaysOnly`. At most {@link MAX_SAMPLE_DAYS}. */
export function localDates(first: string, count: number, workdaysOnly = false): string[] {
  const wanted = Math.min(Math.max(0, Math.floor(count)), MAX_SAMPLE_DAYS);
  const dates: string[] = [];
  let day = first;
  while (dates.length < wanted) {
    if (!workdaysOnly || !isWeekend(day)) {
      dates.push(day);
    }
    day = addDays(day, 1);
  }
  return dates;
}
