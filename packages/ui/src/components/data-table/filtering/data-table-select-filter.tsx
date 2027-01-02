"use client";

// A column filter that picks ONE option, or "All" (spec §5.3). Controlled: the grid holds the value. Moved from the old
// DataTable's toolbar filter (removed in plan 13.6) with its look and accessible name kept.

import { Select, SelectContent, SelectItem, type SelectOption, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import type { GridFilterOption } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import { DEFAULT_FILTERING_LABELS } from "@repo/ui/internal/data-grid/features/filtering/filtering-labels";
import { ListFilter } from "lucide-react";
import * as React from "react";

/** The value of the "All" choice; no option may use it. */
export const SELECT_FILTER_ALL_VALUE = "__all__";

/** The props of `DataTableSelectFilter`. */
export interface DataTableSelectFilterProps {
  readonly columnId: string;
  /** The filter's name, shown before its choice. */
  readonly label: string;
  readonly options: readonly GridFilterOption[];
  /** The chosen option's value, or `null` for "All". */
  readonly value: string | null;
  /** The words of the "All" choice. */
  readonly allLabel: string;
  /**
   * How many rows have each option, by value, when `faceting()` counts them; `null` or left out shows no counts. The
   * "All" choice then shows `totalCount`.
   */
  readonly counts?: ReadonlyMap<string, number> | null;
  readonly totalCount?: number;
  /** A choice's words with its count, such as "Open (2)". */
  readonly optionCount?: (label: string, count: number) => string;
  /** Sets the column's choice; `null` is "All". */
  readonly onChange: (columnId: string, value: string | null) => void;
}

/** One choice of the options, or all of them. */
export function DataTableSelectFilter(props: DataTableSelectFilterProps): React.JSX.Element {
  const { columnId, label, options, value, allLabel, counts = null, totalCount = 0, onChange } = props;
  const optionCount = props.optionCount ?? DEFAULT_FILTERING_LABELS.optionCount;
  /** A choice's words, with its count when the options are counted. */
  const counted = (words: string, count: number | undefined): string =>
    counts === null || count === undefined ? words : optionCount(words, count);
  const nameId = React.useId();

  /** Reports the new choice; "All" and no choice both clear the filter. */
  const handleValueChange = (next: string | null): void => {
    onChange(columnId, next === null || next === SELECT_FILTER_ALL_VALUE ? null : next);
  };

  // One list feeds both the Root's `items` (the closed trigger's label) and the rendered items, so the trigger shows
  // exactly the chosen item's text.
  const items: readonly SelectOption<string>[] = [
    { value: SELECT_FILTER_ALL_VALUE, label: counted(allLabel, totalCount) },
    ...options.map((option: GridFilterOption): SelectOption<string> => ({
      value: option.value,
      label: counted(option.label, counts?.get(option.value)),
    })),
  ];
  // Icons are per option; "All" gets one only when the others do, so the labels line up.
  const icons = new Map<string, React.ReactNode>(
    options.flatMap((option: GridFilterOption): readonly (readonly [string, React.ReactNode])[] =>
      option.icon === undefined ? [] : [[option.value, option.icon]],
    ),
  );
  if (icons.size > 0) icons.set(SELECT_FILTER_ALL_VALUE, <ListFilter />);

  // The filter's name stays visible in front of its choice ("Status: All"), so a row of selects never reads as a row of
  // identical "All"s. That visible text is also its accessible name (WCAG 2.5.3).
  return (
    // No live region of its own: the DataTable says what the filter changed through its one polite region.
    <Select<string> value={value ?? SELECT_FILTER_ALL_VALUE} onValueChange={handleValueChange} items={items} announce={false}>
      <SelectTrigger className="h-9 w-full text-sm sm:w-auto sm:min-w-44" aria-labelledby={nameId}>
        <span id={nameId} className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-muted-foreground" data-slot="filter-label">
            {label}:
          </span>
          <SelectValue placeholder={label} className="truncate font-medium" />
        </span>
      </SelectTrigger>
      <SelectContent>
        {items.map((item: SelectOption<string>): React.JSX.Element => (
          <SelectItem key={item.value} value={item.value}>
            {icons.has(item.value) ? (
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden="true" data-slot="filter-option-icon" className="flex shrink-0 opacity-70">
                  {icons.get(item.value)}
                </span>
                <span className="truncate">{item.label}</span>
              </span>
            ) : (
              item.label
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
