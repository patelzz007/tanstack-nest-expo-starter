// The saved-views and saved-filters features (#51, FIL-016, spec §5.13, answer 36): a picker of the person's views
// and a menu of their named filters, at the start of the toolbar. A view keeps the grid's sorting, filters, search,
// column layout and density (the filter builder's tree is one of its column filters), read from the state slices and written back to them with `runtime.update`, so it works
// whichever feature owns a slice. A saved filter keeps the filter builder's tree (one `columnFilters` entry) and the
// search. Both keep their data in `localStorage` per grid and person unless the consumer passes a store or a service.

import type {
  GridPreferencesStore,
  SavedFilterEntry,
  SavedFiltersService,
  SavedView,
  SavedViewsService,
} from "@repo/ui-kit-logic";
import { useDataTableCellFormat } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DataTableSavedFilters } from "@repo/ui/components/data-table/saved-views/data-table-saved-filters";
import { DataTableSavedViews } from "@repo/ui/components/data-table/saved-views/data-table-saved-views";
import type { ColumnFiltersState, RowData } from "@tanstack/react-table";
import type * as React from "react";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridRuntime, GridView } from "../../grid-runtime";
import { filterTreeOf, withFilterTree } from "../filter-builder/filter-tree-slice";
import { gridStateFromSnapshot, snapshotFromGridState } from "./saved-view-state";
import {
  DEFAULT_SAVED_FILTERS_LABELS,
  DEFAULT_SAVED_VIEWS_LABELS,
  type SavedFiltersLabels,
  type SavedFiltersLabelsOverrides,
  savedFiltersLabelsOver,
  type SavedViewsLabels,
  type SavedViewsLabelsOverrides,
  savedViewsLabelsOver,
} from "./saved-views-labels";
import { useSavedFiltersService, useSavedViewsService } from "./saved-views-services";
import type { GridFilterAndSearch } from "./use-saved-filters";

/** Whose views, and where they are kept. */
export interface SavedViewsOptions {
  /** The grid's stable id: views are kept per grid. */
  readonly gridId: string;
  /** The signed-in person, once there are users (#41). */
  readonly userId?: string | null;
  /** The views service; one over `store` (or `localStorage`) by default. */
  readonly service?: SavedViewsService;
  /** Where views are kept; `localStorage` by default. Keep it the same object between renders. */
  readonly store?: GridPreferencesStore;
  /** Whether the view the table opens with is shown after mount; `true` by default. */
  readonly applyDefault?: boolean;
  readonly labels?: SavedViewsLabelsOverrides;
}

/** Whose saved filters, and where they are kept. */
export interface SavedFiltersOptions {
  readonly gridId: string;
  readonly userId?: string | null;
  /** The saved-filters service; one over `store` (or `localStorage`) by default. */
  readonly service?: SavedFiltersService;
  readonly store?: GridPreferencesStore;
  readonly labels?: SavedFiltersLabelsOverrides;
}

/** The saved-view picker's words, in the language on screen. */
export interface SavedViewsConfig {
  readonly labels: SavedViewsLabels;
}

/** The saved-filter menu's words, in the language on screen. */
export interface SavedFiltersConfig {
  readonly labels: SavedFiltersLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly savedViews?: SavedViewsConfig;
    readonly savedFilters?: SavedFiltersConfig;
  }
}

/**
 * Shows a view: every slice it keeps is written back, the filter builder's tree with the column filters. Grouping is not
 * a slice of this grid yet, so it is not restored.
 */
function applyView(runtime: GridRuntime, view: SavedView): void {
  const next = gridStateFromSnapshot(view.snapshot, runtime.state.density);
  runtime.update("sorting", next.sorting, "user");
  runtime.update("columnFilters", next.columnFilters, "user");
  runtime.update("globalFilter", next.globalFilter, "user");
  runtime.update("columnVisibility", next.columnVisibility, "user");
  runtime.update("columnOrder", next.columnOrder, "user");
  runtime.update("columnSizing", next.columnSizing, "user");
  runtime.update("columnPinning", next.columnPinning, "user");
  runtime.update("density", next.density, "user");
}

