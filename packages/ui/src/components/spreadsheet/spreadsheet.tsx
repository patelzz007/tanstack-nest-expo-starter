"use client";

// Spreadsheet (#51, Phases 6 and 7): typed records edited as a sheet, with A1 addresses, ranges, the clipboard,
// editing with validation, fills, undo and redo, formulas across sheets, formats and a status bar. Built on the grid
// engine (`useGrid` takes the records in and checks their ids; `useGridState` holds the selection and the active sheet,
// each controllable on its own or as a whole) and on the framework-free workbook in @repo/ui-kit-logic, which decides
// every change. Changes go out through `onTransaction` and, for a server-backed sheet, the `commandPort`. A sheet the
// server fills (`source`) reads its rows through the grid's read port: the person's sort, filter and search go out in
// the query, the server answers the rows in that order, and the formulas are worked out over those rows. On the server
// the render waits for the first page, so the HTML carries the rows.

import { GRID_MAX_PAGE_SIZE } from "@repo/contracts";
import {
  compileConditionalRules,
  consoleGridWarnings,
  createSpreadsheetWorkbook,
  gridWarning,
  resolveCellStyle,
  summarizeGridSelection,
  workbookScalarOf,
  type FormatContext,
  type GridCellSelection,
  type GridCommandPort,
  type GridIdGenerator,
  type GridPlatformPort,
  type GridQueryPort,
  type GridStateChange,
  type GridTransactionCommand,
  type GridWarnings,
  type SpreadsheetWorkbook,
  type SpreadsheetSheetInput,
} from "@repo/ui-kit-logic";
import { useDebouncedValue } from "@repo/ui/hooks/use-debounced-value";
import { useIsRtl } from "@repo/ui/hooks/use-is-rtl";
import { cn } from "@repo/ui/lib/utils";
import type { RowData } from "@tanstack/react-table";
import * as React from "react";

