"use client";

// The grid engine (ADR-0030). It resolves the feature list once, warns about what it turned off, composes TanStack's
// `features` object, options and column defaults from the active features only, keeps the state in one store
// (ADR-0033) and hands TanStack the resolved values, builds the table, checks that row and column ids are unique, and
// runs the features' setup after mount and their cleanup on unmount. The `features` object must stay the same for a
// table's life, so a different feature list needs a new grid: `DataTable` remounts on `gridFeatureSignature`.

import {
  applyStateUpdate,
  createGridEventBus,
  createGridIntrospection,
  createGridLifecycle,
  assertUniqueGridColumnIds,
  assertUniqueGridRowIds,
  type GridCoreEvent,
  type GridEventBus,
  type GridIntrospection,
  type GridLifecycle,
  type GridLifecycleFeature,
  type GridStateChange,
  type GridWarnings,
  resolveGridFeatures,
} from "@repo/ui-kit-logic";
import {
  type Column,
  type ReactTable,
  type Row,
  type RowData,
  type Updater,
  type PaginationState,
  type RowSelectionState,
  useTable,
} from "@tanstack/react-table";
import * as React from "react";

import { GRID_COLUMN_MAX_DEPTH, isGridGroupColumnDef } from "./features/column-helpers/column-defs";
import { firstPageOf, isFirstPage } from "./features/pagination/pager-model";
import { type GridSelectionModel, selectionScopeModel } from "./features/selection/selection-model";
import {
  collectGridSlots,
  composeGridFeatureConfig,
  composeGridTableFeatures,
  composeGridTableOptions,
  type GridFeature,
  type GridInitialStateContext,
  localiseGridFeatures,
} from "./grid-feature";
import { gridInitialColumnsOf } from "./grid-initial-columns";
import type { DataGridLabels } from "./grid-labels";
import type { GridSlots } from "./grid-slots";
import {
  createInitialGridState,
  GRID_SLICE_KEYS,
  gridPaginationFrom,
  gridRowSelectionFrom,
  type GridSliceKey,
  type GridState,
  tanstackPaginationOf,
  tanstackRowSelectionOf,
} from "./grid-state";
import type {
  GridColumnDef,
  GridColumnDefaults,
  GridColumnsTransform,
  GridFeatureConfig,
  GridTableFeatures,
  GridTableOptionsPart,
} from "./grid-types";
import { type GridSlicePairs, type GridStateHandle, useGridState } from "./use-grid-state";

export type { GridColumnDef } from "./grid-types";

/** How the rows reach the grid: as they are, or already sorted, filtered and paged by a server. */
export interface GridServerMode {
  /** How many rows the server's query matches; `null` when it does not count. */
  readonly rowCount: number | null;
}

/** The options of `useGrid`. */
export interface UseGridOptions<TData extends RowData> {
  readonly data: readonly TData[];
  readonly columns: readonly GridColumnDef<TData>[];
  /** The row's stable id. Rows are addressed by id, never by position; two rows with one id throw. */
  readonly getRowId: (row: TData, index: number) => string;
  /** A row's children, for tree rows. */
  readonly getSubRows?: (row: TData) => readonly TData[] | undefined;
  /** Whether a row can open, by its id, before its children are read (a server tree's child count). */
  readonly getRowCanExpand?: (rowId: string) => boolean;
  /** The optional features, read once; a new list needs a new grid. */
  readonly features: readonly GridFeature[];
  readonly warnings: GridWarnings;
  /** The selection-scope rules; the sheet track's domain once the tracks join. */
  readonly selection?: GridSelectionModel;
  /** Where the uncontrolled slices start. */
  readonly initialState?: Partial<GridState>;
  /** The whole state, controlled; a slice left out stays with the grid. */
  readonly state?: Partial<GridState>;
  readonly onStateChange?: (next: GridState, change: GridStateChange<GridSliceKey>) => void;
  /** A controlled value and change callback per slice; a slice pair wins over `state`. */
  readonly slices?: GridSlicePairs<GridState>;
  /** Set when a server sorts, filters and pages the rows; the grid then only shows them. */
  readonly server?: GridServerMode | null;
  /**
   * The words of the language on screen (the `dataGrid` family of a `UiKitLabelsProvider`), laid over each feature's
   * English defaults and under its own `labels`; `null` or left out, the features read as they were built.
   */
  readonly labels?: DataGridLabels | null;
}

