// The saved-views and saved-filters features (#51, FIL-016, spec §5.13, answer 36): a picker of the person's views
// and a menu of their named filters, at the start of the toolbar. A view keeps the grid's sorting, filters, search,
// column layout and density, read from the state slices and written back to them with `runtime.update`, so it works
// whichever feature owns a slice. A saved filter keeps the filter builder's tree (one `columnFilters` entry) and the
// search. Both keep their data in `localStorage` per grid and person unless the consumer passes a store or a service.

import { GridFilterGroupSchema } from "@repo/contracts";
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
import type { ColumnFilter, RowData } from "@tanstack/react-table";
import type * as React from "react";

import type { GridFeature } from "../../grid-feature";
import type { GridRuntime, GridView } from "../../grid-runtime";
import { gridStateFromSnapshot, snapshotFromGridState } from "./saved-view-state";
import type { SavedFiltersLabelsOverrides, SavedViewsLabelsOverrides } from "./saved-views-labels";
import { useSavedFiltersService, useSavedViewsService } from "./saved-views-services";
import type { GridFilterAndSearch } from "./use-saved-filters";

// TODO(wiring): use filter-tree-slice helpers
/** The column-filter id the filter builder keeps its tree under. */
const FILTER_TREE_ID = "__filter";

/** Whether a column filter is the filter builder's tree. */
function isTreeEntry(filter: ColumnFilter): boolean {
  return filter.id === FILTER_TREE_ID;
}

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

/**
 * Shows a view: every slice it keeps is written back. Grouping is not a slice of this grid yet, so it is not restored.
 * A view does not keep the filter builder's tree (saved filters do, see `columnFiltersOfView`), so the tree shown stays.
 */
function applyView(runtime: GridRuntime, view: SavedView): void {
  const next = gridStateFromSnapshot(view.snapshot, runtime.state.density);
  runtime.update("sorting", next.sorting, "user");
  runtime.update(
    "columnFilters",
    (previous: readonly ColumnFilter[]): ColumnFilter[] => [
      ...columnFiltersOfView(next.columnFilters),
      ...previous.filter(isTreeEntry),
    ],
    "user",
  );
  runtime.update("globalFilter", next.globalFilter, "user");
  runtime.update("columnVisibility", next.columnVisibility, "user");
  runtime.update("columnOrder", next.columnOrder, "user");
  runtime.update("columnSizing", next.columnSizing, "user");
  runtime.update("columnPinning", next.columnPinning, "user");
  runtime.update("density", next.density, "user");
}

/**
 * The column filters a view keeps: all but the filter builder's tree. A tree nests deeper than the preferences document
 * may (its JSON depth limit counts the whole document), and a document past it is discarded on reading with every view
 * in it; until that limit counts each value on its own, the tree is kept by saved filters only.
 */
function columnFiltersOfView(columnFilters: readonly ColumnFilter[]): ColumnFilter[] {
  return columnFilters.filter((filter: ColumnFilter): boolean => !isTreeEntry(filter));
}

/** The props of a saved-views or saved-filters control. */
interface ControlProps<TData extends RowData, TOptions> {
  readonly view: GridView<TData>;
  readonly options: TOptions;
}

/** The saved-view picker over the live grid. */
function SavedViewsControl<TData extends RowData>({ view, options }: ControlProps<TData, SavedViewsOptions>): React.JSX.Element {
  const { runtime } = view;
  const { region } = useDataTableCellFormat();
  const made = useSavedViewsService({
    gridId: options.gridId,
    userId: options.userId ?? null,
    warnings: runtime.warnings,
    ...(options.store === undefined ? {} : { store: options.store }),
  });
  const { state } = runtime;
  const { snapshot } = snapshotFromGridState({ ...state, columnFilters: columnFiltersOfView(state.columnFilters), grouping: [] });
  return (
    <DataTableSavedViews
      service={options.service ?? made}
      snapshot={snapshot}
      onApply={(saved: SavedView): void => applyView(runtime, saved)}
      applyDefault={options.applyDefault ?? true}
      locale={region.locale}
      {...(options.labels === undefined ? {} : { labels: options.labels })}
    />
  );
}

/** The filter builder's tree and the search now. */
function currentOf(runtime: GridRuntime): GridFilterAndSearch {
  const parsed = GridFilterGroupSchema.safeParse(runtime.state.columnFilters.find(isTreeEntry)?.value);
  return { filter: parsed.success ? parsed.data : null, search: runtime.state.globalFilter };
}

/** Applies a saved filter: the tree entry is set (or taken out when the filter is `null`), and the search. */
function applyFilter(runtime: GridRuntime, entry: SavedFilterEntry): void {
  const { filter } = entry;
  runtime.update(
    "columnFilters",
    (previous: readonly ColumnFilter[]): ColumnFilter[] => [
      ...previous.filter((column: ColumnFilter): boolean => !isTreeEntry(column)),
      ...(filter === null ? [] : [{ id: FILTER_TREE_ID, value: filter }]),
    ],
    "user",
  );
  runtime.update("globalFilter", entry.search, "user");
}

/** The saved-filter menu over the live grid. */
function SavedFiltersControl<TData extends RowData>({
  view,
  options,
}: ControlProps<TData, SavedFiltersOptions>): React.JSX.Element {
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
      {...(options.labels === undefined ? {} : { labels: options.labels })}
    />
  );
}

/** A picker of the person's saved views: save, rename, update, duplicate, delete and the view the table opens with. */
export function savedViews(options: SavedViewsOptions): GridFeature {
  return {
    id: "savedViews",
    requires: [],
    tableFeatures: {},
    slots: {
      toolbarStart: (view) => <SavedViewsControl view={view} options={options} />,
    },
  };
}

/** A menu of the person's named filters (FIL-016): save the filter and search under a name, apply, rename, delete. */
export function savedFilters(options: SavedFiltersOptions): GridFeature {
  return {
    id: "savedFilters",
    requires: [],
    tableFeatures: {},
    slots: {
      toolbarStart: (view) => <SavedFiltersControl view={view} options={options} />,
    },
  };
}
