// The native data table's controls over its engine: filters and their facet counts, selection and bulk actions,
// export, paging, in-place edits, reordering and the pinned / scrolling column split.
//
// **Design:** each hook owns one control (Single Responsibility) and reads the engine through the `DataTableEngine`
// interface (Interface Segregation). Every outside effect goes through a port the caller supplies (Dependency
// Inversion): the facet port counts options, the command port saves edits, the server export reads every matching row,
// and the exporter hands a file on (the share sheet is only the default). Each filter, sort, search or page change is a
// new query the engine sends; nothing here filters or sorts a row.

import type { GridQuery } from "@repo/contracts";
import {
  clearSelectionScope,
  DATA_TABLE_UTILITY_COLUMN_IDS,
  formatDataTableLabel,
  gridTransactionCommand,
  isRowInSelectionScope,
  planBulkAction,
  selectAllMatchingInScope,
  selectionScopeCount,
  setSelectionScopeRows,
  type DataTableBulkSelectionContext,
  type DataTableCellScalar,
  type DataTableExportFormat,
  type GridFacetPort,
  type GridIdGenerator,
  type ResolvedDataTableCheckboxConfig,
  type SelectionScope,
} from "@repo/ui-kit-logic";
import type { Column, RowData } from "@tanstack/react-table";
import * as React from "react";

import type { DropdownMenuItemData } from "../../components/dropdown-menu";
import type { LucideIcon } from "../../components/icon";
import type { SortableMove } from "../../components/sortable";
import { dataTableExportFileOf, parseEditedDataTableCell, type DataTableExportFile } from "../../lib/data-table";
import { dataTableFacetRequestOf } from "../../lib/data-table-query";
import { mapValue } from "../../lib/map";
import {
  SHAREABLE_FORMATS,
  cellValueOf,
  type DataTableColumn,
  type DataTableFeatures,
  type DataTableRow,
  type NativeDataTableLabels,
} from "./data-table-model";
import {
  useContentStable,
  type DataTableEngine,
  type DataTablePosition,
  type ResolvedDataTableProps,
} from "./use-data-table-engine";

/** Back to the first page (or the first cursor page), keeping the page size. */
export function firstPageOf(current: DataTablePosition): DataTablePosition {
  return { ...current, pageIndex: 0, cursor: null };
}

/** Each filter field's option counts among the matching rows, by value as text. */
export type DataTableFacetCounts = ReadonlyMap<string, ReadonlyMap<string, number>>;

/** The choice filters' values and changes, and the counts beside their options. */
export interface DataTableFilterControls {
  readonly filterValueOf: (key: string) => string | null;
  readonly handleFilterChange: (key: string, value: string | null) => void;
  /** Whether a search or a filter narrows the rows (the empty state then offers to clear them). */
  readonly isFiltered: boolean;
  readonly clearFilters: () => void;
  readonly facetCounts: DataTableFacetCounts;
}

const NO_FACETS: DataTableFacetCounts = new Map();

/** Counts each filter field's options among the rows the query matches, through the facet port; none without one. */
export function useDataTableFacets(
  facets: GridFacetPort | undefined,
  query: GridQuery,
  fields: readonly string[],
): DataTableFacetCounts {
  const [counts, setCounts] = React.useState<DataTableFacetCounts>(NO_FACETS);
  // The same object while the rows matched are the same: a new page or sort asks for no new counts.
  const request = useContentStable(dataTableFacetRequestOf(query, fields));
  React.useEffect((): (() => void) | undefined => {
    if (facets === undefined || request === null) {
      return undefined;
    }
    const controller = new AbortController();
    facets.facets(request, { signal: controller.signal }).then(
      (result): void => {
        if (controller.signal.aborted || !result.ok) {
          return;
        }
        setCounts(
          new Map(
            result.value.facets.map((facet): [string, ReadonlyMap<string, number>] => [
              facet.field,
              new Map(facet.values.map((entry): [string, number] => [String(entry.value), entry.count])),
            ]),
          ),
        );
      },
      // A count that fails leaves the options without numbers; the filter still works.
      (): void => undefined,
    );
    return (): void => {
      controller.abort();
    };
  }, [facets, request]);
  return counts;
}

