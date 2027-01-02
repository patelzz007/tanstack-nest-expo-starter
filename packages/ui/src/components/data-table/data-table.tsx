"use client";
"use no memo";
// ADR-0037: this module reads TanStack's builder methods during render, so the React Compiler must not cache them.

// The DataTable (#51, ADR-0031): a records table on the grid engine. With no `features` it is a plain, accessible
// table: a header row and one row per record, addressed by `getRowId`. Each capability arrives as a feature the
// consumer lists, and only listed features are registered with TanStack Table. A different list remounts the table,
// because TanStack's `features` object must stay the same for a table's life.
//
// State (ADR-0033): every slice can be controlled on its own (`sorting` with `onSortingChange`, …) or all at once
// (`state` with `onStateChange`); what nobody controls starts from `initialState` and lives in the grid's one store.
// Rows come from `source`, a `GridQueryPort`: the server sorts, filters, searches and pages them, and the grid only
// shows the page it gets back (#51, round 2: nothing is queried in the browser). A page of tree rows is the top level,
// and each open parent's children come through the same port (#51 D3). `data` is for rows no server holds yet, shown
// exactly as given. With the analytics features, `analyticsSource`, a
// `GridAnalyticsPort`, groups, counts and pivots on the server, and the rows are the records its answer holds.

