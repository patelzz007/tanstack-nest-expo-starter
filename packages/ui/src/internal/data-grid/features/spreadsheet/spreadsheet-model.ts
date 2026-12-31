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

/** One column of the Spreadsheet's records. */
export interface SpreadsheetColumn<TRow> {
  readonly id: string;
  /** The column's name, shown under its letter. */
  readonly header: string;
  /** The cell's value of a record: text, a number, a logical, or `null`. Formula columns hold `=` text. */
  readonly accessor: (row: TRow) => GridCellValue;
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

/** A record as the workbook's row snapshot. */
export function toRowSnapshot<TRow>(rowId: string, row: TRow, columns: readonly SpreadsheetColumn<TRow>[]): GridRowSnapshot {
  return { rowId, values: columns.map((column) => ({ columnId: column.id, value: column.accessor(row) })) };
}
