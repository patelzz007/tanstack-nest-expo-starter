"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The column filters at the start of the toolbar (spec §5.3): one labelled control per filtered column, each showing
// its value ("Status: Open", "Tags | Bug, UI", "Created | Jan 1 – Jan 31"), and "Clear filters" while any is set. The
// select, multi-select and date-range controls are the kit's existing filter editors, used as they are; a text filter
// is a field. Once the rows match the new filters, how many they are is announced politely.

import { gridWarning } from "@repo/ui-kit-logic";
import type { DataTableFilterValue } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { GridFacetCountsContext } from "@repo/ui/internal/data-grid/features/faceting/faceting-context";
import {
  GridDateRangeFilterSchema,
  GridSetFilterSchema,
  type GridDateRangeFilter,
  selectedOptionOf,
  selectFilterValueOf,
} from "@repo/ui/internal/data-grid/features/filtering/filter-values";
import type { GridColumnFilterEntry } from "@repo/ui/internal/data-grid/features/filtering/filtering";
import type { FilteringLabels } from "@repo/ui/internal/data-grid/features/filtering/filtering-labels";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import { FilterMultiSelect } from "@repo/ui/internal/data-table/filter-multi-select";
import { FilterSelect } from "@repo/ui/internal/data-table/filter-select";
import { isText } from "@repo/ui/lib/core/guards";
import { DEFAULT_DATA_TABLE_LABELS, DEFAULT_TABLE_ENGINE_LABELS } from "@repo/ui/lib/table/labels";
import type { CellData, Column, ColumnFilter, RowData } from "@tanstack/react-table";
import { XIcon } from "lucide-react";
import * as React from "react";

import { DataTableDateFilter } from "./data-table-date-filter";
import { DataTableTextFilter } from "./data-table-text-filter";
import { useViewerTimeZone } from "./use-viewer-time-zone";

/** The props of `DataTableFilterBar`. */
export interface DataTableFilterBarProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly entries: readonly GridColumnFilterEntry[];
  readonly labels: FilteringLabels;
  /** The zone dates are read in; the viewer's own when `null`. */
  readonly timeZone: string | null;
  readonly debounceMs: number;
}

/** A column filter's value as the state holds it. */
type FilterValue = string | readonly string[] | number | boolean | GridDateRangeFilter;

/** A filter whose column exists, with its name in words. */
interface ShownFilter {
  readonly entry: GridColumnFilterEntry;
  readonly label: string;
}

