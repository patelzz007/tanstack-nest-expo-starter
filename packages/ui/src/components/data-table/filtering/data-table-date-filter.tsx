"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037), like the grid's other parts.

// A column's date-range filter (spec §5.3 FIL-005, FIL-006). The calendar is the kit's existing date-range editor,
// used as it is (it picks two days); this adapter keeps the grid's value in instants, epoch milliseconds, and turns
// the days into instants in the viewer's time zone and back (Phase 0 answer 2).

import { isDataTableDateRange, type DataTableFilterValue } from "@repo/ui-kit-logic";
import {
  dateRangeOfDays,
  daysOfDateRange,
  type GridDateRangeFilter,
} from "@repo/ui/internal/data-grid/features/filtering/filter-values";
import type { FilteringLabels } from "@repo/ui/internal/data-grid/features/filtering/filtering-labels";
import { FilterDateRange } from "@repo/ui/internal/data-table/filter-date-range";
import { DEFAULT_DATA_TABLE_LABELS } from "@repo/ui/lib/table/labels";
import type * as React from "react";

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
  const onFilterChange = (_column: string, days: DataTableFilterValue | null): void => {
    onChange(columnId, isDataTableDateRange(days) ? dateRangeOfDays(days, timeZone) : null);
  };

  return (
    <FilterDateRange
      filter={{ kind: "date-range", column: columnId, label }}
      value={value === null ? null : daysOfDateRange(value, timeZone)}
      labels={{ ...DEFAULT_DATA_TABLE_LABELS, clearDateRange: labels.clearDates }}
      onFilterChange={onFilterChange}
    />
  );
}
