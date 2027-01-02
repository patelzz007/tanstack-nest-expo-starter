// The CSV export writer: the CSV module's `writeCsv`, plugged into the export engine's `TableExportWriter` port, so a
// CSV export goes through the same command, column permissions and file sink as XLSX, JSON and PDF. CSV is flat text:
//
// - one header row of the column headers; header-group rows are left out, with a warning;
// - the data rows only; group, subtotal and total rows are left out, with a warning, so the file imports again as
//   records;
// - raw values stay typed (numbers, booleans), dates are ISO 8601 instants in UTC (`2026-12-31T17:00:00.000Z`), and a
//   formula is written as its result, since CSV has no formulas;
// - text goes through the grid's one formula guard, and the file starts with a byte order mark so Excel reads UTF-8.

import { itemAt } from "../../list/item-at";
import { CsvWriteOptionsSchema, type CsvCell, type CsvWriteOptions } from "../csv/csv-options";
import { writeCsv } from "../csv/csv-writer";
import type { ExportWriteOptions, TableExportWriter, WrittenBytes } from "../ports/export-ports";
import { resolvedValue, type DocumentScalar } from "./document-value";
import {
  cellForExport,
  EMPTY_CELL,
  type DataDocumentRow,
  type DocumentCell,
  type DocumentRow,
  type TableDocument,
  type TransferWarning,
} from "./table-document";

/** The media type of a CSV file. */
export const CSV_MEDIA_TYPE = "text/csv;charset=utf-8";

/** How the export writes CSV: commas, CRLF, the formula guard on, and a byte order mark for Excel. */
export const CSV_EXPORT_WRITE_OPTIONS: CsvWriteOptions = CsvWriteOptionsSchema.parse({ byteOrderMark: true });

/** A scalar as a CSV cell: dates as ISO 8601 instants in UTC, empty as nothing. */
function scalarCell(value: DocumentScalar): CsvCell {
  switch (value.kind) {
    case "empty": {
      return null;
    }
    case "text": {
      return value.text;
    }
    case "number": {
      return value.number;
    }
    case "boolean": {
      return value.boolean;
    }
    case "date": {
      return new Date(value.epochMs).toISOString();
    }
  }
}

/** One row's cells, one per column, in the export's raw or formatted values; formulas as their results. */
function rowCells(document: TableDocument, cells: readonly DocumentCell[], options: ExportWriteOptions): CsvCell[] {
  return document.columns.map((_column, index: number): CsvCell =>
    scalarCell(resolvedValue(cellForExport(itemAt(cells, index, EMPTY_CELL), options.values))),
  );
}

/** Whether a row is a data row (and not a group header or a subtotal). */
function isDataRow(row: DocumentRow): row is DataDocumentRow {
  return row.kind === "data";
}

/** The warnings for what a flat CSV cannot hold. */
function flatteningWarnings(document: TableDocument, dataRows: number): TransferWarning[] {
  const warnings: TransferWarning[] = [];
  if (document.headerGroups.length > 0) {
    warnings.push({ code: "header-group-dropped", message: "CSV has one header row, so the header groups were left out." });
  }
  const summaries = document.rows.length - dataRows + (document.totals === null ? 0 : 1);
  if (summaries > 0) {
    warnings.push({
      code: "summary-rows-skipped",
      message: `${String(summaries)} group, subtotal or total row(s) were left out of the CSV, which holds records only.`,
    });
  }
  return warnings;
}

/**
 * The document as CSV text, and what was left out.
 *
 * **Design:** pure function over the CSV module's writer.
 */
export function writeCsvTable(
  document: TableDocument,
  options: ExportWriteOptions,
  writeOptions: CsvWriteOptions = CSV_EXPORT_WRITE_OPTIONS,
): { readonly text: string; readonly warnings: readonly TransferWarning[] } {
  const dataRows = document.rows.filter(isDataRow);
  const text = writeCsv(
    {
      header: document.columns.map((column): string => column.header),
      rows: dataRows.map((row: DataDocumentRow): CsvCell[] => rowCells(document, row.cells, options)),
    },
    writeOptions,
  );
  return { text, warnings: flatteningWarnings(document, dataRows.length) };
}

/**
 * The CSV writer.
 *
 * **How to use:** `executeExport(command, { writers: [csvExportWriter(), jsonExportWriter()], … })`.
 * **Design:** adapter of the `TableExportWriter` port over the CSV module; `writeOptions` picks the dialect.
 */
export function csvExportWriter(writeOptions: CsvWriteOptions = CSV_EXPORT_WRITE_OPTIONS): TableExportWriter {
  return {
    format: "csv",
    mediaType: CSV_MEDIA_TYPE,
    extension: "csv",
    write: (document: TableDocument, options: ExportWriteOptions): Promise<WrittenBytes> => {
      const { text, warnings } = writeCsvTable(document, options, writeOptions);
      return Promise.resolve({ bytes: new TextEncoder().encode(text), warnings });
    },
  };
}