/** Reads, changes and clears the filters; each change is a new query from the first page. */
export function useDataTableFilters(engine: DataTableEngine, options: ResolvedDataTableProps): DataTableFilterControls {
  const { filters, setFilters, setPosition, query } = engine;
  const { resetSearch, settledSearch } = engine.search;
  const filterFields = React.useMemo((): string[] => options.filters.map((filter): string => filter.key), [options.filters]);
  const facetCounts = useDataTableFacets(options.facets, query, filterFields);
  const filterValueOf = React.useCallback((key: string): string | null => filters.get(key) ?? null, [filters]);
  const handleFilterChange = React.useCallback(
    (key: string, value: string | null): void => {
      setFilters((current): ReadonlyMap<string, string> => {
        const next = new Map(current);
        if (value === null) {
          next.delete(key);
        } else {
          next.set(key, value);
        }
        return next;
      });
      setPosition(firstPageOf);
    },
    [setFilters, setPosition],
  );
  const clearFilters = React.useCallback((): void => {
    resetSearch();
    setFilters(new Map());
    setPosition(firstPageOf);
  }, [resetSearch, setFilters, setPosition]);
  return { filterValueOf, handleFilterChange, isFiltered: settledSearch !== "" || filters.size > 0, clearFilters, facetCounts };
}

/** The rows on show, the selection over them, and where the page sits. */
export interface DataTableRowsView {
  readonly pageRows: readonly DataTableRow[];
  /** The selection: rows picked by id, or every matching row less some. */
  readonly selection: SelectionScope;
  /** Every matching row, as the server counts them (the rows held, when it does not count). */
  readonly totalCount: number;
  readonly pageIndex: number;
  readonly pageSize: number;
  readonly pageCount: number;
  /** How many rows the selection holds. The total is always known here (the rows held when the server does not count). */
  readonly selectedCount: number;
  readonly allPageSelected: boolean;
  readonly somePageSelected: boolean;
}

/** Reads the engine's page into the counts the selection bar, the footer and export need. */
export function dataTableRowsViewOf(engine: DataTableEngine): DataTableRowsView {
  const { table, page, position } = engine;
  const { scope } = engine.selection;
  const pageRows = table.getRowModel().rows;
  const totalCount = page.total ?? pageRows.length;
  const selectedOnPage = pageRows.filter((row): boolean => isRowInSelectionScope(scope, row.id)).length;
  const allPageSelected = pageRows.length > 0 && selectedOnPage === pageRows.length;
  return {
    pageRows,
    selection: scope,
    totalCount,
    pageIndex: position.pageIndex,
    pageSize: position.pageSize,
    pageCount: Math.max(1, Math.ceil(totalCount / position.pageSize)),
    selectedCount: selectionScopeCount(scope) ?? totalCount,
    allPageSelected,
    somePageSelected: !allPageSelected && selectedOnPage > 0,
  };
}

/** A bulk action on every matching row, waiting for its count to be confirmed. */
export interface DataTablePendingBulkAction {
  readonly key: string;
  readonly label: string;
  readonly count: number | null;
  readonly destructive: boolean;
}

/** Selecting rows, a page or every matching row, and running bulk actions on the selection. */
export interface DataTableSelectionControls {
  readonly toggleRow: (row: DataTableRow, selected: boolean) => void;
  readonly togglePage: (selected: boolean) => void;
  readonly clearSelection: () => void;
  readonly selectEveryRow: () => void;
  readonly runBulkAction: (key: string) => void;
  /** The bulk action whose count waits to be confirmed, or `null`. */
  readonly pendingBulkAction: DataTablePendingBulkAction | null;
  /** Runs the confirmed bulk action, by its key. */
  readonly confirmBulkAction: (key: string) => void;
  readonly cancelBulkAction: () => void;
  /** The selected rows the table has seen: the picked ones from any page, or the page's rows in "every matching row". */
  readonly selectedRows: () => RowData[];
}

