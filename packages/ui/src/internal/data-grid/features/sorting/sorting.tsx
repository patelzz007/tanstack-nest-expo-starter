// The sorting feature (spec §5.4, Phase 2.1). TanStack's row sorting keeps the state: single and multi-column
// sorts (Shift-click or Shift+Enter adds a column) and its sort cycle. The server sorts (#51, round 2): the query
// carries each column's order and its explicit place for empty values (`config.sorting.nulls`, a column's `meta.nulls`),
// which does not flip with the direction. This module adds the header button with its direction and priority,
// `aria-sort`, and a polite announcement of each change.

import { DataTableSortButton } from "@repo/ui/components/data-table/sorting/data-table-sort-button";
import { rowSortingFeature } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridNullOrder } from "../../grid-types";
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

/** Sorting by one column or several, with the grid's header button, null order and announcements. */
export function sorting(options: SortingOptions = {}): GridFeature {
  const multi = options.multi ?? true;
  const nulls = options.nulls ?? "last";
  return localisedGridFeature(
    (pack): SortingLabels => ({ ...(pack?.sorting ?? DEFAULT_SORTING_LABELS), ...options.labels }),
    (labels: SortingLabels): GridFeature => ({
      id: "sorting",
      requires: [],
      tableFeatures: { rowSortingFeature },
      tableOptions: {
        enableMultiSort: multi,
        enableSortingRemoval: options.removable ?? true,
        ...(options.maxColumns === undefined ? {} : { maxMultiSortColCount: options.maxColumns }),
        ...(options.descFirst === undefined ? {} : { sortDescFirst: options.descFirst }),
      },
      config: { sorting: { multi, nulls, labels } },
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
