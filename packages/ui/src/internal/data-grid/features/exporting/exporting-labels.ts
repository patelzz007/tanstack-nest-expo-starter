// The export feature's copy, in English by default; a grid passes its own through `exporting({ labels })`.

import type { ExportFormat } from "@repo/ui-kit-logic";

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of the export menu and dialog. */
export interface ExportingLabels {
  /** The menu button's text. */
  readonly menu: string;
  /** A format's name in the menu and the dialog, such as "Excel (XLSX)". */
  readonly format: (format: ExportFormat) => string;
  /** The dialog's title, such as "Export as CSV". */
  readonly title: (format: ExportFormat) => string;
  readonly description: string;
  readonly rows: string;
  readonly currentPage: (count: number) => string;
  readonly selected: (count: number | null) => string;
  /** Why "selected rows" cannot be picked. */
  readonly nothingSelected: string;
  /** Why the selected rows need the server: everything matching is selected. */
  readonly selectedNeedsServer: string;
  readonly allMatching: (count: number | null) => string;
  readonly columns: string;
  readonly visibleColumns: (count: number) => string;
  readonly allColumns: (count: number) => string;
  readonly values: string;
  readonly formatted: string;
  readonly formattedHint: string;
  readonly raw: string;
  readonly rawHint: string;
  readonly confirm: string;
  readonly cancel: string;
  readonly close: string;
  /** Shown while the file is written. */
  readonly working: string;
  /** Stops an export in progress. */
  readonly stop: string;
  readonly done: (fileName: string, rowCount: number | null) => string;
  readonly cancelled: string;
  readonly failed: string;
  readonly retry: string;
  /** The heading of the list of what the export had to change. */
  readonly warnings: string;
}

const FORMAT_NAMES = {
  csv: "CSV",
  xlsx: "Excel (XLSX)",
  json: "JSON",
  pdf: "PDF",
} satisfies Record<ExportFormat, string>;

/** "1 row" or "3 rows". */
function rowsText(count: number): string {
  return `${formatRowCount(count)} ${count === 1 ? "row" : "rows"}`;
}

/** The English copy. */
export const DEFAULT_EXPORTING_LABELS: ExportingLabels = {
  menu: "Export",
  format: (format: ExportFormat): string => FORMAT_NAMES[format],
  title: (format: ExportFormat): string => `Export as ${FORMAT_NAMES[format]}`,
  description: "Choose what goes into the file. Only the columns you may see are exported.",
  rows: "Rows",
  currentPage: (count: number): string => `This page (${rowsText(count)})`,
  selected: (count: number | null): string => (count === null ? "Selected rows" : `Selected rows (${rowsText(count)})`),
  nothingSelected: "Select rows in the table first.",
  selectedNeedsServer: "Every matching row is selected; this table cannot export them.",
  allMatching: (count: number | null): string =>
    count === null ? "Every matching row" : `Every matching row (${rowsText(count)})`,
  columns: "Columns",
  visibleColumns: (count: number): string => `Shown columns (${formatRowCount(count)})`,
  allColumns: (count: number): string => `Every column you may see (${formatRowCount(count)})`,
  values: "Values",
  formatted: "As shown",
  formattedHint: "Dates, numbers and money as the table shows them.",
  raw: "Raw values",
  rawHint: "Numbers and dates others can calculate with.",
  confirm: "Export",
  cancel: "Cancel",
  close: "Close",
  working: "Preparing the file…",
  stop: "Stop",
  done: (fileName: string, rowCount: number | null): string =>
    rowCount === null ? `Saved ${fileName}.` : `Saved ${fileName} with ${rowsText(rowCount)}.`,
  cancelled: "The export was stopped. Nothing was saved.",
  failed: "The file could not be exported.",
  retry: "Try again",
  warnings: "Some things were changed to fit the file:",
};