/** The rows the selection holds that the table has seen, in the order they were picked (or shown). */
export function selectedRowsOf(
  scope: SelectionScope,
  picked: ReadonlyMap<string, RowData>,
  pageRows: readonly DataTableRow[],
): RowData[] {
  if (scope.kind === "explicit") {
    const shown = new Map(pageRows.map((row): [string, RowData] => [row.id, row.original]));
    return [...scope.ids].flatMap((id): RowData[] => {
      const row = shown.get(id) ?? picked.get(id);
      return row === undefined ? [] : [row];
    });
  }
  return pageRows.filter((row): boolean => !scope.excluded.has(row.id)).map((row): RowData => row.original);
}

/**
 * The selection's handlers, on the shared `SelectionScope`: ticking rows is a list of ids (across pages), "select all"
 * is every row the query matches (excluding any ticked off after), and a bulk action on that asks for its count to be
 * confirmed before it runs (answer 56). A finished bulk action clears the selection.
 */
export function useDataTableSelection(
  engine: DataTableEngine,
  view: DataTableRowsView,
  checkbox: ResolvedDataTableCheckboxConfig<RowData, LucideIcon>,
): DataTableSelectionControls {
  const { scope, setScope } = engine.selection;
  const { pageRows, totalCount, selectedCount } = view;
  // The rows picked on pages no longer shown, so a bulk action and an export still have them.
  const picked = React.useRef<Map<string, RowData>>(new Map());
  const [pendingBulkAction, setPendingBulkAction] = React.useState<DataTablePendingBulkAction | null>(null);
  const toggleRow = React.useCallback(
    (row: DataTableRow, selected: boolean): void => {
      if (selected) {
        picked.current.set(row.id, row.original);
      }
      setScope(setSelectionScopeRows(scope, [row.id], selected));
    },
    [scope, setScope],
  );
  const togglePage = React.useCallback(
    (selected: boolean): void => {
      if (selected) {
        pageRows.forEach((row): void => {
          picked.current.set(row.id, row.original);
        });
      }
      setScope(
        setSelectionScopeRows(
          scope,
          pageRows.map((row): string => row.id),
          selected,
        ),
      );
    },
    [pageRows, scope, setScope],
  );
  const clearSelection = React.useCallback((): void => {
    picked.current.clear();
    setScope(clearSelectionScope(scope));
  }, [scope, setScope]);
  const selectEveryRow = React.useCallback((): void => {
    setScope(selectAllMatchingInScope(scope, { total: totalCount, loadedRowCount: pageRows.length }));
  }, [pageRows.length, scope, setScope, totalCount]);
  const selectedRows = React.useCallback((): RowData[] => selectedRowsOf(scope, picked.current, pageRows), [pageRows, scope]);
  const run = React.useCallback(
    (key: string): void => {
      const context: DataTableBulkSelectionContext = {
        selectAllPages: scope.kind === "all-matching",
        totalMatchingRows: selectedCount,
      };
      const rows = selectedRows();
      // Each bulk button was drawn from `bulkActions`, so its key always names exactly one of them.
      checkbox.bulkActions
        .filter((candidate): boolean => candidate.key === key)
        .forEach((action): void => {
          Promise.resolve(action.onClick(rows, context))
            .then((): void => {
              clearSelection();
            })
            // The action reports its own failure; the selection stays so it can be retried.
            .catch((): void => undefined);
        });
    },
    [checkbox.bulkActions, clearSelection, scope, selectedCount, selectedRows],
  );
  const runBulkAction = React.useCallback(
    (key: string): void => {
      const plan = planBulkAction(scope);
      const action = checkbox.bulkActions.find((candidate): boolean => candidate.key === key);
      if (plan === null || plan.confirmation === null || action === undefined) {
        run(key);
        return;
      }
      setPendingBulkAction({
        key,
        label: action.label,
        count: plan.confirmation.count,
        destructive: action.variant === "destructive",
      });
    },
    [checkbox.bulkActions, run, scope],
  );
  const confirmBulkAction = React.useCallback(
    (key: string): void => {
      setPendingBulkAction(null);
      run(key);
    },
    [run],
  );
  const cancelBulkAction = React.useCallback((): void => {
    setPendingBulkAction(null);
  }, []);
  return {
    toggleRow,
    togglePage,
    clearSelection,
    selectEveryRow,
    runBulkAction,
    pendingBulkAction,
    confirmBulkAction,
    cancelBulkAction,
    selectedRows,
  };
}