/** The values a list filter holds, or none. */
function setValuesOf(value: CellData): readonly string[] {
  const parsed = GridSetFilterSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** The range a date filter holds, or `null`. */
function dateRangeOf(value: CellData): GridDateRangeFilter | null {
  const parsed = GridDateRangeFilterSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Says, once the rows match new filters, how many there are. Nothing is said on the first render. */
function useFilterAnnouncement<TData extends RowData>(view: GridView<TData>, labels: FilteringLabels): void {
  const { state, data, announce } = view.runtime;
  const key = JSON.stringify(state.columnFilters);
  const last = React.useRef(key);
  const pending = React.useRef(false);
  const settled = data.kind === "local" || data.kind === "ready";
  const empty = state.columnFilters.length === 0;
  const { total } = data;
  React.useEffect((): void => {
    if (last.current !== key) {
      last.current = key;
      pending.current = true;
    }
    if (!pending.current || !settled) return;
    pending.current = false;
    announce(empty ? `${labels.cleared}. ${labels.results(total)}` : labels.results(total));
  }, [key, settled, empty, total, announce, labels]);
}

/** The column filters of the toolbar. */
export function DataTableFilterBar<TData extends RowData>(props: DataTableFilterBarProps<TData>): React.JSX.Element | null {
  const { view, entries, labels, debounceMs } = props;
  const { table, runtime } = view;
  const { state, update, warnings } = runtime;
  const timeZone = useViewerTimeZone(props.timeZone);
  const group = React.useRef<HTMLDivElement | null>(null);
  useFilterAnnouncement(view, labels);
  // The faceting feature's counts, when it is on: none otherwise.
  const facets = React.useContext(GridFacetCountsContext);

  const columns = new Map(
    table
      .getAllLeafColumns()
      .map((column: Column<GridTableFeatures, TData>): readonly [string, Column<GridTableFeatures, TData>] => [
        column.id,
        column,
      ]),
  );
  const shown = entries.flatMap((entry: GridColumnFilterEntry): readonly ShownFilter[] => {
    const column = columns.get(entry.id);
    return column === undefined ? [] : [{ entry, label: entry.editor.label ?? gridColumnLabel(column) }];
  });
  // A filter for a column the table does not have is left out with a warning (ADR-0039).
  const missing = entries
    .filter((entry: GridColumnFilterEntry): boolean => !columns.has(entry.id))
    .map((entry: GridColumnFilterEntry): string => entry.id);
  const missingKey = missing.join("\u0000");
  React.useEffect((): void => {
    for (const id of missingKey === "" ? [] : missingKey.split("\u0000")) {
      warnings.warn(
        gridWarning("filter-without-column", id, `The filter of "${id}" names no column of the table; it is left out.`),
      );
    }
  }, [missingKey, warnings]);

  const ids = new Set(shown.map((filter: ShownFilter): string => filter.entry.id));
  const valueOf = (id: string): CellData => state.columnFilters.find((filter: ColumnFilter): boolean => filter.id === id)?.value;
  const anySet = state.columnFilters.some((filter: ColumnFilter): boolean => ids.has(filter.id));

  /** Sets one column's filter, or removes it with `null`. */
  const setFilter = (id: string, value: FilterValue | null): void =>
    update(
      "columnFilters",
      (previous) => [
        ...previous.filter((filter: ColumnFilter): boolean => filter.id !== id),
        ...(value === null ? [] : [{ id, value }]),
      ],
      "user",
    );

  /** Removes every filter of the bar, and puts focus on its first control, as the button goes away. */
  const clearAll = (): void => {
    update("columnFilters", (previous) => previous.filter((filter: ColumnFilter): boolean => !ids.has(filter.id)), "user");
    group.current?.querySelector<HTMLElement>("input, button")?.focus();
  };

  if (shown.length === 0) return null;
  return (
    <div
      ref={group}
      role="group"
      aria-label={labels.group}
      data-slot="data-table-filters"
      className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
    >
      {shown.map(({ entry, label }: ShownFilter): React.JSX.Element => {
        const { id, editor } = entry;
        const value = valueOf(id);
        if (editor.kind === "text") {
          return (
            <DataTableTextFilter
              key={id}
              columnId={id}
              label={label}
              value={isText(value) ? value : ""}
              labels={labels}
              delayMs={debounceMs}
              onChange={setFilter}
            />
          );
        }
        if (editor.kind === "date-range") {
          return (
            <DataTableDateFilter
              key={id}
              columnId={id}
              label={label}
              value={dateRangeOf(value)}
              timeZone={timeZone}
              labels={labels}
              onChange={setFilter}
            />
          );
        }
        if (editor.kind === "select") {
          return (
            <FilterSelect
              key={id}
              filter={{ kind: "select", column: id, label, options: editor.options }}
              value={selectedOptionOf(value)}
              counts={facets.get(id)?.counts ?? null}
              totalCount={facets.get(id)?.total ?? 0}
              labels={{ ...DEFAULT_DATA_TABLE_LABELS, filterAll: labels.all }}
              onFilterChange={(_column: string, next: DataTableFilterValue | null): void =>
                setFilter(id, isText(next) ? selectFilterValueOf(next, editor.valueType ?? "text") : null)
              }
            />
          );
        }
        return (
          <FilterMultiSelect
            key={id}
            filter={{ kind: "multi-select", column: id, label, options: editor.options }}
            value={setValuesOf(value)}
            counts={facets.get(id)?.counts ?? null}
            labels={{ ...DEFAULT_TABLE_ENGINE_LABELS, filterClear: labels.clearFilter(label) }}
            onFilterChange={(_column: string, next: DataTableFilterValue | null): void => {
              const values = setValuesOf(next);
              setFilter(id, values.length === 0 ? null : values);
            }}
          />
        );
      })}
      {anySet ? (
        <Button variant="ghost" size="sm" onClick={clearAll}>
          <XIcon aria-hidden />
          {labels.clearAll}
        </Button>
      ) : null}
    </div>
  );
}