/** What a grid gives its parts and its consumer. */
export interface GridHandle<TData extends RowData> {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly features: GridIntrospection;
  readonly events: GridEventBus<GridCoreEvent>;
  readonly config: Partial<GridFeatureConfig>;
  readonly slots: readonly GridSlots[];
  readonly state: GridState;
  readonly update: GridStateHandle<GridState>["update"];
  readonly selection: GridSelectionModel;
}

/** The slices that decide which rows match and their order: a change to one of them starts the pages again. */
const QUERY_SLICES: ReadonlySet<GridSliceKey> = new Set<GridSliceKey>(["sorting", "columnFilters", "globalFilter"]);

/**
 * The first page, when a paged grid's sort order, filters or search change and it is not on it already (spec §5.2,
 * "query changes must be predictable"). It is part of the same update, so a server table's next query asks for the
 * first page straight away instead of the old page that is then cancelled.
 */
export function firstPageAfter(features: GridIntrospection, slice: GridSliceKey, next: GridState): Partial<GridState> {
  const paged = features.has("pagination") || features.has("infiniteScroll");
  if (!paged || !QUERY_SLICES.has(slice) || isFirstPage(next.pagination)) return {};
  return { pagination: firstPageOf(next.pagination) };
}

/** The parts of a grid that carry its features' words: built again when the language on screen changes. */
interface GridWordedParts<TData extends RowData> {
  readonly config: Partial<GridFeatureConfig>;
  readonly slots: readonly GridSlots[];
  readonly leading: readonly GridColumnDef<TData>[];
  readonly trailing: readonly GridColumnDef<TData>[];
  readonly transforms: readonly GridColumnsTransform[];
}

/** The active features' configuration, slots, extra columns and column transforms. */
function wordedPartsOf<TData extends RowData>(active: readonly GridFeature[]): GridWordedParts<TData> {
  const slots = collectGridSlots(active);
  return {
    config: composeGridFeatureConfig(active),
    slots,
    leading: slots.flatMap((slot: GridSlots): readonly GridColumnDef<TData>[] => slot.leadingColumns?.<TData>() ?? []),
    trailing: slots.flatMap((slot: GridSlots): readonly GridColumnDef<TData>[] => slot.trailingColumns?.<TData>() ?? []),
    transforms: active.flatMap((feature: GridFeature): readonly GridColumnsTransform[] =>
      feature.transformColumns === undefined ? [] : [feature.transformColumns],
    ),
  };
}

/** The parts of a grid made once, on its first render. */
interface GridSetup<TData extends RowData> {
  readonly tableFeatures: GridTableFeatures;
  readonly tableOptions: GridTableOptionsPart;
  /** The active features, in order, as the consumer built them. */
  readonly active: readonly GridFeature[];
  /** Their worded parts as built, in English unless the consumer's `labels` say otherwise. */
  readonly worded: GridWordedParts<TData>;
  readonly defaultColumn: GridColumnDefaults<TData>;
  readonly introspection: GridIntrospection;
  readonly events: GridEventBus<GridCoreEvent>;
  readonly lifecycle: GridLifecycle;
  /** The active features' starting slices, later features over earlier ones. */
  readonly initialState: Partial<GridState>;
  /** The active features' readers of outside state for the first state, in order. */
  readonly initialStateOf: readonly ((context: GridInitialStateContext) => Partial<GridState>)[];
}

