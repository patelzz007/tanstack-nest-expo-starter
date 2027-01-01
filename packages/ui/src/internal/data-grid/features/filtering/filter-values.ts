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

const SelectScalarSchema = z.union([z.number(), z.boolean()]);

/** The option a select filter's value picks, as the option's text: a list's first value, or a number or boolean. */
export function selectedOptionOf(value: CellData): string | null {
  const list = GridSetFilterSchema.safeParse(value);
  if (list.success) return list.data.at(0) ?? null;
  const scalar = SelectScalarSchema.safeParse(value);
  return scalar.success ? String(scalar.data) : null;
}

/**
 * The value a select filter keeps for the option picked: a list of one for a text column (the wire's "in"), the number
 * or boolean for a column of those (the wire's "equals"). An option that is not a number on a number column is kept as
 * text, so it still filters what it says.
 */
export function selectFilterValueOf(
  picked: string,
  valueType: "text" | "number" | "boolean",
): readonly string[] | number | boolean {
  if (valueType === "boolean") return picked === "true";
  const number = Number(picked);
  return valueType === "number" && picked.trim() !== "" && Number.isFinite(number) ? number : [picked];
}