import { createWebGridClipboard } from "../../internal/data-grid/adapters/clipboard/web-grid-clipboard";
import { webGridIdGenerator } from "../../internal/data-grid/adapters/ids/web-grid-ids";
import { webGridPlatform } from "../../internal/data-grid/adapters/platform/web-grid-platform";
import {
  spreadsheetCapabilities,
  spreadsheetPreset,
  type SpreadsheetCapabilities,
  type SpreadsheetFeature,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-features";
import {
  resolveSpreadsheetLabels,
  type SpreadsheetLabels,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import {
  orderSpreadsheetColumns,
  SPREADSHEET_COLUMN_WIDTH,
  spreadsheetPinnedCounts,
  toRowSnapshot,
  toWorkbookColumn,
  type SpreadsheetColumn,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-model";
import {
  EMPTY_SPREADSHEET_QUERY,
  spreadsheetGridQuery,
  spreadsheetQueryOptions,
  type SpreadsheetQuery,
  type SpreadsheetQueryOptions,
} from "../../internal/data-grid/features/spreadsheet/spreadsheet-query";
import {
  useSpreadsheetController,
  type SpreadsheetState,
  type SpreadsheetTransactionEvent,
} from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-controller";
import { useGridSource, type GridSourceResult } from "../../internal/data-grid/source/use-grid-source";
import { useGrid, type GridColumnDef } from "../../internal/data-grid/use-grid";
import { useGridState } from "../../internal/data-grid/use-grid-state";
import { useViewerDisplayRegion } from "../data-table-cells/shared/cell-format-context";
import { resolvedStyleClass } from "../data-table-cells/shared/cell-style";
import { useUiKitLabelFamily } from "../ui-kit-labels-provider";
import { SpreadsheetFormulaBar } from "./spreadsheet-formula-bar";
import { SpreadsheetGrid, type SpreadsheetDensity } from "./spreadsheet-grid";
import { SpreadsheetIssues } from "./spreadsheet-issues";
import { SpreadsheetPasteDialog } from "./spreadsheet-paste-dialog";
import { SpreadsheetQueryBar } from "./spreadsheet-query-bar";
import { SpreadsheetSheetTabs } from "./spreadsheet-sheet-tabs";
import { SpreadsheetStatusBar } from "./spreadsheet-status-bar";
import { SpreadsheetToolbar } from "./spreadsheet-toolbar";

/** The id of the sheet the records fill. */
export const SPREADSHEET_DATA_SHEET_ID = "data";

/** The Spreadsheet's props. */
export interface SpreadsheetProps<TRow extends RowData> {
  /** The records, in the order they show. Give `data` or `source`, not both. */
  readonly data?: readonly TRow[] | undefined;
  /**
   * Reads the records from a server instead: the sort, filter and search the person picks go out in the query and the
   * server answers the rows, in its order. The first `pageSize` rows that match are shown.
   */
  readonly source?: GridQueryPort<TRow> | undefined;
  /** How many rows a `source` sheet asks for. 1,000 (the most one page holds) by default. */
  readonly pageSize?: number | undefined;
  /** The sort, filter and search a `source` sheet starts with; read once. */
  readonly initialQuery?: Partial<SpreadsheetQuery> | undefined;
  /** Read once, when the Spreadsheet mounts; remount (a new `key`) to change them. */
  readonly columns: readonly SpreadsheetColumn<TRow>[];
  readonly getRowId: (row: TRow, index: number) => string;
  /** The features, read once. `spreadsheetPreset()` by default. */
  readonly features?: readonly SpreadsheetFeature[] | undefined;
  /** The records' sheet's tab name. `Sheet1` by default. */
  readonly sheetName?: string | undefined;
  /** More sheets after the records' sheet, read once. */
  readonly sheets?: readonly SpreadsheetSheetInput[] | undefined;
  /** Saves the records' sheet's changes; without it the sheet is local and changes apply at once. */
  readonly commandPort?: GridCommandPort<GridTransactionCommand> | undefined;
  /** Every change applied, with the sheet's document after it. */
  readonly onTransaction?: ((event: SpreadsheetTransactionEvent) => void) | undefined;
  /** The selection on the active sheet; `null` stands for its first cell. */
  readonly selection?: GridCellSelection | null | undefined;
  readonly onSelectionChange?: ((selection: GridCellSelection | null, change: GridStateChange<"selection">) => void) | undefined;
  readonly activeSheet?: string | undefined;
  readonly onActiveSheetChange?: ((sheetId: string, change: GridStateChange<"activeSheet">) => void) | undefined;
  /** The whole state, controlled. A slice prop wins over it. */
  readonly state?: Partial<SpreadsheetState> | undefined;
  readonly onStateChange?:
    | ((state: SpreadsheetState, change: GridStateChange<keyof SpreadsheetState & string>) => void)
    | undefined;
  /** BCP 47 locale numbers and dates are written in. `en-US` by default. */
  readonly locale?: string | undefined;
  /** An IANA zone for instants; left out, each viewer's own zone. */
  readonly timeZone?: string | undefined;
  readonly density?: SpreadsheetDensity | undefined;
  /** The text direction; left out, the page's (the nearest `dir` attribute), so the arrows and tabs follow it. */
  readonly dir?: "ltr" | "rtl" | undefined;
  /** The grid's height in pixels. 420 by default. */
  readonly height?: number | undefined;
  readonly labels?: Partial<SpreadsheetLabels> | undefined;
  readonly warnings?: GridWarnings | undefined;
  /** The keyboard convention; the browser's by default. */
  readonly platform?: GridPlatformPort | undefined;
  /** Transaction ids; `crypto.randomUUID` by default. */
  readonly ids?: GridIdGenerator | undefined;
  readonly "aria-label"?: string | undefined;
  readonly className?: string | undefined;
}

const PRESET = spreadsheetPreset();
/** How long typing in the search or the filter pauses before the server is asked. */
const TYPING_PAUSE_MS = 250;
/** The query of a sheet without a `source`, which asks nothing. */
const NO_QUERY = spreadsheetGridQuery(EMPTY_SPREADSHEET_QUERY, { sortable: [], filterable: [], search: false }, 1);
const NO_PINS = { start: 0, end: 0 };

/** What the Spreadsheet sets up once, on its first render. */
interface SpreadsheetSetup {
  readonly workbook: SpreadsheetWorkbook;
  readonly capabilities: SpreadsheetCapabilities;
  readonly cellClass: (sheetId: string, rowId: string, columnId: string) => string;
}

/** What a sheet the server fills reads: the person's query, what the controls offer, and the page that came back. */
interface SpreadsheetRead<TRow> {
  readonly query: SpreadsheetQuery;
  readonly setQuery: (query: SpreadsheetQuery) => void;
  /** `null` without a `source`: nothing to sort or filter on the server. */
  readonly options: SpreadsheetQueryOptions | null;
  readonly page: GridSourceResult<TRow>;
}

/**
 * The read side of a `source` sheet: the person's sort, filter and search, the grid query they make (typing pauses
 * first, so a word is one request), and the page the server answers. The query is kept by content, so a render that
 * builds an equal one does not ask again. Without a source it holds nothing and asks nothing.
 */
function useSpreadsheetRead<TRow>(
  source: GridQueryPort<TRow> | undefined,
  columns: readonly SpreadsheetColumn<TRow>[],
  pageSize: number,
  initialQuery: Partial<SpreadsheetQuery> | undefined,
): SpreadsheetRead<TRow> {
  const [query, setQuery] = React.useState((): SpreadsheetQuery => ({ ...EMPTY_SPREADSHEET_QUERY, ...initialQuery }));
  const search = useDebouncedValue(query.search, TYPING_PAUSE_MS);
  const filterValue = useDebouncedValue(query.filter?.value ?? "", TYPING_PAUSE_MS);
  const options = source === undefined ? null : spreadsheetQueryOptions(columns, source.capabilities);
  const asked: SpreadsheetQuery = {
    ...query,
    search,
    filter: query.filter === null ? null : { ...query.filter, value: filterValue },
  };
  const next = options === null ? NO_QUERY : spreadsheetGridQuery(asked, options, pageSize);
  const [kept, setKept] = React.useState(next);
  const same = JSON.stringify(kept) === JSON.stringify(next);
  if (!same) setKept(next);
  const page = useGridSource(source, same ? kept : next, { accumulate: false });
  return { query, setQuery, options, page };
}

/** A Spreadsheet over typed records. */
export function Spreadsheet<TRow extends RowData>(props: SpreadsheetProps<TRow>): React.JSX.Element {
  const {
    data,
    source,
    pageSize = GRID_MAX_PAGE_SIZE,
    columns,
    getRowId,
    features = PRESET,
    sheetName = "Sheet1",
    sheets: extraSheets = [],
    commandPort,
    onTransaction,
    locale = "en-US",
    timeZone,
    density = "default",
    dir,
    height = 420,
    warnings = consoleGridWarnings,
    platform = webGridPlatform,
    ids = webGridIdGenerator,
    className,
  } = props;
  const pack = useUiKitLabelFamily("dataGrid");
  const labels = resolveSpreadsheetLabels(props.labels, pack?.spreadsheet ?? null);
  const gridId = React.useId();
  const [ordered] = React.useState(() => orderSpreadsheetColumns(columns));
  const [gridColumns] = React.useState((): GridColumnDef<TRow>[] =>
    ordered.map((column) => ({
      id: column.id,
      accessorFn: column.accessor,
      header: column.header,
      meta: { label: column.header },
    })),
  );
  const [initialQuery] = React.useState(props.initialQuery);
  const read = useSpreadsheetRead(source, ordered, pageSize, initialQuery);
  const [noRows] = React.useState((): readonly TRow[] => []);
  const records = source === undefined ? (data ?? noRows) : read.page.rows;
  const grid = useGrid({ data: records, columns: gridColumns, getRowId, features, warnings, labels: pack });
  const rows = grid.table.getCoreRowModel().rows;
  const snapshots = React.useMemo(
    () => rows.map((row, index) => toRowSnapshot(row.id, row.original, ordered, index)),
    [rows, ordered],
  );

  const [setup] = React.useState((): SpreadsheetSetup => {
    const capabilities = spreadsheetCapabilities(features, grid.features);
    const workbook = createSpreadsheetWorkbook({
      sheets: [
        {
          id: SPREADSHEET_DATA_SHEET_ID,
          name: sheetName,
          columns: ordered.map((column) => toWorkbookColumn(column, warnings)),
          rows: snapshots,
          mode: commandPort === undefined ? "local" : "server",
        },
        ...extraSheets,
      ],
      formulas: capabilities.formulas !== null,
      historyLimit: capabilities.history?.limit,
      functions: capabilities.formulas?.functions,
      formulaLimits: capabilities.formulas?.limits,
      names: capabilities.formulas?.names,
    });
    for (const warning of workbook.warnings) warnings.warn(gridWarning("invalid-option", warning.code, warning.message));
    const rules = compileConditionalRules(capabilities.formatting?.rules ?? [], {
      columnIds: new Set(ordered.map((column) => column.id)),
    });
    for (const warning of rules.warnings) warnings.warn(gridWarning("invalid-option", "conditional-formatting", warning.message));
    const cellClass = (sheetId: string, rowId: string, columnId: string): string =>
      sheetId === SPREADSHEET_DATA_SHEET_ID
        ? resolvedStyleClass(
            resolveCellStyle(rules.compiled, columnId, {
              row: rowId,
              rowId,
              getValue: (other: string) => workbookScalarOf(workbook.result(SPREADSHEET_DATA_SHEET_ID, rowId, other)),
            }),
          )
        : "";
    return { workbook, capabilities, cellClass };
  });
  const { workbook, capabilities, cellClass } = setup;
  React.useSyncExternalStore(
    workbook.subscribe,
    () => workbook.version,
    () => workbook.version,
  );
  React.useEffect((): void => {
    workbook.replaceRows(SPREADSHEET_DATA_SHEET_ID, snapshots);
  }, [workbook, snapshots]);

  const state = useGridState<SpreadsheetState>({
    keys: ["selection", "activeSheet"],
    initialState: { selection: null, activeSheet: SPREADSHEET_DATA_SHEET_ID },
    state: props.state,
    onStateChange: props.onStateChange,
    slices: {
      selection: { value: props.selection, onChange: props.onSelectionChange },
      activeSheet: { value: props.activeSheet, onChange: props.onActiveSheetChange },
    },
  });
  const [counts] = React.useState(() => spreadsheetPinnedCounts(ordered));
  const pinned = React.useCallback((sheetId: string) => (sheetId === SPREADSHEET_DATA_SHEET_ID ? counts : NO_PINS), [counts]);
  const [clipboard] = React.useState(() => capabilities.clipboard?.clipboard ?? createWebGridClipboard());
  const root = React.useRef<HTMLDivElement | null>(null);
  const pageRtl = useIsRtl(root);
  const direction = dir ?? (pageRtl ? "rtl" : "ltr");
  const controller = useSpreadsheetController({
    workbook,
    capabilities,
    labels,
    state,
    platform,
    ids,
    clipboard,
    commandPort,
    onTransaction,
    direction,
    pinned,
  });
  const { sheet, layout, selection } = controller;
  const region = useViewerDisplayRegion(locale, timeZone);
  const format: FormatContext = { locale: region.locale, timeZone: region.timeZone, nowMs: null };
  const [widths] = React.useState(() => new Map(ordered.map((column) => [column.id, column.width ?? SPREADSHEET_COLUMN_WIDTH])));
  const summary = summarizeGridSelection(selection, layout, (rowId, columnId) => workbook.result(sheet.id, rowId, columnId));
  const active = selection?.active ?? null;
  const activeFormat = active === null ? null : workbook.formatOf(sheet.id, active.rowId, active.columnId);
  const sheetList = workbook.sheetList();
  const platformName = platform.platform();

  return (
    <div ref={root} dir={dir} data-density={density} className={cn("flex flex-col gap-2", className)}>
      {read.options === null ? null : (
        <SpreadsheetQueryBar
          id={`${gridId}-query`}
          query={read.query}
          options={read.options}
          onQueryChange={read.setQuery}
          page={read.page}
          shown={rows.length}
          labels={labels}
        />
      )}
      <SpreadsheetToolbar
        controller={controller}
        capabilities={capabilities}
        labels={labels}
        platform={platformName}
        activeFormat={activeFormat}
      />
      <SpreadsheetFormulaBar
        id={gridId}
        controller={controller}
        workbook={workbook}
        capabilities={capabilities}
        labels={labels}
        platform={platformName}
        format={format}
      />
      <SpreadsheetIssues issues={sheet.document.issues} layout={layout} controller={controller} labels={labels} />
      <SpreadsheetGrid
        id={gridId}
        controller={controller}
        workbook={workbook}
        capabilities={capabilities}
        labels={labels}
        platform={platform}
        format={format}
        density={density}
        height={height}
        label={props["aria-label"] ?? labels.grid}
        widths={widths}
        cellClass={cellClass}
      />
      {capabilities.sheets || sheetList.length > 1 ? (
        <SpreadsheetSheetTabs
          gridId={gridId}
          sheets={sheetList}
          active={sheet}
          controller={controller}
          labels={labels}
          editable={capabilities.sheets}
          direction={direction}
        />
      ) : null}
      <SpreadsheetStatusBar labels={labels} message={controller.message} summary={summary} locale={locale} />
      <SpreadsheetPasteDialog
        review={controller.review}
        layout={layout}
        labels={labels}
        policy={capabilities.clipboard?.pastePolicy ?? "valid-cells"}
        onConfirm={controller.confirmPaste}
        onCancel={controller.cancelPaste}
      />
    </div>
  );
}