/** Resolves the features, reports what was turned off, and prepares their parts and lifecycle. */
function createGridSetup<TData extends RowData>(features: readonly GridFeature[], warnings: GridWarnings): GridSetup<TData> {
  const resolved = resolveGridFeatures(features);
  const events = createGridEventBus<GridCoreEvent>();
  for (const warning of resolved.warnings) warnings.warn(warning);
  const lifecycle = createGridLifecycle(
    resolved.active.map((feature: GridFeature): GridLifecycleFeature => ({
      id: feature.id,
      setup: (): (() => void) | undefined => {
        const cleanup = feature.setup?.({ events, warnings });
        events.emit({ type: "feature-setup", featureId: feature.id });
        return (): void => {
          cleanup?.();
          events.emit({ type: "feature-cleanup", featureId: feature.id });
        };
      },
    })),
    warnings,
  );
  return {
    tableFeatures: composeGridTableFeatures(resolved.active.map((feature: GridFeature) => feature.tableFeatures)),
    tableOptions: composeGridTableOptions(resolved.active),
    active: resolved.active,
    worded: wordedPartsOf<TData>(resolved.active),
    defaultColumn: resolved.active.reduce<GridColumnDefaults<TData>>(
      (all: GridColumnDefaults<TData>, feature: GridFeature): GridColumnDefaults<TData> => ({
        ...all,
        ...feature.columnDefaults?.<TData>(),
      }),
      {},
    ),
    introspection: createGridIntrospection(resolved),
    events,
    lifecycle,
    initialState: resolved.active.reduce<Partial<GridState>>(
      (all: Partial<GridState>, feature: GridFeature): Partial<GridState> => ({ ...all, ...feature.initialState }),
      {},
    ),
    initialStateOf: resolved.active.flatMap((feature: GridFeature) =>
      feature.initialStateOf === undefined ? [] : [feature.initialStateOf],
    ),
  };
}

/**
 * The consumer's columns without the ones whose `meta.access` hides them, inside groups too, down to
 * `GRID_COLUMN_MAX_DEPTH` levels; a group left with no column goes as well. Presentation only, never security: the
 * server must not send what a person may not read.
 */
export function visibleByAccess<TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  depth: number = 0,
): readonly GridColumnDef<TData>[] {
  return columns.flatMap((column: GridColumnDef<TData>): readonly GridColumnDef<TData>[] => {
    if (column.meta?.access === "hidden") return [];
    if (!isGridGroupColumnDef(column) || depth >= GRID_COLUMN_MAX_DEPTH) return [column];
    const children = visibleByAccess(column.columns, depth + 1);
    return children.length === 0 ? [] : [{ ...column, columns: [...children] }];
  });
}

/** Every loaded row's id, sub-rows included, without recursion (a tree of any depth is walked with a stack). */
function loadedRowIdsOf<TData extends RowData>(
  data: readonly TData[],
  getRowId: (row: TData, index: number) => string,
  getSubRows: ((row: TData) => readonly TData[] | undefined) | undefined,
): readonly string[] {
  const ids: string[] = [];
  const stack = data.map((row: TData, index: number) => ({ row, index })).toReversed();
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    ids.push(getRowId(next.row, next.index));
    const children = getSubRows?.(next.row) ?? [];
    stack.push(...children.map((row: TData, index: number) => ({ row, index })).toReversed());
  }
  return ids;
}

