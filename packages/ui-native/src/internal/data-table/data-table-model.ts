// The native data table's model: the TanStack features, the public column / filter / action / props shapes, the
// styles and the small row readers.
//
// **Design:** shapes, styles and pure readers only (Single Responsibility); the hooks and the views build on them.
// Row callbacks are typed bivariantly so a `DataTable<Invoice>` keeps its row type through `React.memo`. The rows come
// from a `GridQueryPort` (#51: the server sorts, filters, searches and pages every table), so TanStack here only holds
// the header's sort, the visible and pinned columns, and the page's rows: it computes nothing.

import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import {
  DataTableCellScalarSchema,
  type DataTableCellScalar,
  type DataTableCheckboxConfig,
  type DataTableColumnPinning,
  type DataTableExportFormat,
  type DataTableRowActionTone,
  type DataTableSorting,
  type DataTableStorageAdapter,
  type GridCommandPort,
  type GridFacetPort,
  type GridIdGenerator,
  type GridQueryPort,
  type GridTransactionCommand,
  type SelectionScope,
} from "@repo/ui-kit-logic";
import {
  columnPinningFeature,
  columnVisibilityFeature,
  rowSortingFeature,
  tableFeatures,
  type Row,
  type RowData,
} from "@tanstack/react-table";
import { cva } from "class-variance-authority";
import type * as React from "react";
import { Share } from "react-native";

import type { LucideIcon } from "../../components/icon";
import type {
  DataTableEditedCell,
  DataTableExportFile,
  DataTableExporter,
  DataTableSortCycle,
  NativeDataTableLabels,
} from "../../lib/data-table";
import type { DataTablePaging } from "../../lib/data-table-query";

/** The TanStack features every native table uses, built once: no row model, since the server computes the rows. */
export const dataTableFeatures = tableFeatures({ columnPinningFeature, columnVisibilityFeature, rowSortingFeature });

export type DataTableFeatures = typeof dataTableFeatures;
/** One TanStack row of a native table. */
export type DataTableRow = Row<DataTableFeatures, RowData>;

/** A row reader, checked bivariantly so a `DataTable<Invoice>` keeps its row type through `memo` (see value-handler). */
type RowReader<TData, TResult> = { bivarianceHack(row: TData): TResult }["bivarianceHack"];
export type RowHandler<TData> = { bivarianceHack(row: TData): void }["bivarianceHack"];
type CellEditHandler<TData> = {
  bivarianceHack(rowIndex: number, columnId: string, value: DataTableEditedCell, row: TData): void;
}["bivarianceHack"];
type RowReorderHandler<TData> = { bivarianceHack(fromIndex: number, toIndex: number, rows: TData[]): void }["bivarianceHack"];
type CardRenderer<TData> = {
  bivarianceHack(row: TData, actions: readonly DataTableBoundAction[]): React.ReactNode;
}["bivarianceHack"];

/** How wide a column is when the table scrolls sideways. */
export type DataTableColumnWidth = "xs" | "sm" | "md" | "lg";

/** One column: what it is called, the value it holds, and how its cell looks. */
export interface DataTableColumn<TData> {
  /** The column's id: what filters, editing, pinning and export name. */
  readonly id: string;
  /** The server's field the column sorts and edits by. Default: its `id`. */
  readonly field?: string | undefined;
  readonly header: string;
  /** The cell's value: what the table shows, edits and exports (the server sorts and filters its own field). */
  readonly value: RowReader<TData, DataTableCellScalar>;
  /** Draws the cell (a badge, an avatar and a name). Default: the value as text. */
  readonly cell?: RowReader<TData, React.ReactNode> | undefined;
  /** Default `md`. */
  readonly width?: DataTableColumnWidth | undefined;
  /** `end` for numbers. */
  readonly align?: "start" | "end" | undefined;
  /** Whether a header press sorts by it (the server must allow sorting its field). Default `true`. */
  readonly enableSorting?: boolean | undefined;
  /** Whether the columns menu can hide it. Default `true`. */
  readonly enableHiding?: boolean | undefined;
  /** Whether the columns menu can pin it. Default `true`. */
  readonly enablePinning?: boolean | undefined;
}

