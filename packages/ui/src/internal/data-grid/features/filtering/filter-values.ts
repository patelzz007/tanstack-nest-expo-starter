// The shapes a column filter's value takes, and how local rows are tested against them (spec §5.3). The shape says
// what the filter means, the same way the wire query reads it (`gridQueryOf`): text is "contains", a list is "is one
// of", a number or a boolean is "equals", and a date range is the instants from `from` (included) to `to` (excluded),
// in epoch milliseconds. Local rows are tested with TanStack's own filter functions; only the date range is a variant
// of TanStack's `inDateRange`, made the documented way (`constructFilterFn` over its definition).
//
// A day range picked in a calendar is turned into instants in the viewer's time zone (Phase 0 answer 2, ADR-0038):
// from the start of the first day to the start of the day after the last, as the wire contract sends a calendar day.

import { addLocalDays, type LocalDate, localDateInTimeZone, startOfLocalDateInTimeZone } from "@repo/ui-kit-logic";
import {
  type CellData,
  constructFilterFn,
  filterFn_arrHas,
  filterFn_equals,
  filterFn_inDateRange,
  filterFn_includesString,
  type CreatedFilterFn,
  type Row,
  type RowData,
} from "@tanstack/react-table";
import { z } from "zod";

import type { GridTableFeatures } from "../../grid-types";

/** A date-range filter's value: instants in epoch milliseconds, `from` included and `to` excluded; `null` is open. */
export const GridDateRangeFilterSchema = z.strictObject({
  from: z.number().finite().nullable(),
  to: z.number().finite().nullable(),
});
export type GridDateRangeFilter = z.infer<typeof GridDateRangeFilterSchema>;

/** A list filter's value: the values a row's cell may have. */
export const GridSetFilterSchema = z.array(z.string());

const TextSchema = z.string();

/** A day range as a calendar picks it: two `YYYY-MM-DD` days, both included; `null` is open. */
export interface GridDayRange {
  readonly from: LocalDate | null;
  readonly to: LocalDate | null;
}

/** TanStack's inclusive `[min, max]` of a date-range value: up to the millisecond before `to`. */
function inclusiveRangeOf(value: CellData): readonly [number, number] {
  const range = GridDateRangeFilterSchema.safeParse(value);
  const from = range.success ? range.data.from : null;
  const to = range.success ? range.data.to : null;
  return [from ?? Number.NEGATIVE_INFINITY, to === null ? Number.POSITIVE_INFINITY : to - 1];
}

/** TanStack's `inDateRange` for the grid's `{ from, to }` value. Rows without a date never match. */
export const filterFn_gridDateRange = constructFilterFn({ ...filterFn_inDateRange, resolveFilterValue: inclusiveRangeOf });

/** The TanStack filter function a value's shape asks for. */
function filterFnOf(value: CellData): CreatedFilterFn<GridTableFeatures, RowData> {
  if (TextSchema.safeParse(value).success) return filterFn_includesString;
  if (z.array(z.union([z.string(), z.number()])).safeParse(value).success) return filterFn_arrHas;
  if (GridDateRangeFilterSchema.safeParse(value).success) return filterFn_gridDateRange;
  return filterFn_equals;
}

/**
 * Whether a local row passes a column filter, by the value's shape. TanStack resolves a column's filter value once
 * when the column names its function; this one is chosen per value, so it resolves the value itself, as TanStack's
 * documentation says a direct call must.
 */
export function gridColumnFilterFn<TData extends RowData>(
  row: Row<GridTableFeatures, TData>,
  columnId: string,
  filterValue: CellData,
): boolean {
  const fn = filterFnOf(filterValue);
  return fn(row, columnId, fn.resolveFilterValue?.(filterValue) ?? filterValue);
}

/** The instants a day range covers in `timeZone`, or `null` when both ends are open. */
export function dateRangeOfDays(days: GridDayRange, timeZone: string): GridDateRangeFilter | null {
  if (days.from === null && days.to === null) return null;
  return {
    from: days.from === null ? null : startOfLocalDateInTimeZone(days.from, timeZone),
    to: days.to === null ? null : startOfLocalDateInTimeZone(addLocalDays(days.to, 1), timeZone),
  };
}

/** The days a date-range value covers in `timeZone`, as a calendar shows them. */
export function daysOfDateRange(range: GridDateRangeFilter, timeZone: string): GridDayRange {
  return {
    from: range.from === null ? null : localDateInTimeZone(range.from, timeZone),
    to: range.to === null ? null : addLocalDays(localDateInTimeZone(range.to, timeZone), -1),
  };
}
