// The native data table's engine: defaulted props, saved preferences, the settled search, the query the state asks
// the server for, the page that answers it, the selection over it, and the TanStack table that holds the header's sort
// and the visible and pinned columns.
//
// **Design:** one hook per concern (Single Responsibility), composed by `useDataTableEngine` (composition over a god
// function). The engine depends on ports only (Dependency Inversion): `GridQueryPort` for the rows, the
// `DataTableStorageAdapter` for preferences. It computes no row: sorting, filtering, search, paging and counting are
// the server's (#51), so there is one implementation of their meaning. `resolveDataTableProps` is pure, so every
// default is tested without rendering.

import type { GridQuery } from "@repo/contracts";
import {
  createSelectionScope,
  parseDataTablePersistedPrefs,
  reconcileDataTablePrefs,
  reconcileSelectionScope,
  type DataTableColumnPinning,
  type DataTableColumnVisibility,
  type DataTableCellScalar,
  type DataTablePersistedPrefsPatch,
  type SelectionScope,
} from "@repo/ui-kit-logic";
import {
  functionalUpdate,
  useTable,
  type ColumnDef,
  type ReactTable,
  type RowData,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import * as React from "react";

import { dataTableMatchKeyOf, dataTableQueryOf } from "../../lib/data-table-query";
import { useGridSource, type GridSourceResult } from "../../lib/grid-source";
import {
  DEFAULT_PAGE_SIZE,
  DEFAULT_PAGE_SIZE_OPTIONS,
  DEFAULT_SEARCH_DEBOUNCE_MS,
  DEFAULT_SKELETON_ROWS,
  NO_ACTIONS,
  NO_FILTERS,
  NO_PINNING,
  NO_SORTING,
  dataTableFeatures,
  shareExport,
  type DataTableColumn,
  type DataTableFeatures,
  type DataTableProps,
} from "./data-table-model";

/** The props `resolveDataTableProps` fills a default for. */
type DefaultedProp =
  | "filters"
  | "actions"
  | "searchable"
  | "pageSize"
  | "pageSizeOptions"
  | "paging"
  | "initialSorting"
  | "exporter"
  | "enableColumnVisibility"
  | "enableColumnPinning"
  | "editable"
  | "draggable"
  | "searchDebounceMs"
  | "virtualizeRows"
  | "skeletonRows"
  | "sortCycle";

/** The table's props with every documented default filled in. */
export type ResolvedDataTableProps = Omit<DataTableProps<RowData>, DefaultedProp> & {
  readonly [Key in DefaultedProp]-?: Exclude<DataTableProps<RowData>[Key], undefined>;
};

/** The TanStack table instance a native data table drives. */
export type DataTableInstance = ReactTable<DataTableFeatures, RowData>;

/**
 * Fills each optional prop's documented default (no filters or actions, no search field, 10 rows a page, numbered
 * pages, the server's own order, the share-sheet exporter, every switch off, a 300 ms search debounce, five skeleton
 * rows, the `asc-desc` sort cycle).
 *
 * Use it once at the top of the table, so the hooks below read plain values.
 */
export function resolveDataTableProps(props: DataTableProps<RowData>): ResolvedDataTableProps {
  return {
    ...props,
    filters: props.filters ?? NO_FILTERS,
    actions: props.actions ?? NO_ACTIONS,
    searchable: props.searchable ?? false,
    pageSize: props.pageSize ?? DEFAULT_PAGE_SIZE,
    pageSizeOptions: props.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS,
    paging: props.paging ?? "pages",
    initialSorting: props.initialSorting ?? NO_SORTING,
    exporter: props.exporter ?? shareExport,
    enableColumnVisibility: props.enableColumnVisibility ?? false,
    enableColumnPinning: props.enableColumnPinning ?? false,
    editable: props.editable ?? false,
    draggable: props.draggable ?? false,
    searchDebounceMs: props.searchDebounceMs ?? DEFAULT_SEARCH_DEBOUNCE_MS,
    virtualizeRows: props.virtualizeRows ?? false,
    skeletonRows: props.skeletonRows ?? DEFAULT_SKELETON_ROWS,
    sortCycle: props.sortCycle ?? "asc-desc",
  };
}

/** The caller's columns, read four ways: ids in order, definitions and headers by id, and TanStack column defs. */
export interface DataTableColumnModel {
  readonly columnIds: readonly string[];
  readonly definitions: ReadonlyMap<string, DataTableColumn<RowData>>;
  readonly headers: ReadonlyMap<string, string>;
  readonly tableColumns: ColumnDef<DataTableFeatures, RowData>[];
  /** The server's field of a column (its `field`, else its id). */
  readonly fieldOf: (columnId: string) => string;
}

/** Reads the caller's columns into the shapes the table needs, once per columns array. */
export function useDataTableColumns(columns: readonly DataTableColumn<RowData>[]): DataTableColumnModel {
  return React.useMemo((): DataTableColumnModel => {
    const definitions = new Map(columns.map((column): [string, DataTableColumn<RowData>] => [column.id, column]));
    return {
      columnIds: columns.map((column): string => column.id),
      definitions,
      headers: new Map(columns.map((column): [string, string] => [column.id, column.header])),
      tableColumns: columns.map((column): ColumnDef<DataTableFeatures, RowData> => ({
        id: column.id,
        header: column.header,
        accessorFn: (row: RowData): DataTableCellScalar => column.value(row),
        enableSorting: column.enableSorting ?? true,
        enableHiding: column.enableHiding ?? true,
        enablePinning: column.enablePinning ?? true,
      })),
      fieldOf: (columnId: string): string => definitions.get(columnId)?.field ?? columnId,
    };
  }, [columns]);
}

/** The search field's text and the search it has settled into. */
export interface DataTableSearch {
  readonly searchText: string;
  readonly setSearchText: (text: string) => void;
  /** What the server is asked to search for: the text once typing has paused `searchDebounceMs`. */
  readonly settledSearch: string;
  /** Empties the field and the settled search at once. */
  readonly resetSearch: () => void;
}

/** The search: it settles for `searchDebounceMs` before it is sent (at once without a debounce). */
export function useDataTableSearch(searchDebounceMs: number): DataTableSearch {
  const [searchText, setSearchText] = React.useState("");
  const [settledSearch, setSettledSearch] = React.useState("");
  React.useEffect((): (() => void) => {
    if (searchDebounceMs <= 0) {
      return (): void => undefined;
    }
    const timer = setTimeout((): void => {
      setSettledSearch(searchText);
    }, searchDebounceMs);
    return (): void => {
      clearTimeout(timer);
    };
  }, [searchDebounceMs, searchText]);
  const resetSearch = React.useCallback((): void => {
    setSearchText("");
    setSettledSearch("");
  }, []);
  return { searchText, setSearchText, settledSearch: searchDebounceMs <= 0 ? searchText : settledSearch, resetSearch };
}

interface DataTablePrefs {
  readonly initialPrefs: ReturnType<typeof reconcileDataTablePrefs>;
  /** Writes a change through the storage port, when the table has a `persistKey` and `storage`. */
  readonly persist: (patch: DataTablePersistedPrefsPatch) => void;
}

/** Saved preferences: read once and checked against the live columns; written back one patch at a time. */
function useDataTablePrefs(options: ResolvedDataTableProps, columnIds: readonly string[]): DataTablePrefs {
  const { persistKey, storage, pageSizeOptions, pageSize, initialSorting } = options;
  const [initialPrefs] = React.useState(() => {
    const saved = persistKey === undefined || storage === undefined ? null : storage.read(persistKey);
    const prefs = saved === null ? null : parseDataTablePersistedPrefs(JSON.stringify(saved));
    const reconciled = reconcileDataTablePrefs({
      prefs,
      columnIds: [...columnIds],
      pageSizeOptions,
      defaultPageSize: pageSize,
      isServerMode: false,
    });
    return reconciled.sorting.length === 0 ? { ...reconciled, sorting: [...initialSorting] } : reconciled;
  });
  const persist = React.useCallback(
    (patch: DataTablePersistedPrefsPatch): void => {
      if (persistKey !== undefined && storage !== undefined) {
        storage.write(persistKey, patch);
      }
    },
    [persistKey, storage],
  );
  return { initialPrefs, persist };
}

/** A state setter that also writes each new value to the saved preferences. */
function usePersistedSetter<TValue>(
  set: React.Dispatch<React.SetStateAction<TValue>>,
  save: (next: TValue) => void,
): (updater: Updater<TValue>) => void {
  return React.useCallback(
    (updater: Updater<TValue>): void => {
      set((current): TValue => {
        const next = functionalUpdate(updater, current);
        save(next);
        return next;
      });
    },
    [save, set],
  );
}

/** Where the page stands: a page index for numbered pages, a cursor for an infinite list. */
export interface DataTablePosition {
  readonly pageIndex: number;
  readonly pageSize: number;
  readonly cursor: string | null;
}

/** The selection: the caller's when it controls it, else the table's own, reset when the rows matched change. */
export interface DataTableSelectionState {
  readonly scope: SelectionScope;
  readonly setScope: (next: SelectionScope) => void;
}

/**
 * The selection scope, tied to `matchKey`: a new filter or search starts an empty one (and tells the caller), the same
 * one keeps it, with the server's fresh total for "every matching row".
 */
export function useDataTableSelectionScope(
  options: ResolvedDataTableProps,
  matchKey: string,
  total: number | null,
): DataTableSelectionState {
  const { selection, onSelectionChange } = options;
  const [own, setOwn] = React.useState<SelectionScope>(() => createSelectionScope(matchKey));
  const current = selection ?? own;
  const { scope, reset } = reconcileSelectionScope(current, matchKey, total ?? undefined);
  const setScope = React.useCallback(
    (next: SelectionScope): void => {
      setOwn(next);
      onSelectionChange?.(next);
    },
    [onSelectionChange],
  );
  // Told once per new set of matching rows, so a caller that keeps its own scope is never asked twice.
  const reported = React.useRef<string | null>(null);
  React.useEffect((): void => {
    if (reset && reported.current !== matchKey) {
      reported.current = matchKey;
      setScope(scope);
    }
  }, [matchKey, reset, scope, setScope]);
  return { scope, setScope };
}

/** Everything the table's controls read and change, beside the TanStack instance. */
export interface DataTableEngine {
  readonly table: DataTableInstance;
  readonly columns: DataTableColumnModel;
  readonly search: DataTableSearch;
  /** The choice filters' picked values, by field. */
  readonly filters: ReadonlyMap<string, string>;
  readonly setFilters: React.Dispatch<React.SetStateAction<ReadonlyMap<string, string>>>;
  readonly position: DataTablePosition;
  readonly setPosition: React.Dispatch<React.SetStateAction<DataTablePosition>>;
  /** The query the state asks for, the same object while its content is. */
  readonly query: GridQuery;
  readonly page: GridSourceResult<RowData>;
  readonly selection: DataTableSelectionState;
  readonly columnVisibility: DataTableColumnVisibility;
  readonly columnPinning: DataTableColumnPinning;
  readonly persist: (patch: DataTablePersistedPrefsPatch) => void;
}

/** `value`, kept the same object while its JSON is the same (adjusted during render, as for state from props). */
export function useContentStable<TValue>(value: TValue): TValue {
  const key = JSON.stringify(value);
  const [held, setHeld] = React.useState({ key, value });
  if (held.key !== key) {
    setHeld({ key, value });
    return value;
  }
  return held.value;
}

/**
 * Tells `onQueryChange` each new query, after the render that made it. The callback is held in a ref, so an inline
 * function does not tell the same query again; `query` is content-stable, so only a change of content re-fires.
 */
function useQueryReport(query: GridQuery, onQueryChange: ((query: GridQuery) => void) | undefined): void {
  const report = React.useRef(onQueryChange);
  React.useEffect((): void => {
    report.current = onQueryChange;
  }, [onQueryChange]);
  React.useEffect((): void => {
    report.current?.(query);
  }, [query]);
}

/** The sort's change handler: back to the first page, the sort saved. */
function useSortingChange(
  setSorting: React.Dispatch<React.SetStateAction<SortingState>>,
  setPosition: React.Dispatch<React.SetStateAction<DataTablePosition>>,
  persist: (patch: DataTablePersistedPrefsPatch) => void,
): (updater: Updater<SortingState>) => void {
  return React.useCallback(
    (updater: Updater<SortingState>): void => {
      setSorting((current): SortingState => {
        const next = functionalUpdate(updater, current);
        persist({ sorting: next });
        return next;
      });
      setPosition((current): DataTablePosition => ({ ...current, pageIndex: 0, cursor: null }));
    },
    [persist, setPosition, setSorting],
  );
}

/**
 * The table's engine: its preferences, search, filters, page position and sort make one `GridQuery`; the source
 * answers it; the TanStack instance holds the page's rows, the header's sort and the visible and pinned columns.
 */
export function useDataTableEngine(options: ResolvedDataTableProps): DataTableEngine {
  const columns = useDataTableColumns(options.columns);
  const search = useDataTableSearch(options.searchDebounceMs);
  const { initialPrefs, persist } = useDataTablePrefs(options, columns.columnIds);
  const [sorting, setSorting] = React.useState<SortingState>(initialPrefs.sorting);
  const [filters, setFilters] = React.useState<ReadonlyMap<string, string>>(() => new Map());
  const [position, setPosition] = React.useState<DataTablePosition>({
    pageIndex: 0,
    pageSize: initialPrefs.pageSize,
    cursor: null,
  });
  const [columnVisibility, setColumnVisibility] = React.useState<DataTableColumnVisibility>(initialPrefs.columnVisibility);
  const [columnPinning, setColumnPinning] = React.useState<DataTableColumnPinning>(
    options.enableColumnPinning ? initialPrefs.columnPinning : NO_PINNING,
  );
  const saveVisibility = React.useCallback(
    (next: DataTableColumnVisibility): void => {
      persist({ columnVisibility: next });
    },
    [persist],
  );
  const savePinning = React.useCallback(
    (next: DataTableColumnPinning): void => {
      persist({ columnPinning: next });
    },
    [persist],
  );
  const handleVisibilityChange = usePersistedSetter(setColumnVisibility, saveVisibility);
  const handlePinningChange = usePersistedSetter(setColumnPinning, savePinning);
  const handleSortingChange = useSortingChange(setSorting, setPosition, persist);
  // A new search, or a new filter of the caller's, is a new set of rows: back to its first page (adjusted during
  // render, as for state from props).
  const baseFilter = options.filter ?? null;
  const askedFor = JSON.stringify([search.settledSearch, baseFilter]);
  const [searchedFor, setSearchedFor] = React.useState(askedFor);
  if (searchedFor !== askedFor) {
    setSearchedFor(askedFor);
    setPosition((current): DataTablePosition => ({ ...current, pageIndex: 0, cursor: null }));
  }
  const query = useContentStable(
    dataTableQueryOf(
      {
        sorting,
        filters,
        baseFilter,
        search: options.searchable ? search.settledSearch : "",
        paging: options.paging,
        pageIndex: position.pageIndex,
        pageSize: position.pageSize,
        cursor: position.cursor,
      },
      columns.fieldOf,
    ),
  );
  useQueryReport(query, options.onQueryChange);
  const page = useGridSource(options.source, query, { accumulate: options.paging === "infinite" });
  const selection = useDataTableSelectionScope(options, dataTableMatchKeyOf(query), page.total);
  const { getRowId: readRowId } = options;
  const getRowId = React.useCallback((row: RowData): string => readRowId(row), [readRowId]);
  const rows = React.useMemo((): RowData[] => [...page.rows], [page.rows]);
  const table = useTable({
    features: dataTableFeatures,
    data: rows,
    columns: columns.tableColumns,
    getRowId,
    state: { sorting, columnVisibility, columnPinning },
    onSortingChange: handleSortingChange,
    onColumnVisibilityChange: handleVisibilityChange,
    onColumnPinningChange: handlePinningChange,
    enableColumnPinning: options.enableColumnPinning,
    manualSorting: true,
  });
  return {
    table,
    columns,
    search,
    filters,
    setFilters,
    position,
    setPosition,
    query,
    page,
    selection,
    columnVisibility,
    columnPinning,
    persist,
  };
}