/** A choice filter on one of the server's fields: its options, each an exact value. */
export interface DataTableFilter {
  /** The server's field it filters. */
  readonly key: string;
  readonly label: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}

/** A row action, in the row's ⋯ menu (an icon tile, a title and a subtitle) and on its card. */
export interface DataTableAction<TData> {
  readonly key: string;
  /** The title: what the action is ("Duplicate"). */
  readonly label: string;
  /** The subtitle under the title: what it does ("Copy this section as a draft"). Every entry has one. */
  readonly description: string;
  readonly icon?: LucideIcon | undefined;
  readonly onPress: RowHandler<TData>;
  /**
   * The icon tile's colour: a hue of the tone palette, or `destructive` for an action that removes or cannot be
   * undone. Left out, each entry takes the next hue in menu order (blue, violet, teal, green, orange).
   */
  readonly tone?: DataTableRowActionTone | undefined;
}

/** A row action bound to its row, as a card draws it. */
export interface DataTableBoundAction {
  readonly key: string;
  readonly label: string;
  readonly icon?: LucideIcon | undefined;
  readonly destructive: boolean;
  readonly onPress: () => void;
}

/** What the table shows with no rows. */
export interface DataTableEmptyState {
  readonly icon?: LucideIcon | undefined;
  readonly title?: string | undefined;
  readonly description?: string | undefined;
  readonly action?: { readonly label: string; readonly onPress: () => void } | undefined;
}

/**
 * What the table asks for when an export reaches past the rows it holds: every row the query matches (its filter,
 * search and sort), less the ones taken out of "every matching row", in these columns.
 */
export interface DataTableServerExportRequest {
  readonly format: DataTableExportFormat;
  readonly query: Pick<GridQuery, "sorting" | "filter" | "search">;
  readonly excludedIds: readonly string[];
  /** The columns' server fields, in order. */
  readonly fields: readonly string[];
  /** The file's name, without its extension. */
  readonly fileName: string;
  readonly signal: AbortSignal;
}

/** What a server export answers: a finished file (the API's CSV), or the rows for the table to write. */
export type DataTableServerExportAnswer<TData> =
  | { readonly kind: "file"; readonly file: DataTableExportFile }
  | { readonly kind: "rows"; readonly rows: readonly TData[] };

/** The consumer's server export: the table never reads every matching row itself. */
export type DataTableServerExport<TData> = {
  bivarianceHack(request: DataTableServerExportRequest): Promise<DataTableServerExportAnswer<TData>>;
}["bivarianceHack"];