/** The props of a saved-views or saved-filters control. */
interface ControlProps<TData extends RowData, TOptions, TLabels> {
  readonly view: GridView<TData>;
  readonly options: TOptions;
  readonly labels: TLabels;
}

/** The saved-view picker over the live grid. */
function SavedViewsControl<TData extends RowData>({
  view,
  options,
  labels,
}: ControlProps<TData, SavedViewsOptions, SavedViewsLabels>): React.JSX.Element {
  const { runtime } = view;
  const { region } = useDataTableCellFormat();
  const made = useSavedViewsService({
    gridId: options.gridId,
    userId: options.userId ?? null,
    warnings: runtime.warnings,
    ...(options.store === undefined ? {} : { store: options.store }),
  });
  const { state } = runtime;
  const { snapshot } = snapshotFromGridState({ ...state, grouping: [] });
  return (
    <DataTableSavedViews
      service={options.service ?? made}
      snapshot={snapshot}
      onApply={(saved: SavedView): void => applyView(runtime, saved)}
      applyDefault={options.applyDefault ?? true}
      locale={region.locale}
      labels={labels}
    />
  );
}

/** The filter builder's tree and the search now. */
function currentOf(runtime: GridRuntime): GridFilterAndSearch {
  return { filter: filterTreeOf(runtime.state.columnFilters), search: runtime.state.globalFilter };
}

/** Applies a saved filter: the tree entry is set (or taken out when the filter is `null`), and the search. */
function applyFilter(runtime: GridRuntime, entry: SavedFilterEntry): void {
  const { filter } = entry;
  runtime.update("columnFilters", (previous: ColumnFiltersState): ColumnFiltersState => withFilterTree(previous, filter), "user");
  runtime.update("globalFilter", entry.search, "user");
}

/** The saved-filter menu over the live grid. */
function SavedFiltersControl<TData extends RowData>({
  view,
  options,
  labels,
}: ControlProps<TData, SavedFiltersOptions, SavedFiltersLabels>): React.JSX.Element {
  const { runtime } = view;
  const { region } = useDataTableCellFormat();
  const made = useSavedFiltersService({
    gridId: options.gridId,
    userId: options.userId ?? null,
    warnings: runtime.warnings,
    ...(options.store === undefined ? {} : { store: options.store }),
  });
  return (
    <DataTableSavedFilters
      service={options.service ?? made}
      current={currentOf(runtime)}
      onApply={(entry: SavedFilterEntry): void => applyFilter(runtime, entry)}
      locale={region.locale}
      labels={labels}
    />
  );
}

/** A picker of the person's saved views: save, rename, update, duplicate, delete and the view the table opens with. */
export function savedViews(options: SavedViewsOptions): GridFeature {
  return localisedGridFeature(
    (pack): SavedViewsLabels => savedViewsLabelsOver(pack?.savedViews ?? DEFAULT_SAVED_VIEWS_LABELS, options.labels),
    (labels: SavedViewsLabels): GridFeature => ({
      id: "savedViews",
      requires: [],
      tableFeatures: {},
      config: { savedViews: { labels } },
      slots: {
        toolbarStart: (view) => <SavedViewsControl view={view} options={options} labels={labels} />,
      },
    }),
  );
}

/** A menu of the person's named filters (FIL-016): save the filter and search under a name, apply, rename, delete. */
export function savedFilters(options: SavedFiltersOptions): GridFeature {
  return localisedGridFeature(
    (pack): SavedFiltersLabels => savedFiltersLabelsOver(pack?.savedFilters ?? DEFAULT_SAVED_FILTERS_LABELS, options.labels),
    (labels: SavedFiltersLabels): GridFeature => ({
      id: "savedFilters",
      requires: [],
      tableFeatures: {},
      config: { savedFilters: { labels } },
      slots: {
        toolbarStart: (view) => <SavedFiltersControl view={view} options={options} labels={labels} />,
      },
    }),
  );
}
