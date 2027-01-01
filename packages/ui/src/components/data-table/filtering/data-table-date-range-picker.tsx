"use client";

// A range of days picked from a calendar in a popover (spec §5.3 FIL-005). Controlled: the caller holds the days, as
// `yyyy-MM-dd` local dates, either end open. Moved from the old DataTable's toolbar filter
// (`internal/data-table/filter-date-range.tsx`); which instants a day covers is decided by the caller, in the viewer's
// time zone.

import { Button } from "@repo/ui/components/button";
import { Calendar } from "@repo/ui/components/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/popover";
import { Separator } from "@repo/ui/components/separator";
import type { GridDayRange } from "@repo/ui/internal/data-grid/features/filtering/filter-values";
import { formatDateInputString, parseDateInputString } from "@repo/ui/lib/form/date-input";
import { format } from "date-fns";
import { CalendarRangeIcon } from "lucide-react";
import type * as React from "react";
import type { DateRange } from "react-day-picker";

/** date-fns pattern for a day on the trigger, e.g. "Nov 19, 2026". */
const DAY_DISPLAY_FORMAT = "PP";
/** Shown in place of an end that is open. */
const OPEN_END = "…";
/** Two months side by side, so a range across a month boundary is picked without paging. */
const MONTHS_SHOWN = 2;

/** A day as the trigger shows it, or the open-end mark. */
function displayDay(day: string | null): string {
  const date = day === null ? undefined : parseDateInputString(day);
  return date === undefined ? OPEN_END : format(date, DAY_DISPLAY_FORMAT);
}

/** The range as text for the trigger, e.g. "Nov 1, 2026 – Nov 19, 2026"; an open end reads "…". */
export function formatGridDayRange(range: GridDayRange): string {
  return `${displayDay(range.from)} – ${displayDay(range.to)}`;
}

/** The calendar's selection for the days, and the month it opens on. */
interface CalendarSelection {
  readonly range: DateRange;
  readonly month: Date;
}

/** The calendar's selection for the days: it opens on the start, or on the end of an open start. */
function calendarSelectionOf(range: GridDayRange | null): CalendarSelection | undefined {
  if (range === null) return undefined;
  const from = range.from === null ? undefined : parseDateInputString(range.from);
  const to = range.to === null ? undefined : parseDateInputString(range.to);
  if (from !== undefined) return { range: { from, to }, month: from };
  return to === undefined ? undefined : { range: { from, to }, month: to };
}

/** The props of `DataTableDateRangePicker`. */
export interface DataTableDateRangePickerProps {
  /** The filter's name: the trigger's text, and the calendar popover's name. */
  readonly label: string;
  /** The picked days, or `null` for none. */
  readonly value: GridDayRange | null;
  /** The button that removes the range. */
  readonly clearLabel: string;
  /** The days picked; `null` removes the range. */
  readonly onChange: (days: GridDayRange | null) => void;
}

/** A button that shows the picked range and opens a two-month calendar. */
export function DataTableDateRangePicker(props: DataTableDateRangePickerProps): React.JSX.Element {
  const { label, value, clearLabel, onChange } = props;
  const selected = calendarSelectionOf(value);

  /** Reports the calendar's range as days; no day at either end removes it. */
  const handleSelect = (range: DateRange | undefined): void => {
    const from = range?.from === undefined ? null : formatDateInputString(range.from);
    const to = range?.to === undefined ? null : formatDateInputString(range.to);
    onChange(from === null && to === null ? null : { from, to });
  };

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="outline" size="sm" className="h-9 justify-start">
            <CalendarRangeIcon aria-hidden="true" className="size-4" />
            {label}
            {value === null ? null : (
              <>
                <Separator orientation="vertical" className="mx-2 h-4" />
                <span className="font-normal tabular-nums">{formatGridDayRange(value)}</span>
              </>
            )}
          </Button>
        }
      />
      <PopoverContent className="w-auto gap-0 p-0" align="start" aria-label={label}>
        {selected === undefined ? (
          <Calendar mode="range" numberOfMonths={MONTHS_SHOWN} onSelect={handleSelect} />
        ) : (
          <Calendar
            mode="range"
            numberOfMonths={MONTHS_SHOWN}
            selected={selected.range}
            defaultMonth={selected.month}
            onSelect={handleSelect}
          />
        )}
        {value === null ? null : (
          <>
            <Separator />
            <div className="p-1">
              <Button variant="ghost" size="sm" className="w-full" onClick={(): void => onChange(null)}>
                {clearLabel}
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