export interface DataTableProps<TData extends RowData> {
  /** Where the rows come from: the server sorts, filters, searches, pages and counts them; the table shows the page. */
  readonly source: GridQueryPort<TData>;
  /** A row's stable id: selection, edits and exports address rows by it. */
  readonly getRowId: RowReader<TData, string>;
  /** The columns, in order. Keep the array stable (a module constant or a memo). */
  readonly columns: readonly DataTableColumn<TData>[];
  /** Choice filters above the rows, each on one server field. */
  readonly filters?: readonly DataTableFilter[] | undefined;
  /**
   * A filter the caller sets (a filter bar beside the table, a tree's branch), joined with AND to the choice filters.
   * A change goes back to the first page and, like any filter, resets the selection. "Clear filters" leaves it: it is
   * the caller's.
   */
  readonly filter?: GridFilterGroup | null | undefined;
  /**
   * Told the query the table sends whenever it changes (its sort, filters, search and page), so a caller can act on
   * every matching row: a bulk action over every matching row gets only the rows on screen, and the caller reads or
   * changes the rest by this query's match (less the selection's exclusions, from `onSelectionChange`).
   */
  readonly onQueryChange?: ((query: GridQuery) => void) | undefined;
  /** Counts each filter's options among the matching rows, shown beside them. */
  readonly facets?: GridFacetPort | undefined;
  /** Row actions: a ⋯ menu at each row's end, buttons on its card. */
  readonly actions?: readonly DataTableAction<TData>[] | undefined;
  /** A search field; the server decides which fields it looks in. */
  readonly searchable?: boolean | undefined;
  /** Rows per page to start with. Default 10. */
  readonly pageSize?: number | undefined;
  /** The page sizes people can pick. */
  readonly pageSizeOptions?: readonly number[] | undefined;
  /** `pages` (default): numbered pages. `infinite`: one list that reads the next page at its end. */
  readonly paging?: DataTablePaging | undefined;
  /** The sort to start with, when no saved one applies. */
  readonly initialSorting?: DataTableSorting | undefined;
  readonly title?: string | undefined;
  readonly description?: string | undefined;
  /** Draws each row as a card instead of a table row (the web's `mobileCardRender`). */
  readonly renderCard?: CardRenderer<TData> | undefined;
  /** Row checkboxes: `true`, or a config with bulk actions, a bulk delete and export. */
  readonly checkbox?: boolean | DataTableCheckboxConfig<TData, LucideIcon> | undefined;
  /**
   * The selection, controlled: rows picked by id, or every row the query matches less some (spec §5.8). It resets when
   * the filters or the search change. A bulk action on every matching row asks for the count to be confirmed first.
   */
  readonly selection?: SelectionScope | undefined;
  readonly onSelectionChange?: ((selection: SelectionScope) => void) | undefined;
  /** Exports every matching row through the consumer's API. Without it, an export holds the rows the table holds. */
  readonly serverExport?: DataTableServerExport<TData> | undefined;
  /** Hands an export on. Default: the system share sheet, with the file's text. */
  readonly exporter?: DataTableExporter | undefined;
  readonly emptyState?: DataTableEmptyState | undefined;
  /** Makes each row a button. */
  readonly onRowPress?: RowHandler<TData> | undefined;
  /** A columns menu to hide and show columns. */
  readonly enableColumnVisibility?: boolean | undefined;
  /** Lets the columns menu pin columns to the start, where they stay while the rest scroll. */
  readonly enableColumnPinning?: boolean | undefined;
  /** Remembers hidden and pinned columns, the page size and the sort under this key, in `storage`. */
  readonly persistKey?: string | undefined;
  readonly storage?: DataTableStorageAdapter | undefined;
  /** Cells edit in place: a press opens the value, done saves it. */
  readonly editable?: boolean | undefined;
  /** The columns that edit, by id. All of them when absent. */
  readonly editableColumns?: readonly string[] | undefined;
  /** Told of each edit, with the row it belongs to. */
  readonly onCellEdit?: CellEditHandler<TData> | undefined;
  /**
   * Saves each edit as a `GridTransactionCommand` (one `set-cells` on the column's field). A refusal or a conflict is
   * announced, and the table reads the row again from the source.
   */
  readonly commands?: GridCommandPort<GridTransactionCommand> | undefined;
  /** The ids of the commands. Default: this table's own counter (React Native has no `crypto.randomUUID`). */
  readonly ids?: GridIdGenerator | undefined;
  /**
   * Rows get a reorder handle: drag it, or use its move actions. The handle leads the scrolling part of each row (the
   * part that moves), after any pinned columns; a virtualised body (`virtualizeRows`) draws none.
   */
  readonly draggable?: boolean | undefined;
  /** A move, from and to positions among the rows shown, with those rows: reorder by id. */
  readonly onRowReorder?: RowReorderHandler<TData> | undefined;
  /** How long typing settles before the search is sent. Default 300 ms. */
  readonly searchDebounceMs?: number | undefined;
  /** Draws only the rows in view, in a body `maxHeight` tall: for long lists (and `paging="infinite"`). */
  readonly virtualizeRows?: boolean | undefined;
  readonly maxHeight?: number | undefined;
  readonly skeletonRows?: number | undefined;
  /** `asc-desc` (default), or `asc-desc-none` to return to the server's own order on the third press. */
  readonly sortCycle?: DataTableSortCycle | undefined;
  /** Anything more in the toolbar, after the menus. */
  readonly toolbarContent?: React.ReactNode | undefined;
  readonly labels?: Partial<NativeDataTableLabels> | undefined;
  /** Extra classes for the root, merged last. */
  readonly className?: string | undefined;
  readonly testID?: string | undefined;
}

