// The native data table's controller: composes the engine and every control into the one view the component draws,
// and says what each load, export and save came to, to screen readers too.
//
// **Design:** a Facade over the engine and control hooks (Single Responsibility for each hook, one entry point for
// the component). The component stays a thin view; this hook owns the wiring between state and the chrome, so a new
// control is a new hook composed here, not an edit inside the view (Open/Closed).

import {
  formatDataTableLabel,
  resolveDataTableCheckboxConfig,
  type DataTableExportFormat,
  type ResolvedDataTableCheckboxConfig,
} from "@repo/ui-kit-logic";
import type { RowData } from "@tanstack/react-table";
import Trash2Icon from "lucide-react-native/icons/trash-2";
import * as React from "react";
import { AccessibilityInfo } from "react-native";

import type { LucideIcon } from "../../components/icon";
import { DEFAULT_DATA_TABLE_LABELS } from "../../lib/data-table";
import type { DataTableHeaderContext, DataTableRowContext } from "./data-table-body";
import type { DataTableProps, NativeDataTableLabels } from "./data-table-model";
import {
  dataTableRowsViewOf,
  shareableFormatsOf,
  useDataTableColumnLayout,
  useDataTableEditing,
  useDataTableExport,
  useDataTableFilters,
  useDataTableNotices,
  useDataTablePaging,
  useDataTableReorder,
  useDataTableSelection,
  type DataTableColumnLayout,
  type DataTableFilterControls,
  type DataTableNotices,
  type DataTablePagingControls,
  type DataTableReorderControls,
  type DataTableRowsView,
  type DataTableSelectionControls,
} from "./use-data-table-controls";
import {
  resolveDataTableProps,
  useDataTableEngine,
  type DataTableEngine,
  type ResolvedDataTableProps,
} from "./use-data-table-engine";

/** Everything the table component draws, wired. */
export interface DataTableView {
  readonly options: ResolvedDataTableProps;
  readonly labels: NativeDataTableLabels;
  readonly engine: DataTableEngine;
  readonly checkbox: ResolvedDataTableCheckboxConfig<RowData, LucideIcon>;
  readonly rows: DataTableRowsView;
  readonly filters: DataTableFilterControls;
  readonly selection: DataTableSelectionControls;
  readonly paging: DataTablePagingControls;
  readonly reorder: DataTableReorderControls;
  readonly layout: DataTableColumnLayout;
  readonly exportFormats: DataTableExportFormat[];
  readonly handleExport: (format: DataTableExportFormat) => void;
  readonly notices: DataTableNotices;
  readonly rowContext: DataTableRowContext;
  readonly headerContext: DataTableHeaderContext;
}

/** The labels: the defaults with the caller's overrides on top. */
function useLabels(overrides: Partial<NativeDataTableLabels> | undefined): NativeDataTableLabels {
  return React.useMemo((): NativeDataTableLabels => ({ ...DEFAULT_DATA_TABLE_LABELS, ...overrides }), [overrides]);
}

/**
 * Tells screen readers how each load ended, once: how many rows match when a page arrives after a wait, or that it
 * failed. A page the cache already held is shown without a word, as it needs no wait.
 */
export function useLoadAnnouncements(engine: DataTableEngine, totalCount: number, labels: NativeDataTableLabels): void {
  const { status, error } = engine.page;
  const [waited, setWaited] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState<{ readonly count: number; readonly message: string } | null>(null);
  const waiting = status === "loading" || status === "refreshing";
  // Adjusted during render, as React does for state derived from props: a wait, then its end, then the words.
  if (waiting && !waited) {
    setWaited(true);
  }
  if (!waiting && waited) {
    setWaited(false);
    const failure = error === null || error === "" ? labels.loadFailed : error;
    setAnnouncement((previous): { readonly count: number; readonly message: string } => ({
      count: (previous?.count ?? 0) + 1,
      message: status === "error" ? failure : formatDataTableLabel(labels.showingPageCount, { count: totalCount }),
    }));
  }
  React.useEffect((): void => {
    if (announcement !== null) {
      AccessibilityInfo.announceForAccessibility(announcement.message);
    }
  }, [announcement]);
}

/** The shared row settings, one memoised value so unchanged rows keep their memo. */
function useRowContext(
  view: Omit<
    DataTableView,
    "rowContext" | "headerContext" | "layout" | "exportFormats" | "handleExport" | "reorder" | "paging" | "filters" | "notices"
  >,
  editing: ReturnType<typeof useDataTableEditing>,
): DataTableRowContext {
  const { definitions } = view.engine.columns;
  const { selection } = view.rows;
  const { toggleRow } = view.selection;
  const { actions, onRowPress, columns } = view.options;
  const { editableSet, handleCellCommit } = editing;
  const selectable = view.checkbox.enableBulkSelection;
  const firstColumnId = columns.at(0)?.id;
  const { labels } = view;
  return React.useMemo(
    (): DataTableRowContext => ({
      definitions,
      selectable,
      selection,
      toggleRow,
      actions,
      firstColumnId,
      editableSet,
      handleCellCommit,
      onRowPress,
      labels,
    }),
    [actions, definitions, editableSet, firstColumnId, handleCellCommit, labels, onRowPress, selectable, selection, toggleRow],
  );
}

/**
 * The table's controller: defaults, engine, rows, filters, selection, export, paging, editing, reordering and the
 * column split, wired into one `DataTableView`.
 *
 * Use it only inside `DataTable`; the view's parts are what the internal body and chrome components take.
 */
export function useDataTable(props: DataTableProps<RowData>): DataTableView {
  const options = resolveDataTableProps(props);
  const labels = useLabels(options.labels);
  const { checkbox: checkboxProp } = options;
  const checkbox = React.useMemo(
    () => resolveDataTableCheckboxConfig<RowData, LucideIcon>({ checkbox: checkboxProp, labels, deleteSelectedIcon: Trash2Icon }),
    [checkboxProp, labels],
  );
  const engine = useDataTableEngine(options);
  const rows = dataTableRowsViewOf(engine);
  const notices = useDataTableNotices();
  useLoadAnnouncements(engine, rows.totalCount, labels);
  const filters = useDataTableFilters(engine, options);
  const selection = useDataTableSelection(engine, rows, checkbox);
  const handleExport = useDataTableExport(engine, selection, checkbox, options, notices, labels);
  const paging = useDataTablePaging(engine, options, labels);
  const editing = useDataTableEditing(engine, options, notices, labels);
  const reorder = useDataTableReorder(rows.pageRows, options.onRowReorder);
  const layout = useDataTableColumnLayout(engine, options.enableColumnPinning && !options.virtualizeRows);
  const exportFormats = React.useMemo(
    (): DataTableExportFormat[] => shareableFormatsOf(checkbox.exportFormats),
    [checkbox.exportFormats],
  );
  const rowContext = useRowContext({ options, labels, engine, checkbox, rows, selection }, editing);
  const headerContext: DataTableHeaderContext = {
    selectable: checkbox.enableBulkSelection,
    allPageSelected: rows.allPageSelected,
    somePageSelected: rows.somePageSelected,
    togglePage: selection.togglePage,
    headers: engine.columns.headers,
    definitions: engine.columns.definitions,
    sortCycle: options.sortCycle,
    hasActions: options.actions.length > 0,
    labels,
  };
  return {
    options,
    labels,
    engine,
    checkbox,
    rows,
    filters,
    selection,
    paging,
    reorder,
    layout,
    exportFormats,
    handleExport,
    notices,
    rowContext,
    headerContext,
  };
}