/** The formats the export menu offers: the configured ones the share sheet can carry as text. */
export function shareableFormatsOf(formats: readonly DataTableExportFormat[]): DataTableExportFormat[] {
  return formats.filter((format): boolean => SHAREABLE_FORMATS.includes(format));
}

/** The exportable column ids (never the table's own utility columns). */
export function exportColumnIdsOf(columnIds: readonly string[]): string[] {
  return columnIds.filter((id): boolean => !DATA_TABLE_UTILITY_COLUMN_IDS.some((utility): boolean => utility === id));
}

/** The export's rows as records of the columns' values, read by each column's own `value`. */
export function exportRecordsOf(
  rows: readonly RowData[],
  ids: readonly string[],
  definitions: ReadonlyMap<string, DataTableColumn<RowData>>,
): Record<string, DataTableCellScalar>[] {
  return rows.map((row): Record<string, DataTableCellScalar> =>
    Object.fromEntries(ids.map((id): [string, DataTableCellScalar] => [id, definitions.get(id)?.value(row) ?? null])),
  );
}

/** What the table says to everyone at once: a failure to load, export or save, or `null`. */
export interface DataTableNotices {
  readonly notice: string | null;
  readonly announce: (message: string) => void;
  readonly dismiss: () => void;
}

/** The notice strip's message. */
export function useDataTableNotices(): DataTableNotices {
  const [notice, setNotice] = React.useState<string | null>(null);
  const dismiss = React.useCallback((): void => {
    setNotice(null);
  }, []);
  return { notice, announce: setNotice, dismiss };
}

/**
 * Exports the ticked rows, or every matching row through the consumer's server export (the page's rows without one),
 * and hands the file to the exporter port.
 */
export function useDataTableExport(
  engine: DataTableEngine,
  selection: DataTableSelectionControls,
  checkbox: ResolvedDataTableCheckboxConfig<RowData, LucideIcon>,
  options: ResolvedDataTableProps,
  notices: DataTableNotices,
  labels: NativeDataTableLabels,
): (format: DataTableExportFormat) => void {
  const { exporter, title, serverExport } = options;
  const { columnIds, definitions, fieldOf } = engine.columns;
  const { scope } = engine.selection;
  const { query } = engine;
  const pageRows = engine.table.getRowModel().rows;
  const { announce } = notices;
  return React.useCallback(
    (format: DataTableExportFormat): void => {
      const ids = exportColumnIdsOf(checkbox.exportableColumns ?? columnIds);
      const basename = checkbox.exportFilename ?? title ?? "export";
      const fileOf = (rows: readonly RowData[]): DataTableExportFile =>
        dataTableExportFileOf(format, exportRecordsOf(rows, ids, definitions), ids, basename);
      const hand = (file: Promise<DataTableExportFile>): void => {
        file.then(
          // The exporter reports its own failure: a dismissed share sheet is not one.
          (made): void => {
            exporter(made).catch((): void => undefined);
          },
          // A file that could not be made (the server export failed) is said once.
          (): void => {
            announce(labels.exportFailed);
          },
        );
      };
      const picked = scope.kind === "explicit" && scope.ids.size > 0;
      if (picked || serverExport === undefined) {
        hand(Promise.resolve(fileOf(picked ? selection.selectedRows() : pageRows.map((row): RowData => row.original))));
        return;
      }
      const request = {
        format,
        query: { sorting: query.sorting, filter: query.filter, search: query.search },
        excludedIds: scope.kind === "all-matching" ? [...scope.excluded] : [],
        fields: ids.map(fieldOf),
        fileName: basename,
        signal: new AbortController().signal,
      };
      hand(
        serverExport(request).then((answer): DataTableExportFile => (answer.kind === "file" ? answer.file : fileOf(answer.rows))),
      );
    },
    [
      announce,
      checkbox.exportFilename,
      checkbox.exportableColumns,
      columnIds,
      definitions,
      exporter,
      fieldOf,
      labels.exportFailed,
      pageRows,
      query,
      scope,
      selection,
      serverExport,
      title,
    ],
  );
}