export const dataTableVariants = cva("w-full gap-3");

export const dataTableRowVariants = cva("h-12 flex-row items-center border-b border-border", {
  variants: {
    selected: { true: "bg-surface-selected", false: "" },
    pressable: { true: "active:bg-surface-selected", false: "" },
  },
  defaultVariants: { selected: false, pressable: false },
});

export const dataTableHeaderRowVariants = cva("h-10 flex-row items-center border-b border-border bg-muted/50");

/**
 * A data cell: its `width` is where it starts, and `grow` shares any room the screen has left evenly among the data
 * cells, so the table always spans its width (the utility cells keep theirs).
 */
export const dataTableCellVariants = cva("h-full grow justify-center px-3", {
  variants: {
    width: { xs: "w-16", sm: "w-24", md: "w-36", lg: "w-52" },
    align: { start: "items-start", end: "items-end" },
  },
  defaultVariants: { width: "md", align: "start" },
});

/** The table's own narrow columns: the handle, the checkbox, the ⋯ menu. */
export const dataTableUtilityCellVariants = cva("h-full w-12 items-center justify-center");

/** The rows while a newer page is on its way: dimmed, with no animation (a fade would move under Reduce Motion). */
export const dataTableBodyVariants = cva("", {
  variants: { refetching: { true: "opacity-60", false: "" } },
  defaultVariants: { refetching: false },
});

/** The row height virtualisation lays rows out by (the `h-12` above). */
export const ROW_HEIGHT = 48;
export const DEFAULT_PAGE_SIZE = 10;
export const DEFAULT_PAGE_SIZE_OPTIONS: readonly number[] = [5, 10, 20, 50, 100];
export const DEFAULT_SKELETON_ROWS = 5;
export const DEFAULT_SEARCH_DEBOUNCE_MS = 300;
/** Formats the native share sheet can hand on as text. A PDF needs a print module the app supplies. */
export const SHAREABLE_FORMATS: readonly DataTableExportFormat[] = ["csv", "json", "xlsx"];
export const NO_FILTERS: readonly DataTableFilter[] = [];
export const NO_ACTIONS: readonly DataTableAction<RowData>[] = [];
export const NO_PINNING: DataTableColumnPinning = { start: [], end: [] };
export const NO_SORTING: DataTableSorting = [];

/** The default exporter: the system share sheet, carrying the file's text. */
export async function shareExport(file: DataTableExportFile): Promise<void> {
  await Share.share({ title: file.filename, message: file.text });
}

/** A cell scalar as text (`null` reads as empty). */
export function scalarText(value: DataTableCellScalar): string {
  return value === null ? "" : String(value);
}

/** A row's name for its controls: the first column's value. */
export function rowNameOf(row: DataTableRow, firstColumnId: string | undefined): string {
  if (firstColumnId === undefined) {
    return row.id;
  }
  return scalarText(cellValueOf(row, firstColumnId));
}

/**
 * A cell's scalar. Every column reads its value through the caller's typed `value`, so a cell always holds a scalar;
 * TanStack types `getValue` loosely, and the caught schema names the stand-in without a branch a typed column can take.
 */
export function cellValueOf(row: DataTableRow, columnId: string): DataTableCellScalar {
  return DataTableCellScalarSchema.catch(null).parse(row.getValue(columnId));
}

export type { NativeDataTableLabels };
