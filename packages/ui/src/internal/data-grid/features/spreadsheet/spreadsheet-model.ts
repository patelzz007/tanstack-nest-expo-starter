// What the Spreadsheet is given, turned into the workbook's terms: typed records and their columns become a sheet of
// workbook columns and row snapshots. Pinned columns come first (start) and last (end), so A1 letters follow what the
// person sees.

import {
  ColumnFormatSchema,
  gridWarning,
  workbookColumn,
  type GridWarnings,
  type ColumnFormatInput,
  type GridCellValue,
  type GridRowSnapshot,
  type WorkbookCellType,
  type WorkbookColumn,
} from "@repo/ui-kit-logic";

/** Where a record sits on the sheet as shown: its row number, 1 for the first row. */
export interface SpreadsheetRowPosition {
  readonly rowNumber: number;
}

/** One column of the Spreadsheet's records. */
export interface SpreadsheetColumn<TRow> {
  readonly id: string;
  /** The column's name, shown under its letter. */
  readonly header: string;
  /**
   * The cell's value of a record: text, a number, a logical, or `null`. Formula columns hold `=` text. `position` is
   * the row the record sits on now, so a formula about its own row (`=C${rowNumber}*D${rowNumber}`) stays right after
   * the server sorts or filters the rows.
   */
  readonly accessor: (row: TRow, position: SpreadsheetRowPosition) => GridCellValue;
  /**
   * The server field a read-side sheet (`source`) sorts and filters this column by. The column's id by default, and
   * `null` (not sortable or filterable) by default for a formula column, which the browser works out.
   */
  readonly field?: string | null | undefined;
  /** What the column holds; `general` (the default) reads numbers, logicals and text as Excel does. */
  readonly type?: WorkbookCellType | undefined;
  readonly readOnly?: boolean | undefined;
  /** Whether a cell may hold a formula. */
  readonly formulas?: boolean | undefined;
  /** How values are written, from the shared formatting module. */
  readonly format?: ColumnFormatInput | undefined;
  /** Width in pixels; 120 by default. */
  readonly width?: number | undefined;
  /** Keeps the column in view at the start or the end while the rest scroll. */
  readonly pin?: "start" | "end" | undefined;
}

/** The default column width, in pixels. */
export const SPREADSHEET_COLUMN_WIDTH = 120;

/** Where a pin puts a column. */
function pinOrder(pin: "start" | "end" | undefined): number {
  if (pin === "start") {
    return 0;
  }
  return pin === "end" ? 2 : 1;
}

/** The columns in the order they show: pinned at the start, the rest, pinned at the end. */
export function orderSpreadsheetColumns<TRow>(columns: readonly SpreadsheetColumn<TRow>[]): readonly SpreadsheetColumn<TRow>[] {
  return columns.toSorted((left, right) => pinOrder(left.pin) - pinOrder(right.pin));
}

/** How many columns are pinned at each end. */
export function spreadsheetPinnedCounts<TRow>(columns: readonly SpreadsheetColumn<TRow>[]): {
  readonly start: number;
  readonly end: number;
} {
  return {
    start: columns.filter((column) => column.pin === "start").length,
    end: columns.filter((column) => column.pin === "end").length,
  };
}

/** A Spreadsheet column as the workbook's. A format that does not parse is left out with a warning: the column shows General. */
export function toWorkbookColumn<TRow>(column: SpreadsheetColumn<TRow>, warnings: GridWarnings): WorkbookColumn {
  const format = column.format === undefined ? null : ColumnFormatSchema.safeParse(column.format);
  if (format?.success === false) {
    warnings.warn(
      gridWarning("invalid-option", column.id, `Column "${column.id}" has a format that is not valid; it shows General.`),
    );
  }
  return workbookColumn(column.id, {
    label: column.header,
    type: column.type ?? "general",
    readOnly: column.readOnly ?? false,
    formulas: column.formulas ?? false,
    format: format?.success === true ? format.data : null,
  });
}

/** A record as the workbook's row snapshot, at its place on the sheet (`index` 0 is row 1). */
export function toRowSnapshot<TRow>(
  rowId: string,
  row: TRow,
  columns: readonly SpreadsheetColumn<TRow>[],
  index: number,
): GridRowSnapshot {
  const position: SpreadsheetRowPosition = { rowNumber: index + 1 };
  return { rowId, values: columns.map((column) => ({ columnId: column.id, value: column.accessor(row, position) })) };
}
