"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037), like the grid's other parts.

// A column's date-range filter (spec §5.3 FIL-005, FIL-006). The calendar popover
// (`DataTableDateRangePicker`) picks two days; this adapter keeps the grid's value in instants, epoch milliseconds, and turns
// the days into instants in the viewer's time zone and back (Phase 0 answer 2).

import {
  dateRangeOfDays,
  daysOfDateRange,
  type GridDateRangeFilter,
  type GridDayRange,
} from "@repo/ui/internal/data-grid/features/filtering/filter-values";
import type { FilteringLabels } from "@repo/ui/internal/data-grid/features/filtering/filtering-labels";
import type * as React from "react";

import { DataTableDateRangePicker } from "./data-table-date-range-picker";

/** The props of `DataTableDateFilter`. */
export interface DataTableDateFilterProps {
  readonly columnId: string;
  /** The column's name in words. */
  readonly label: string;
  /** The filter's range, or `null` when the column is not filtered. */
  readonly value: GridDateRangeFilter | null;
  readonly timeZone: string;
  readonly labels: FilteringLabels;
  /** Sets the column's filter; `null` removes it. */
  readonly onChange: (columnId: string, value: GridDateRangeFilter | null) => void;
}

/** A range of days that filters one column of instants. */
export function DataTableDateFilter(props: DataTableDateFilterProps): React.JSX.Element {
  const { columnId, label, value, timeZone, labels, onChange } = props;

  /** Takes the days the calendar picked, as instants in the viewer's zone. */
  const onDaysChange = (days: GridDayRange | null): void => {
    onChange(columnId, days === null ? null : dateRangeOfDays(days, timeZone));
  };

  return (
    <DataTableDateRangePicker
      label={label}
      value={value === null ? null : daysOfDateRange(value, timeZone)}
      clearLabel={labels.clearDates}
      onChange={onDaysChange}
    />
  );
}