/** Paging: a page change, a page-size change, the page-size menu's items, and the next page of an infinite list. */
export interface DataTablePagingControls {
  readonly handlePageChange: (page: number) => void;
  readonly handlePageSize: (value: string) => void;
  readonly pageSizeItems: DropdownMenuItemData<string>[];
  /** Whether an infinite list has more rows to read. */
  readonly hasMore: boolean;
  /** Reads the next page of an infinite list, once the one before has arrived. */
  readonly loadMore: () => void;
}

/** Each page change is a new query; a new page size is saved and starts at page one. */
export function useDataTablePaging(
  engine: DataTableEngine,
  options: ResolvedDataTableProps,
  labels: NativeDataTableLabels,
): DataTablePagingControls {
  const { setPosition, persist, page, position } = engine;
  const { pageSizeOptions, paging } = options;
  const handlePageChange = React.useCallback(
    (next: number): void => {
      setPosition((current): DataTablePosition => ({ ...current, pageIndex: next - 1 }));
    },
    [setPosition],
  );
  const handlePageSize = React.useCallback(
    (value: string): void => {
      const next = Number(value);
      persist({ pageSize: next });
      setPosition({ pageIndex: 0, pageSize: next, cursor: null });
    },
    [persist, setPosition],
  );
  const pageSizeItems = React.useMemo(
    (): DropdownMenuItemData<string>[] =>
      pageSizeOptions.map((option): DropdownMenuItemData<string> => ({
        value: String(option),
        label: formatDataTableLabel(labels.pageSizeOption, { count: option }),
        kind: "radio",
        checked: option === position.pageSize,
      })),
    [labels.pageSizeOption, pageSizeOptions, position.pageSize],
  );
  const { nextCursor, status } = page;
  const hasMore = paging === "infinite" && nextCursor !== null;
  const loadMore = React.useCallback((): void => {
    if (hasMore && status === "ready") {
      setPosition((current): DataTablePosition => ({ ...current, cursor: nextCursor }));
    }
  }, [hasMore, nextCursor, setPosition, status]);
  return { handlePageChange, handlePageSize, pageSizeItems, hasMore, loadMore };
}

/** In-place editing: which columns edit, and the commit that saves a changed value. */
export interface DataTableEditingControls {
  readonly editableSet: ReadonlySet<string> | null;
  readonly handleCellCommit: (row: DataTableRow, columnId: string, text: string) => void;
}

/** A table's own command ids, when the caller gives no generator: unique for as long as the table is shown. */
export function createDataTableIds(prefix: string): GridIdGenerator {
  let count = 0;
  return {
    next: (): string => {
      count += 1;
      return `${prefix}-${String(count)}`;
    },
  };
}

/**
 * Parses each committed draft against the cell's old value; a changed value is told to `onCellEdit` and saved through
 * the command port as one `set-cells` transaction on the column's field. A refusal or a conflict is announced, and the
 * page is read again so the cell shows what the server holds.
 */
