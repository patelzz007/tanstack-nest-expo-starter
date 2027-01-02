// Calendar-day filters on an instant column (#51, FIL-005, FIL-006; Phase 0 answer 2, ADR-0038). An instant is epoch
// milliseconds; which day it falls on depends on who looks. "Created on 1 January" asked in Kuala Lumpur is the
// instants from local midnight on 1 January to local midnight on 2 January there. These builders turn a day, read in
// the viewer's time zone, into plain `gte` and `lt` conditions on epoch milliseconds, so a server never guesses a zone
// and the query means the same thing on both sides. A date-only column (`YYYY-MM-DD`) never needs them: its days do
// not shift.

import type { GridFilterCondition, GridFilterNode } from "@repo/contracts";

import { addLocalDays, type LocalDate, LocalDateSchema, startOfLocalDateInTimeZone } from "../../time/local-date";
import { localDateInTimeZone } from "../../time/wall-clock";
import type { GridClock } from "../ports/grid-ports";
import { gridErr, gridOk, type GridResult } from "../types/grid-result";

/** How an instant relates to a day. */
export type GridDayComparison = "on" | "notOn" | "before" | "after" | "onOrBefore" | "onOrAfter";

/** Why a day filter could not be built. */
export interface GridDayFilterError {
  readonly code: "invalid-day" | "invalid-time-zone" | "invalid-range";
  readonly message: string;
}

/** The first instant of a day, and the first instant of the next, in a zone. */
interface DayBounds {
  readonly start: number;
  readonly end: number;
}

/** Whether `timeZone` is an IANA zone this runtime knows. */
function isTimeZone(timeZone: string): boolean {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone !== "";
  } catch {
    return false;
  }
}

/** The bounds of `day` in `timeZone`, or why there are none. */
function dayBounds(day: string, timeZone: string): GridResult<DayBounds, GridDayFilterError> {
  const parsed = LocalDateSchema.safeParse(day);
  if (!parsed.success) return gridErr({ code: "invalid-day", message: `"${day}" is not a YYYY-MM-DD day` });
  if (!isTimeZone(timeZone)) return gridErr({ code: "invalid-time-zone", message: `"${timeZone}" is not a time zone` });
  const start = startOfLocalDateInTimeZone(parsed.data, timeZone);
  const end = startOfLocalDateInTimeZone(addLocalDays(parsed.data, 1), timeZone);
  return gridOk({ start, end });
}

/** A condition comparing `field` with an instant. */
function at(field: string, operator: "lt" | "gte", value: number): GridFilterCondition {
  return { kind: "condition", field, operator, value };
}

/**
 * The filter for instants of `field` that are `comparison` the calendar day `day` in `timeZone`. `notOn` is the exact
 * complement of `on`, so it also matches a row with no instant, as every negation does.
 */
export function gridInstantDayFilter(
  field: string,
  comparison: GridDayComparison,
  day: LocalDate,
  timeZone: string,
): GridResult<GridFilterNode, GridDayFilterError> {
  const bounds = dayBounds(day, timeZone);
  if (!bounds.ok) return bounds;
  const { start, end } = bounds.value;
  switch (comparison) {
    case "on":
      return gridOk({ kind: "group", combinator: "and", children: [at(field, "gte", start), at(field, "lt", end)] });
    case "notOn":
      return gridOk({
        kind: "group",
        combinator: "or",
        children: [at(field, "lt", start), at(field, "gte", end), { kind: "condition", field, operator: "isEmpty" }],
      });
    case "before":
      return gridOk(at(field, "lt", start));
    case "after":
      return gridOk(at(field, "gte", end));
    case "onOrBefore":
      return gridOk(at(field, "lt", end));
    case "onOrAfter":
      return gridOk(at(field, "gte", start));
  }
}

/** The filter for instants of `field` on any day from `from` to `to`, both included, in `timeZone`. */
export function gridInstantDayRangeFilter(
  field: string,
  from: LocalDate,
  to: LocalDate,
  timeZone: string,
): GridResult<GridFilterNode, GridDayFilterError> {
  const first = dayBounds(from, timeZone);
  if (!first.ok) return first;
  const last = dayBounds(to, timeZone);
  if (!last.ok) return last;
  if (last.value.end <= first.value.start) {
    return gridErr({ code: "invalid-range", message: `The range ends (${to}) before it starts (${from})` });
  }
  return gridOk({
    kind: "group",
    combinator: "and",
    children: [at(field, "gte", first.value.start), at(field, "lt", last.value.end)],
  });
}

/** The filter for instants of `field` in the last `days` calendar days, today included, as `clock` and `timeZone` read. */
export function gridInstantLastDaysFilter(
  field: string,
  days: number,
  clock: GridClock,
  timeZone: string,
): GridResult<GridFilterNode, GridDayFilterError> {
  if (!Number.isInteger(days) || days < 1) {
    return gridErr({ code: "invalid-range", message: "A range of last days counts one day or more" });
  }
  if (!isTimeZone(timeZone)) return gridErr({ code: "invalid-time-zone", message: `"${timeZone}" is not a time zone` });
  const today = localDateInTimeZone(clock.now(), timeZone);
  return gridInstantDayRangeFilter(field, addLocalDays(today, 1 - days), today, timeZone);
}