import type { GridAnalyticsRequest, GridQuery } from "@repo/contracts";
import {
  analyticsPivotSource,
  consoleGridWarnings,
  type GridAnalyticsPort,
  gridWarning,
  gridQueryKey,
  type GridQueryPort,
  type GridRowSelection,
  type GridStateChange,
  type GridWarnings,
  type ServerPivotSource,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { useUiKitLabelFamily } from "@repo/ui/components/ui-kit-labels-provider";
import { useResetScrollOnChange } from "@repo/ui/hooks/use-reset-scroll-on-change";
import {
  DEFAULT_GRID_LABELS,
  type GridColumnDef,
  type GridDataStatus,
  type GridFeature,
  gridErrorMessage,
  hasTableFeature,
  gridFeatureSignature,
  gridVisibleLeafColumns,
  type GridLabels,
  type GridRuntime,
  GridRuntimeProvider,
  type GridSelectionModel,
  type GridSlicePair,
  type GridSlicePairs,
  type GridSlots,
  type GridState,
  type GridTableFeatures,
  type GridView,
  useGrid,
} from "@repo/ui/internal/data-grid";
import type { DataTableAnalyticsProps } from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
import type { GridAnalyticsView } from "@repo/ui/internal/data-grid/features/analytics/analytics-view-config";
import { useAnalyticsData } from "@repo/ui/internal/data-grid/features/analytics/use-analytics-data";
import { onceGridWarnings } from "@repo/ui/internal/data-grid/once-warnings";
import { gridQueryOf } from "@repo/ui/internal/data-grid/source/grid-query-of";
import { analyticsAnswerRows, useAnalyticsSource } from "@repo/ui/internal/data-grid/source/use-analytics-source";
import { useGridSource } from "@repo/ui/internal/data-grid/source/use-grid-source";
import { useTreeSource } from "@repo/ui/internal/data-grid/source/use-tree-source";
import { cn } from "@repo/ui/lib/utils";
import type { Column, Row, RowData } from "@tanstack/react-table";
import * as React from "react";

import { navigableRowKeys, useGridKeyboard } from "./keyboard/use-grid-keyboard";
import { useRowMotion } from "./motion/use-row-motion";
import { dataStateMessage, useDataStateAnnouncement } from "./table/data-state-announcement";
import { belowRowsOf, DataTableBody } from "./table/data-table-body";
import { pinnedEdgesOf, TOOLBAR_CLASS, TOOLBAR_END_CLASS, TOOLBAR_START_CLASS, VIEWPORT_CLASS } from "./table/data-table-cells";
import { DataTableColGroup } from "./table/data-table-colgroup";
import { DataTableHead } from "./table/data-table-head";
import { scrollingRowsOf, useDataTableWindows, useKeptRows } from "./virtual/use-data-table-windows";
import { useHeadHeight } from "./virtual/use-head-height";
import { attributeValue, useWindowFocus } from "./virtual/use-window-focus";

/** A column of a `DataTable`: TanStack's column definition with the grid's `meta`. */
export type DataTableColumnDef<TData extends RowData> = GridColumnDef<TData>;

/** A feature a `DataTable` can be given. */
export type DataTableFeature = GridFeature;

/** The controlled value and change callback of each slice, as TanStack names them. */
export interface DataTableStateProps {
  readonly sorting?: GridState["sorting"];
  readonly onSortingChange?: (next: GridState["sorting"], change: GridStateChange<"sorting">) => void;
  readonly columnFilters?: GridState["columnFilters"];
  readonly onColumnFiltersChange?: (next: GridState["columnFilters"], change: GridStateChange<"columnFilters">) => void;
  readonly globalFilter?: string;
  readonly onGlobalFilterChange?: (next: string, change: GridStateChange<"globalFilter">) => void;
  readonly pagination?: GridState["pagination"];
  readonly onPaginationChange?: (next: GridState["pagination"], change: GridStateChange<"pagination">) => void;
  readonly columnVisibility?: GridState["columnVisibility"];
  readonly onColumnVisibilityChange?: (next: GridState["columnVisibility"], change: GridStateChange<"columnVisibility">) => void;
  readonly columnOrder?: GridState["columnOrder"];
  readonly onColumnOrderChange?: (next: GridState["columnOrder"], change: GridStateChange<"columnOrder">) => void;
  readonly columnSizing?: GridState["columnSizing"];
  readonly onColumnSizingChange?: (next: GridState["columnSizing"], change: GridStateChange<"columnSizing">) => void;
  readonly columnPinning?: GridState["columnPinning"];
  readonly onColumnPinningChange?: (next: GridState["columnPinning"], change: GridStateChange<"columnPinning">) => void;
  readonly rowPinning?: GridState["rowPinning"];
  readonly onRowPinningChange?: (next: GridState["rowPinning"], change: GridStateChange<"rowPinning">) => void;
  readonly expanded?: GridState["expanded"];
  readonly onExpandedChange?: (next: GridState["expanded"], change: GridStateChange<"expanded">) => void;
  readonly rowSelection?: GridRowSelection;
  readonly onRowSelectionChange?: (next: GridRowSelection, change: GridStateChange<"rowSelection">) => void;
  readonly density?: GridState["density"];
  readonly onDensityChange?: (next: GridState["density"], change: GridStateChange<"density">) => void;
  readonly collapsedColumnGroups?: GridState["collapsedColumnGroups"];
  readonly onCollapsedColumnGroupsChange?: (
    next: GridState["collapsedColumnGroups"],
    change: GridStateChange<"collapsedColumnGroups">,
  ) => void;
  /** The whole state, controlled. A slice prop wins over it. */
  readonly state?: Partial<GridState>;
  /** Told of every change with the whole next state. */
  readonly onStateChange?: (next: GridState, change: GridStateChange<keyof GridState & string>) => void;
  /** Where the slices nobody controls start. */
  readonly initialState?: Partial<GridState>;
}

/** The props of `DataTable`. */
export interface DataTableProps<TData extends RowData> extends DataTableStateProps, DataTableAnalyticsProps {
  /** The read port through which a server sorts, filters, searches and pages the rows (the grid sends a `GridQuery`). */
  readonly source?: GridQueryPort<TData>;
  /**
   * Rows to show as they are, without a `source`: the person's own input under review (a paste before it is sent,
   * say), which no server holds yet. Nothing sorts, filters, searches or pages them in the browser (#51, round 2), so
   * a table that lists those features is given a `source`: with `data` they do nothing, and the grid warns once.
   */
  readonly data?: readonly TData[];
  /**
   * With the analytics features, the port through which a server groups, counts, aggregates and pivots the records
   * (the grid sends a `GridAnalyticsRequest`). It takes the place of `source`: the rows are the records
   * of the groups its answer opens.
   */
  readonly analyticsSource?: GridAnalyticsPort<TData>;
  readonly columns: readonly DataTableColumnDef<TData>[];
  /** The row's stable id. Two rows with one id throw, because selection and edits are keyed by it. */
  readonly getRowId: (row: TData, index: number) => string;
  /**
   * A row's children, when a page's rows hold them. A `source` whose pages are of tree rows brings their children
   * itself instead: an open parent's are read through it, by the parent's id.
   */
  readonly getSubRows?: (row: TData) => readonly TData[] | undefined;
  /** The optional features, in any order. None by default. */
  readonly features?: readonly DataTableFeature[];
  /** Where configuration warnings go. The console by default, in every environment; each one once per grid. */
  readonly warnings?: GridWarnings;
  /** The selection-scope rules; the default follows answer 56. */
  readonly selectionModel?: GridSelectionModel;
  /** A visible caption, which also names the table. Give this or `aria-label`. */
  readonly caption?: React.ReactNode;
  readonly "aria-label"?: string;
  /** What the body says when there are no rows. */
  readonly emptyMessage?: React.ReactNode;
  /**
   * The core copy, over the language on screen (a `UiKitLabelsProvider`'s `dataGrid` family) or English. Each feature
   * takes its own copy in its options, which win over the language pack the same way.
   */
  readonly labels?: Partial<GridLabels>;
  /** The height of the scrolling box; the header stays at its top. Without it the table grows with its rows. */
  readonly maxHeight?: number | string;
  /**
   * A divider between every column, in the header and the body (the grouped and pivot views too); off by default.
   * The row dividers and the frame stay either way, and the phone cards have none.
   */
  readonly hasBorder?: boolean;
  readonly className?: string;
}

const NO_FEATURES: readonly DataTableFeature[] = [];
/** The features that ask a server for rows: with `data` and no `source` they do nothing. */
const QUERY_FEATURE_IDS: ReadonlySet<string> = new Set([
  "sorting",
  "filtering",
  "globalSearch",
  "filterBuilder",
  "quickFilters",
  "faceting",
  "pagination",
  "infiniteScroll",
]);

/** A slice pair, or nothing when neither half is given. */
function pairOf<TValue, TSlice extends string>(
  value: TValue | undefined,
  onChange: ((next: TValue, change: GridStateChange<TSlice>) => void) | undefined,
): GridSlicePair<TValue, TSlice> | undefined {
  if (value === undefined && onChange === undefined) return undefined;
  return { ...(value === undefined ? {} : { value }), ...(onChange === undefined ? {} : { onChange }) };
}

/** The slice pairs among the props. */
function slicePairsOf(props: DataTableStateProps): GridSlicePairs<GridState> {
  const pairs: GridSlicePairs<GridState> = {
    sorting: pairOf(props.sorting, props.onSortingChange),
    columnFilters: pairOf(props.columnFilters, props.onColumnFiltersChange),
    globalFilter: pairOf(props.globalFilter, props.onGlobalFilterChange),
    pagination: pairOf(props.pagination, props.onPaginationChange),
    columnVisibility: pairOf(props.columnVisibility, props.onColumnVisibilityChange),
    columnOrder: pairOf(props.columnOrder, props.onColumnOrderChange),
    columnSizing: pairOf(props.columnSizing, props.onColumnSizingChange),
    columnPinning: pairOf(props.columnPinning, props.onColumnPinningChange),
    rowPinning: pairOf(props.rowPinning, props.onRowPinningChange),
    expanded: pairOf(props.expanded, props.onExpandedChange),
    rowSelection: pairOf(props.rowSelection, props.onRowSelectionChange),
    density: pairOf(props.density, props.onDensityChange),
    collapsedColumnGroups: pairOf(props.collapsedColumnGroups, props.onCollapsedColumnGroupsChange),
  };
  return pairs;
}

/** A polite live region, the function that speaks through it, and the one that takes a message back. */
function useAnnouncer(): {
  readonly message: string;
  readonly announce: (message: string) => void;
  readonly withdraw: (message: string) => void;
} {
  const [message, setMessage] = React.useState("");
  const announce = React.useCallback((next: string): void => {
    // Clearing first makes a repeated message heard again.
    setMessage("");
    queueMicrotask((): void => setMessage(next));
  }, []);
  // After the microtask of any announcement already on its way, so a message said meanwhile is never cleared.
  const withdraw = React.useCallback((said: string): void => {
    queueMicrotask((): void => setMessage((current: string): string => (current === said ? "" : current)));
  }, []);
  return { message, announce, withdraw };
}

/** Each slot's node for the whole grid, keyed by its position. */
function renderViewSlots<TData extends RowData>(
  slots: readonly GridSlots[],
  pick: (slot: GridSlots) => GridSlots["toolbarStart"],
  view: GridView<TData>,
): readonly React.ReactNode[] {
  return slots.flatMap((slot: GridSlots, index: number): readonly React.ReactNode[] => {
    const render = pick(slot);
    return render === undefined ? [] : [<React.Fragment key={index}>{render(view)}</React.Fragment>];
  });
}

/** The table, built once per feature list. */
function DataTableGrid<TData extends RowData>(props: DataTableProps<TData>): React.JSX.Element {
  const { source, columns, getRowId, getSubRows, features = NO_FEATURES, selectionModel } = props;
  const { caption, "aria-label": ariaLabel, emptyMessage, maxHeight, className } = props;
  const [warnings] = React.useState((): GridWarnings => onceGridWarnings(props.warnings ?? consoleGridWarnings));
  const pack = useUiKitLabelFamily("dataGrid");
  const labels: GridLabels = { ...(pack?.grid ?? DEFAULT_GRID_LABELS), ...props.labels };
  const id = React.useId();
  const announcer = useAnnouncer();
  // Rows given as they are cannot be queried: a feature that would ask for another order, match or page does nothing.
  const idle =
    source === undefined && props.analyticsSource === undefined && props.data !== undefined
      ? features
          .filter((feature: DataTableFeature): boolean => QUERY_FEATURE_IDS.has(feature.id))
          .map((feature: DataTableFeature): string => feature.id)
          .join(", ")
      : "";
  React.useEffect((): void => {
    if (idle === "") return;
    warnings.warn(
      gridWarning("invalid-option", "data", `Rows given as \`data\` show as they are; ${idle} need a source to do anything.`),
    );
  }, [idle, warnings]);

  // The server's page is read with the state the grid resolved on the previous render, so a change of sorting or
  // page goes out once, from the store, and the grid shows the page that comes back.
  const [query, setQuery] = React.useState<GridQuery | null>(null);
  const [noRows] = React.useState<readonly TData[]>([]);
  const page = useGridSource<TData>(source, query ?? QUERY_PLACEHOLDER, {
    accumulate: features.some((feature: DataTableFeature): boolean => feature.id === "infiniteScroll"),
    // The stand-in of the first render is replaced before it commits: only the resolved query is waited for on the server.
    settled: query !== null,
  });
  // The analytics request is made, like the query, from the state of the render before, and adjusted during render.
  const { analyticsSource } = props;
  const [analyticsRequest, setAnalyticsRequest] = React.useState<GridAnalyticsRequest | null>(null);
  const analyticsLoad = useAnalyticsSource<TData>(analyticsSource, analyticsRequest);
  const analyticsRows = React.useMemo(
    (): readonly TData[] => (analyticsLoad.answer === null ? noRows : analyticsAnswerRows(analyticsLoad.answer)),
    [analyticsLoad.answer, noRows],
  );
  const analyticsTotal = analyticsLoad.answer?.kind === "groups" ? analyticsLoad.answer.rowCount : null;
  // A server tree's open branches, read with the expanded state of the render before, as the query is.
  const [expanded, setExpanded] = React.useState<GridState["expanded"]>({});
  const treeRows = useTreeSource<TData>(source, query ?? QUERY_PLACEHOLDER, page, expanded, getRowId);

  const grid = useGrid<TData>({
    data: analyticsSource !== undefined ? analyticsRows : source === undefined ? (props.data ?? noRows) : treeRows.rows,
    columns,
    getRowId,
    ...(getSubRows === undefined ? {} : { getSubRows }),
    ...(getSubRows !== undefined || treeRows.getSubRows === undefined ? {} : { getSubRows: treeRows.getSubRows }),
    ...(treeRows.getRowCanExpand === undefined ? {} : { getRowCanExpand: treeRows.getRowCanExpand }),
    features,
    warnings,
    ...(selectionModel === undefined ? {} : { selection: selectionModel }),
    ...(props.initialState === undefined ? {} : { initialState: props.initialState }),
    ...(props.state === undefined ? {} : { state: props.state }),
    ...(props.onStateChange === undefined ? {} : { onStateChange: props.onStateChange }),
    slices: slicePairsOf(props),
    rowCount: analyticsSource !== undefined ? analyticsTotal : source === undefined ? (props.data?.length ?? 0) : page.total,
    labels: pack,
  });
  const { table, state, update, config, slots } = grid;
  if (expanded !== state.expanded && JSON.stringify(expanded) !== JSON.stringify(state.expanded)) setExpanded(state.expanded);

  const nullsOf = (columnId: string): "first" | "last" =>
    table.getColumn(columnId)?.columnDef.meta?.nulls ?? grid.config.sorting?.nulls ?? "last";
  const nextQuery = gridQueryOf(state, nullsOf, warnings);
  const queryKey = gridQueryKey(nextQuery);
  // The query is kept by content: a render that builds an equal query keeps the same object, so nothing reloads. The
  // first render adjusts it before committing, so the first load already carries the resolved state.
  if (query === null || JSON.stringify(query) !== JSON.stringify(nextQuery)) setQuery(nextQuery);

  // The analytics features' state and the request of a server's grouped view (none without them).
  const analytics = useAnalyticsData<TData>({
    config,
    props,
    query: nextQuery,
    columnIds: table.getAllLeafColumns().map((column: Column<GridTableFeatures, TData>): string => column.id),
    warnings,
  });
  const nextRequest = analytics.request;
  if (JSON.stringify(analyticsRequest) !== JSON.stringify(nextRequest)) setAnalyticsRequest(nextRequest);
  // The pivot over the analytics port, with the query's match bound: a new one only when the match changes.
  const [analyticsPivot, setAnalyticsPivot] = React.useState<{ readonly key: string; readonly source: ServerPivotSource } | null>(
    null,
  );
  if (analyticsSource !== undefined && analyticsPivot?.key !== queryKey) {
    setAnalyticsPivot({
      key: queryKey,
      source: analyticsPivotSource(analyticsSource, { filter: nextQuery.filter, search: nextQuery.search }),
    });
  }

  const data: GridDataStatus =
    analyticsSource !== undefined
      ? {
          kind: dataKindOf(analyticsLoad.status),
          error: analyticsLoad.error,
          total: analyticsTotal,
          stale: analyticsLoad.stale,
          nextCursor: null,
          retry: analyticsLoad.retry,
        }
      : source === undefined
        ? {
            kind: "ready",
            error: null,
            total: props.data?.length ?? 0,
            stale: false,
            nextCursor: null,
            retry: (): void => undefined,
          }
        : {
            kind: dataKindOf(page.status),
            error: page.error,
            total: page.total,
            stale: page.stale,
            nextCursor: page.nextCursor,
            retry: page.retry,
            ...(treeRows.tree === null ? {} : { tree: treeRows.tree }),
          };

  // A new filter or search resets the selection (answer 56); a fresh total updates "everything matching".
  const lastKey = React.useRef(queryKey);
  const { selection } = grid;
  const { rowSelection } = state;
  React.useEffect((): void => {
    const same = lastKey.current === queryKey;
    lastKey.current = queryKey;
    const next = same ? selection.reconcile(rowSelection, queryKey, data.total) : selection.clear();
    if (next !== rowSelection && (same || selection.count(rowSelection) !== 0)) {
      update("rowSelection", next, "reset");
    }
  }, [queryKey, selection, rowSelection, data.total, update]);

  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const kept = useKeptRows(table, slots);
  const windows = useDataTableWindows(table, state.density, viewportRef, config.virtualization, kept);
  const windowFocus = useWindowFocus(viewportRef);
  useHeadHeight(viewportRef);
  useResetScrollOnChange(viewportRef, queryKey);

  /** Scrolls a row into view, mounting it first when the body is windowed. */
  const reveal = (rowId: string): void => {
    const index = scrollingRowsOf(table).findIndex((row: Row<GridTableFeatures, TData>): boolean => row.id === rowId);
    if (config.virtualization !== undefined && index !== -1) windows.scrollToIndex(index);
    viewportRef.current?.querySelector(`[data-row-id="${attributeValue(rowId)}"]`)?.scrollIntoView({ block: "nearest" });
  };

  const runtime: GridRuntime = {
    id,
    state,
    update,
    features: grid.features,
    config,
    events: grid.events,
    warnings,
    labels,
    data,
    selection: grid.selection,
    queryKey,
    query: nextQuery,
    announce: announcer.announce,
    reveal,
  };
  // The grouped view on screen, which an export writes with its groups and totals; none while nothing is answered.
  const shownAnswer = analyticsLoad.answer;
  const view: GridView<TData> =
    analyticsRequest?.kind === "groups" && shownAnswer?.kind === "groups"
      ? { table, runtime, analytics: { request: analyticsRequest, answer: shownAnswer } }
      : { table, runtime };

  const visible = gridVisibleLeafColumns(table);
  const columnIndex = new Map(
    visible.map((column: Column<GridTableFeatures, TData>, index: number): readonly [string, number] => [column.id, index + 1]),
  );
  const edges = hasTableFeature(table, "columnPinningFeature") ? pinnedEdgesOf(table) : null;
  const shownRows = hasTableFeature(table, "rowPinningFeature")
    ? [...table.getTopRows(), ...table.getCenterRows(), ...table.getBottomRows()]
    : table.getRowModel().rows;
  const sized = hasTableFeature(table, "columnSizingFeature");
  const headerRowCount = table.getHeaderGroups().length;
  const offset = state.pagination.kind === "offset" ? state.pagination.pageIndex * state.pagination.pageSize : 0;
  const total = data.total;
  const busy = data.kind === "loading" || data.kind === "refreshing";
  const tableRef = React.useRef<HTMLTableElement | null>(null);
  // A grouped view over a server loads only its open groups' records: it is empty when the answer counts no row.
  const announcedRows = analyticsSource === undefined ? shownRows.length : (analyticsTotal ?? 0);
  useDataStateAnnouncement(dataStateMessage(data, announcedRows, labels, state), announcer);
  const keyboard = useGridKeyboard({
    config: config.keyboardNavigation,
    table: tableRef,
    rowKeys: navigableRowKeys(
      headerRowCount,
      shownRows.map((row: Row<GridTableFeatures, TData>): string => row.id),
    ),
    columnIds: visible.map((column: Column<GridTableFeatures, TData>): string => column.id),
    revealRow: reveal,
    revealColumn: windows.scrollToColumn,
  });
  // Rows fade in, glide and fade out as the reader filters, sorts, pages and expands (motion/). Not while dragging
  // to reorder, whose rows dnd-kit already moves, nor in a windowed body.
  useRowMotion({
    table: tableRef,
    viewport: viewportRef,
    windowed: windows.rowWindow !== undefined || windows.columnWindow !== undefined,
    moves: !grid.features.has("rowReorder"),
  });
  const toolbarStart = renderViewSlots(slots, (slot) => slot.toolbarStart, view);
  const toolbarEnd = renderViewSlots(slots, (slot) => slot.toolbarEnd, view);
  const AnalyticsView: GridAnalyticsView | undefined = config.analyticsView;
  if (AnalyticsView !== undefined) {
    // Grouping, aggregation, totals and the other analytics features draw their own body (ADR-0031, "As built
    // (analytics track)"), which they bring in their configuration: a table without them never loads it. It draws the
    // table's own head (sorting, sizing, the column menu), is inside the grid's runtime, and speaks through its one
    // live region. It branches after every hook, so the hooks run in one order whichever body is drawn.
    return (
      <GridRuntimeProvider runtime={runtime}>
        <div data-slot="data-table-root" data-density={state.density} className="flex w-full flex-col gap-3">
          <AnalyticsView<TData>
            {...props}
            {...(analyticsPivot === null ? {} : { pivotSource: props.pivotSource ?? analyticsPivot.source })}
            table={table}
            view={view}
            slots={slots}
            edges={edges}
            columnIndex={columnIndex}
            config={config}
            warnings={warnings}
            analytics={analytics}
            load={analyticsLoad}
            featureToolbar={{ start: toolbarStart, end: toolbarEnd }}
            featureFooter={renderViewSlots(slots, (slot) => slot.footer, view)}
          />
          <div aria-live="polite" aria-atomic="true" className="sr-only" data-slot="data-table-announcer">
            {announcer.message}
          </div>
        </div>
      </GridRuntimeProvider>
    );
  }
  // A navigable grid of tree rows is a treegrid, whose rows carry their level and place among their siblings.
  const tree = keyboard.role === "grid" && grid.features.has("expanding");

  const above = renderViewSlots(slots, (slot) => slot.aboveTable, view);
  const footer = renderViewSlots(slots, (slot) => slot.footer, view);
  const overlay = renderViewSlots(slots, (slot) => slot.overlay, view);
  const virtual = config.virtualization;
  const boundedHeight = maxHeight ?? virtual?.height;
  // A box that scrolls must be reachable by keyboard (WCAG 2.1.1, axe's scrollable-region-focusable), in case the table
  // holds no control to tab into. A keyboard grid already takes the focus itself.
  const scrollStop = boundedHeight !== undefined && keyboard.role !== "grid" ? 0 : undefined;
  const { rowWindow, columnWindow } = windows;

  const tableNode = (
    <div
      ref={viewportRef}
      data-slot="data-table-viewport"
      className={cn(VIEWPORT_CLASS, "motion-safe:scroll-smooth")}
      style={boundedHeight === undefined ? undefined : { maxHeight: boundedHeight }}
      tabIndex={scrollStop}
      onFocusCapture={windowFocus.onFocusCapture}
    >
      {data.kind === "refreshing" ? <DataTableRefreshLine /> : null}
      <table
        ref={tableRef}
        data-slot="data-table"
        role={tree ? "treegrid" : keyboard.role}
        onKeyDown={keyboard.onKeyDown}
        onFocus={keyboard.onFocus}
        aria-label={ariaLabel}
        aria-busy={busy || undefined}
        data-refreshing={data.kind === "refreshing" || undefined}
        aria-rowcount={total === null ? -1 : headerRowCount + total + belowRowsOf(shownRows, view, slots).count}
        aria-colcount={visible.length}
        style={sized ? { width: table.getTotalSize(), tableLayout: "fixed" } : undefined}
        className={cn(
          sized ? "min-w-full" : "w-full",
          "caption-bottom text-sm data-refreshing:[&>tbody]:opacity-70 motion-safe:[&>tbody]:transition-opacity motion-safe:[&>tbody]:duration-150",
          className,
        )}
      >
        {caption === undefined ? null : <caption className="mt-4 text-sm text-muted-foreground">{caption}</caption>}
        <DataTableColGroup view={view} columnWindow={columnWindow} viewport={viewportRef} />
        <DataTableHead
          view={view}
          slots={slots}
          edges={edges}
          columnIndex={columnIndex}
          sticky={boundedHeight !== undefined}
          columnWindow={columnWindow}
          hasBorder={props.hasBorder === true}
        />
        <DataTableBody
          view={view}
          slots={slots}
          edges={edges}
          columnIndex={columnIndex}
          headerRowCount={headerRowCount}
          offset={offset}
          emptyMessage={emptyMessage ?? labels.empty}
          rowWindow={rowWindow}
          tree={tree}
          columnWindow={columnWindow}
          hasBorder={props.hasBorder === true}
        />
      </table>
    </div>
  );
  // Swaps first, then wrappers, so every wrapper's context reaches what a swap shows, in any feature order.
  const swapped = slots.reduce<React.ReactNode>(
    (node: React.ReactNode, slot: GridSlots): React.ReactNode => slot.swapTable?.(node, view) ?? node,
    tableNode,
  );
  const wrapped = slots.reduce<React.ReactNode>(
    (node: React.ReactNode, slot: GridSlots): React.ReactNode => slot.wrapTable?.(node, view) ?? node,
    swapped,
  );

  const content = (
    <>
      {toolbarStart.length + toolbarEnd.length === 0 ? null : (
        <div data-slot="data-table-toolbar" className={TOOLBAR_CLASS}>
          <div data-slot="data-table-toolbar-start" className={TOOLBAR_START_CLASS}>
            {toolbarStart}
          </div>
          <div data-slot="data-table-toolbar-end" className={TOOLBAR_END_CLASS}>
            {toolbarEnd}
          </div>
        </div>
      )}
      {data.kind === "error" && page.rows.length > 0 ? (
        <div
          data-slot="data-table-error"
          className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 p-2 text-sm text-destructive"
        >
          <span>{gridErrorMessage(data, labels)}</span>
          <Button variant="outline" size="sm" onClick={data.retry}>
            {labels.retry}
          </Button>
        </div>
      ) : null}
      {data.kind === "refreshing" ? (
        // Said, not shown: the line along the table's top and the dimmed rows show it, and a note that came and went
        // above the table would push it down and back on every refresh.
        <p data-slot="data-table-refreshing" className="sr-only">
          {data.stale ? labels.stale : labels.refreshing}
        </p>
      ) : null}
      {above}
      {wrapped}
      {footer}
      {overlay}
    </>
  );
  const root = slots.reduce<React.ReactNode>(
    (node: React.ReactNode, slot: GridSlots): React.ReactNode => slot.wrapRoot?.(node, view) ?? node,
    content,
  );

  return (
    <GridRuntimeProvider runtime={runtime}>
      <div data-slot="data-table-root" data-density={state.density} className="flex w-full flex-col gap-3">
        {root}
        <div aria-live="polite" aria-atomic="true" className="sr-only" data-slot="data-table-announcer">
          {announcer.message}
        </div>
      </div>
    </GridRuntimeProvider>
  );
}

/**
 * The indeterminate line a refreshing table shows along its top edge (rule 48: unknown duration, no fake progress). It
 * sticks to the top of the scrolling box and takes no height, so nothing moves when it comes and goes; reduced motion
 * leaves a still line (`data-table-refresh-bar`, styles/components.css).
 */
function DataTableRefreshLine(): React.JSX.Element {
  return (
    <div aria-hidden="true" data-slot="data-table-refresh-line" className="pointer-events-none sticky top-0 z-[4] h-0">
      <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden rtl:-scale-x-100">
        <div className="data-table-refresh-bar h-full w-2/5 bg-primary" />
      </div>
    </div>
  );
}

/** The data status of a read side's status. */
function dataKindOf(status: "idle" | "loading" | "refreshing" | "ready" | "error"): GridDataStatus["kind"] {
  if (status === "error" || status === "refreshing" || status === "ready") return status;
  return "loading";
}

/** The query a server table sends before its first render resolves the state. */
const QUERY_PLACEHOLDER: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 10 },
  grouping: [],
};

/**
 * A records table on the grid engine. With no `features` it renders a plain accessible table; each capability is a
 * feature passed in `features`. Rows are addressed by `getRowId`.
 */
export function DataTable<TData extends RowData>(props: DataTableProps<TData>): React.JSX.Element {
  return <DataTableGrid<TData> key={gridFeatureSignature(props.features ?? NO_FEATURES)} {...props} />;
}