export function useDataTableEditing(
  engine: DataTableEngine,
  options: ResolvedDataTableProps,
  notices: DataTableNotices,
  labels: NativeDataTableLabels,
): DataTableEditingControls {
  const { editable, editableColumns, onCellEdit, commands } = options;
  const { columnIds, fieldOf, headers } = engine.columns;
  const { retry } = engine.page;
  const { announce } = notices;
  const [ownIds] = React.useState((): GridIdGenerator => createDataTableIds(`edit-${String(Date.now())}`));
  const ids = options.ids ?? ownIds;
  const editableSet = React.useMemo(
    (): ReadonlySet<string> | null => (editable ? new Set(editableColumns ?? columnIds) : null),
    [columnIds, editable, editableColumns],
  );
  const handleCellCommit = React.useCallback(
    (row: DataTableRow, columnId: string, text: string): void => {
      const previous = cellValueOf(row, columnId);
      const next = parseEditedDataTableCell(previous, text);
      if (next === previous) {
        return;
      }
      onCellEdit?.(row.index, columnId, next, row.original);
      if (commands === undefined) {
        return;
      }
      const failed = formatDataTableLabel(labels.cellEditFailed, { column: mapValue(headers, columnId, columnId) });
      const command = gridTransactionCommand({
        id: ids.next(),
        origin: "edit",
        commands: [{ type: "set-cells", cells: [{ rowId: row.id, columnId: fieldOf(columnId), value: next }] }],
      });
      commands.execute(command, {}).then(
        (result): void => {
          if (result.kind !== "applied") {
            announce(failed);
            retry();
          }
        },
        (): void => {
          announce(failed);
          retry();
        },
      );
    },
    [announce, commands, fieldOf, headers, ids, labels.cellEditFailed, onCellEdit, retry],
  );
  return { editableSet, handleCellCommit };
}

/** The reorder wiring a `Sortable` of rows needs. */
export interface DataTableReorderControls {
  readonly pageRowIds: string[];
  readonly ignoreOrder: () => void;
  readonly identity: (id: string) => string;
  readonly handleReorder: (order: readonly string[], move: SortableMove) => void;
}

/** A finished drag reports the move with the rows shown; the order itself is the parent's to keep. */
export function useDataTableReorder(
  pageRows: readonly DataTableRow[],
  onRowReorder: ResolvedDataTableProps["onRowReorder"],
): DataTableReorderControls {
  const pageRowIds = React.useMemo((): string[] => pageRows.map((row): string => row.id), [pageRows]);
  const ignoreOrder = React.useCallback((): void => undefined, []);
  const identity = React.useCallback((id: string): string => id, []);
  const handleReorder = React.useCallback(
    (_order: readonly string[], move: SortableMove): void => {
      onRowReorder?.(
        move.activeIndex,
        move.overIndex,
        pageRows.map((row): RowData => row.original),
      );
    },
    [onRowReorder, pageRows],
  );
  return { pageRowIds, ignoreOrder, identity, handleReorder };
}

/** The columns split for drawing: every caller column, the visible pinned ones, and the visible scrolling ones. */
export interface DataTableColumnLayout {
  readonly allColumns: Column<DataTableFeatures, RowData>[];
  readonly pinnedColumns: Column<DataTableFeatures, RowData>[];
  readonly scrollingColumns: Column<DataTableFeatures, RowData>[];
}

/** Pinned columns first, in a block that does not scroll (virtualised rows keep one block). */
export function useDataTableColumnLayout(engine: DataTableEngine, pinsColumns: boolean): DataTableColumnLayout {
  const { table, columnVisibility, columnPinning } = engine;
  const { columnIds } = engine.columns;
  return React.useMemo((): DataTableColumnLayout => {
    const all = table.getAllLeafColumns().filter((column): boolean => columnIds.includes(column.id));
    const visible = all.filter((column): boolean => columnVisibility[column.id] !== false);
    const pinnedIds = pinsColumns ? columnPinning.start : [];
    return {
      allColumns: all,
      pinnedColumns: visible.filter((column): boolean => pinnedIds.includes(column.id)),
      scrollingColumns: visible.filter((column): boolean => !pinnedIds.includes(column.id)),
    };
  }, [columnIds, columnPinning.start, columnVisibility, pinsColumns, table]);
}
