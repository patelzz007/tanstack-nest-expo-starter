// The sorting feature (spec §5.4, Phase 2.1). TanStack's row sorting does the work: single and multi-column sorts
// (Shift-click or Shift+Enter adds a column), its sort cycle, and a stable order (ties keep the rows' original order).
// This module adds what TanStack leaves to the grid: an explicit place for empty values that does not flip with the
// direction, custom comparators that keep that rule, the header button with its direction and priority, `aria-sort`,
// and a polite announcement of each change. On a server table TanStack does not sort; the query carries each column's
// null order instead (`config.sorting.nulls`).

import { DataTableSortButton } from "@repo/ui/components/data-table/sorting/data-table-sort-button";
import {
  createSortedRowModel,
  type Row,
  type RowData,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
} from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDefaults, GridNullOrder, GridTableFeatures } from "../../grid-types";
import { DEFAULT_SORTING_LABELS, type SortingLabels } from "./sorting-labels";

/** How the sorting feature behaves. */
export interface SortingOptions {
  /** Whether Shift adds a column to the sort; on by default. */
  readonly multi?: boolean;
  /** The most columns sorted at once. */
  readonly maxColumns?: number;
  /** Whether the cycle ends at "not sorted" (ascending, descending, none); on by default. */
  readonly removable?: boolean;
  /** Whether a column's first click sorts it descending. */
  readonly descFirst?: boolean;
  /** The language whose order text sorts in; `en` by default, the same on the server and in the browser. */
  readonly locale?: string;
  /** Where empty values go, for columns that do not say (`meta.nulls`); `last` by default. */
  readonly nulls?: GridNullOrder;
  readonly labels?: Partial<SortingLabels>;
}

/** What the sorting feature tells the rest of the grid. */
export interface SortingConfig {
  readonly multi: boolean;
  readonly nulls: GridNullOrder;
  readonly labels: SortingLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly sorting?: SortingConfig;
  }
}

/** A value of a sortable cell as TanStack hands it over. */
export type GridSortValue = string | number | bigint | boolean | Date | null | undefined;

/** Whether a cell is empty for sorting: it has no value. */
function isEmpty(value: GridSortValue): value is null | undefined {
  return value === null || value === undefined;
}

/**
 * The comparison of two rows with empty values at the column's place whatever the direction. TanStack negates a
 * comparison for a descending sort, so the empty value's side is negated first to cancel it.
 */
function compareWithNulls<TData extends RowData>(
  rowA: Row<GridTableFeatures, TData>,
  rowB: Row<GridTableFeatures, TData>,
  columnId: string,
  fallback: GridNullOrder,
  compare: (a: Exclude<GridSortValue, null | undefined>, b: Exclude<GridSortValue, null | undefined>) => number,
): number {
  const a = rowA.getValue<GridSortValue>(columnId);
  const b = rowB.getValue<GridSortValue>(columnId);
  if (!isEmpty(a) && !isEmpty(b)) return compare(a, b);
  if (isEmpty(a) && isEmpty(b)) return 0;
  const { table } = rowA;
  const column = table.getColumn(columnId);
  const nulls = column?.columnDef.meta?.nulls ?? fallback;
  const desc = table.atoms.sorting?.get().some((sort) => sort.id === columnId && sort.desc) === true;
  const flipped = desc !== (column?.columnDef.invertSorting ?? false);
  const side = (isEmpty(a) ? 1 : -1) * (nulls === "last" ? 1 : -1);
  return flipped ? -side : side;
}

/**
 * A column's comparator that keeps the grid's rule for empty values: `compare` only ever sees two values. Use it for
 * a column's `sortFn`, such as `sortFn: gridSortFn((a: Priority, b: Priority) => rank[a] - rank[b])`.
 */
export function gridSortFn<TValue>(
  compare: (a: TValue, b: TValue) => number,
  nulls: GridNullOrder = "last",
): <TData extends RowData>(rowA: Row<GridTableFeatures, TData>, rowB: Row<GridTableFeatures, TData>, columnId: string) => number {
  return <TData extends RowData>(
    rowA: Row<GridTableFeatures, TData>,
    rowB: Row<GridTableFeatures, TData>,
    columnId: string,
  ): number =>
    compareWithNulls(rowA, rowB, columnId, nulls, () =>
      compare(rowA.getValue<TValue>(columnId), rowB.getValue<TValue>(columnId)),
    );
}

/**
 * Compares two values that are not empty: text in the locale's order, numbers counted within it ("item 2" before
 * "item 10") and case ignored; anything else (numbers, dates, booleans, bigints) by its number. The locale is fixed per
 * grid, so a server and a browser with different default languages sort alike and hydration matches.
 */
export function compareGridValues(
  collator: Intl.Collator,
): (a: Exclude<GridSortValue, null | undefined>, b: Exclude<GridSortValue, null | undefined>) => number {
  return (a, b): number =>
    String(a) === a && String(b) === b ? collator.compare(String(a), String(b)) : Math.sign(Number(a) - Number(b));
}

/** The column default: the locale-aware comparison of the column's values, with the grid's rule for empty values. */
function defaultSortFnOf(nulls: GridNullOrder, locale: string): <TData extends RowData>() => GridColumnDefaults<TData> {
  const compare = compareGridValues(new Intl.Collator(locale, { numeric: true, sensitivity: "base" }));
  return <TData extends RowData>(): GridColumnDefaults<TData> => ({
    // TanStack would place undefined values itself, flipping them with the direction; the grid's rule does it.
    sortUndefined: false,
    sortFn: (rowA: Row<GridTableFeatures, TData>, rowB: Row<GridTableFeatures, TData>, columnId: string): number =>
      compareWithNulls(rowA, rowB, columnId, nulls, compare),
  });
}

/** Sorting by one column or several, with the grid's header button, null order and announcements. */
export function sorting(options: SortingOptions = {}): GridFeature {
  const multi = options.multi ?? true;
  const nulls = options.nulls ?? "last";
  return localisedGridFeature(
    (pack): SortingLabels => ({ ...(pack?.sorting ?? DEFAULT_SORTING_LABELS), ...options.labels }),
    (labels: SortingLabels): GridFeature => ({
      id: "sorting",
      requires: [],
      tableFeatures: {
        rowSortingFeature,
        sortedRowModel: createSortedRowModel(),
        sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, datetime: sortFn_datetime, text: sortFn_text },
      },
      tableOptions: {
        enableMultiSort: multi,
        enableSortingRemoval: options.removable ?? true,
        ...(options.maxColumns === undefined ? {} : { maxMultiSortColCount: options.maxColumns }),
        ...(options.descFirst === undefined ? {} : { sortDescFirst: options.descFirst }),
      },
      config: { sorting: { multi, nulls, labels } },
      columnDefaults: defaultSortFnOf(nulls, options.locale ?? "en"),
      slots: {
        headerAttributes: (header) => {
          if (header.isPlaceholder || !header.column.getCanSort()) return {};
          const sorted = header.column.getIsSorted();
          return { ariaSort: sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none" };
        },
        wrapHeaderLabel: (label, header, view) =>
          header.column.getCanSort() ? (
            <DataTableSortButton column={header.column} view={view} labels={labels}>
              {label}
            </DataTableSortButton>
          ) : (
            label
          ),
      },
    }),
  );
}