/** The grid engine: a TanStack table with the active features only, its state, introspection and events. */
export function useGrid<TData extends RowData>(options: UseGridOptions<TData>): GridHandle<TData> {
  const { data, columns, getRowId, getSubRows, getRowCanExpand, features, warnings, server = null } = options;
  const selection = options.selection ?? selectionScopeModel;
  const [setup] = React.useState((): GridSetup<TData> => createGridSetup<TData>(features, warnings));
  const pack = options.labels ?? null;
  const worded = React.useMemo(
    (): GridWordedParts<TData> => (pack === null ? setup.worded : wordedPartsOf<TData>(localiseGridFeatures(setup.active, pack))),
    [setup, pack],
  );
  const [initialState] = React.useState((): GridState => {
    const base = createInitialGridState({ ...setup.initialState, ...options.initialState });
    const context: GridInitialStateContext = {
      base,
      columns: gridInitialColumnsOf(visibleByAccess(columns)),
      config: worded.config,
      warnings,
    };
    // State read from outside (the address bar) is what the person asked for, so it goes over every initialState.
    return setup.initialStateOf.reduce<GridState>(
      (all: GridState, read: (context: GridInitialStateContext) => Partial<GridState>): GridState => ({
        ...all,
        ...read(context),
      }),
      base,
    );
  });
  const handle = useGridState<GridState>({
    keys: GRID_SLICE_KEYS,
    initialState,
    ...(options.state === undefined ? {} : { state: options.state }),
    ...(options.onStateChange === undefined ? {} : { onStateChange: options.onStateChange }),
    ...(options.slices === undefined ? {} : { slices: options.slices }),
    follow: (slice: GridSliceKey, next: GridState): Partial<GridState> => firstPageAfter(setup.introspection, slice, next),
  });
  const { state, update } = handle;

  const { collapsedColumnGroups } = state;
  const allColumns = React.useMemo((): GridColumnDef<TData>[] => {
    const shown = worded.transforms.reduce<readonly GridColumnDef<TData>[]>(
      (all: readonly GridColumnDef<TData>[], transform: GridColumnsTransform): readonly GridColumnDef<TData>[] =>
        transform<TData>(all, collapsedColumnGroups),
      visibleByAccess(columns),
    );
    return [...worded.leading, ...shown, ...worded.trailing];
  }, [worded, columns, collapsedColumnGroups]);
  const loadedIds = loadedRowIdsOf(data, getRowId, getSubRows);

  const table = useTable<GridTableFeatures, TData>({
    // Rows are kept by id (`getRowId`), so an open detail panel or sub-row group belongs to its row's id: new rows
    // with the same ids (an edit) keep it open, and a row that is gone simply no longer shows it. TanStack's default
    // would close every one whenever the data array changes.
    autoResetExpanded: false,
    ...setup.tableOptions,
    features: setup.tableFeatures,
    data,
    columns: allColumns,
    defaultColumn: setup.defaultColumn,
    getRowId: (row: TData, index: number): string => getRowId(row, index),
    ...(getSubRows === undefined ? {} : { getSubRows: (row: TData): TData[] | undefined => getSubRows(row)?.slice() }),
    ...(getRowCanExpand === undefined
      ? {}
      : { getRowCanExpand: (row: Row<GridTableFeatures, TData>): boolean => getRowCanExpand(row.id) }),
    manualSorting: server !== null,
    manualFiltering: server !== null,
    manualPagination: server !== null,
    ...(server === null || server.rowCount === null ? {} : { rowCount: server.rowCount }),
    state: {
      sorting: state.sorting,
      columnFilters: state.columnFilters,
      globalFilter: state.globalFilter,
      pagination: tanstackPaginationOf(state.pagination),
      columnVisibility: state.columnVisibility,
      columnOrder: state.columnOrder,
      columnSizing: state.columnSizing,
      columnPinning: state.columnPinning,
      rowPinning: state.rowPinning,
      expanded: state.expanded,
      rowSelection: tanstackRowSelectionOf(selection, state.rowSelection, loadedIds),
    },
    onSortingChange: (updater) => update("sorting", updater, "user"),
    onColumnFiltersChange: (updater) => update("columnFilters", updater, "user"),
    onGlobalFilterChange: (updater) => update("globalFilter", updater, "user"),
    onPaginationChange: (updater: Updater<PaginationState>): void =>
      update(
        "pagination",
        (previous) => gridPaginationFrom(previous, applyStateUpdate(updater, tanstackPaginationOf(previous))),
        "user",
      ),
    onColumnVisibilityChange: (updater) => update("columnVisibility", updater, "user"),
    onColumnOrderChange: (updater) => update("columnOrder", updater, "user"),
    onColumnSizingChange: (updater) => update("columnSizing", updater, "user"),
    onColumnPinningChange: (updater) => update("columnPinning", updater, "user"),
    onRowPinningChange: (updater) => update("rowPinning", updater, "user"),
    onExpandedChange: (updater) => update("expanded", updater, "user"),
    onRowSelectionChange: (updater: Updater<RowSelectionState>): void =>
      update(
        "rowSelection",
        (previous) =>
          gridRowSelectionFrom(
            selection,
            previous,
            loadedIds,
            applyStateUpdate(updater, tanstackRowSelectionOf(selection, previous, loadedIds)),
          ),
        "user",
      ),
  });

  assertUniqueGridColumnIds(table.getAllLeafColumns().map((column: Column<GridTableFeatures, TData>): string => column.id));
  assertUniqueGridRowIds(table.getCoreRowModel().flatRows.map((row: Row<GridTableFeatures, TData>): string => row.id));

  const { lifecycle } = setup;
  React.useEffect((): (() => void) => {
    lifecycle.mount();
    return (): void => lifecycle.unmount();
  }, [lifecycle]);

  return {
    table,
    features: setup.introspection,
    events: setup.events,
    config: worded.config,
    slots: worded.slots,
    state,
    update,
    selection,
  };
}
