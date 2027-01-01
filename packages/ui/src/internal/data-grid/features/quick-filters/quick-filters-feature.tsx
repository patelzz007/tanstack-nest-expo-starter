// Quick filters and presets as a grid feature (#51, FIL-014, FIL-020): a row of toggles at the start of the toolbar
// over the filter builder's tree and the search. A quick filter adds its condition to the tree's root AND and takes
// it out again; a preset replaces the tree and the search, and clicking the one shown clears them. Both write the
// filtering feature's slices (`columnFilters`, through the tree's reserved entry, and `globalFilter`), so saved
// views, the address bar and the chips see them as any other filter. The column filters of the filter bar are left
// as they are and narrow the rows further.
//
// The tree is tested on local rows with the columns the filter builder declares, so quick filters require it: a
// quick filter on a column the builder does not list would not filter local rows the way a server would.

import type { GridFilterPreset, GridQuickFilter } from "@repo/ui-kit-logic";
import { DataTableQuickFilters } from "@repo/ui/components/data-table/quick-filters/data-table-quick-filters";
import type { ColumnFiltersState, RowData } from "@tanstack/react-table";
import type * as React from "react";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridView } from "../../grid-runtime";
import { filterTreeOf, withFilterTree } from "../filter-builder/filter-tree-slice";
import type { FilterAndSearch } from "./quick-filters";
import { DEFAULT_QUICK_FILTERS_LABELS, type QuickFiltersLabels } from "./quick-filters-labels";

/** The quick filters and presets a grid offers. */
export interface QuickFiltersOptions {
  /** Toggles that each add one condition to the filter, in the order shown. */
  readonly quickFilters?: readonly GridQuickFilter[];
  /** Named filters and searches that each replace what is filtered, in the order shown. */
  readonly presets?: readonly GridFilterPreset[];
  readonly labels?: Partial<QuickFiltersLabels>;
}

/** The quick filters' words, in the language on screen. */
export interface QuickFiltersConfig {
  readonly labels: QuickFiltersLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly quickFilters?: QuickFiltersConfig;
  }
}

/** The quick filters over the live grid. */
function QuickFiltersControl<TData extends RowData>({
  view,
  options,
  labels,
}: {
  readonly view: GridView<TData>;
  readonly options: QuickFiltersOptions;
  readonly labels: QuickFiltersLabels;
}): React.JSX.Element {
  const { state, update } = view.runtime;
  const current: FilterAndSearch = { filter: filterTreeOf(state.columnFilters), search: state.globalFilter };
  return (
    <DataTableQuickFilters
      quickFilters={options.quickFilters}
      presets={options.presets}
      current={current}
      labels={labels}
      onChange={(next: FilterAndSearch): void => {
        update(
          "columnFilters",
          (previous: ColumnFiltersState): ColumnFiltersState => withFilterTree(previous, next.filter),
          "user",
        );
        if (next.search !== current.search) update("globalFilter", next.search, "user");
      }}
    />
  );
}

/** Quick filters and presets at the start of the toolbar, over the filter builder's tree and the search. */
export function quickFilters(options: QuickFiltersOptions): GridFeature {
  return localisedGridFeature(
    (pack): QuickFiltersLabels => ({ ...(pack?.quickFilters ?? DEFAULT_QUICK_FILTERS_LABELS), ...options.labels }),
    (labels: QuickFiltersLabels): GridFeature => ({
      id: "quickFilters",
      requires: ["filterBuilder"],
      tableFeatures: {},
      config: { quickFilters: { labels } },
      slots: { toolbarStart: (view) => <QuickFiltersControl view={view} options={options} labels={labels} /> },
    }),
  );
}
