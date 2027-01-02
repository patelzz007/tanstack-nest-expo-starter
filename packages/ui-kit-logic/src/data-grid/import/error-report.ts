// The import's error report: one row per row-level error (the file's row number, the field, the problem and its
// message) followed by that row's original values, so a person can fix the file and import it again. It is a table
// document, so any export writer downloads it (JSON here; CSV and XLSX through the same writers).

import { defaultValueText, type DocumentValue } from "../export/document-value";
import {
  createTableDocument,
  type DocumentCell,
  type DocumentColumn,
  type DocumentRow,
  type TableDocument,
} from "../export/table-document";
import type { ParsedRow, ParsedTable } from "./parsed-table";
import type { RowError } from "./row-validation";

/** The report's own column headers; English by default, replaced for other languages. */
export interface ErrorReportLabels {
  readonly title: string;
  readonly row: string;
  readonly field: string;
  readonly problem: string;
  readonly message: string;
}

/** The English labels. */
export const DEFAULT_ERROR_REPORT_LABELS: ErrorReportLabels = {
  title: "Import errors",
  row: "Row",
  field: "Field",
  problem: "Problem",
  message: "Message",
};

/** A text cell. */
function textCell(text: string): DocumentCell {
  return { value: text.length === 0 ? { kind: "empty" } : { kind: "text", text }, text };
}

/** A column of the report. */
function column(id: string, header: string, type: DocumentColumn["type"]): DocumentColumn {
  return { id, header, type, widthHint: null, formulas: false };
}

/**
 * The error report of an import, as a table document.
 *
 * **How to use:** `jsonExportWriter().write(buildImportErrorReport(table, result.errors), options)`, then save it.
 * **Design:** pure function; the source rows are looked up by row number in a `Map`.
 */
export function buildImportErrorReport(
  table: ParsedTable,
  errors: readonly RowError[],
  labels: ErrorReportLabels = DEFAULT_ERROR_REPORT_LABELS,
): TableDocument {
  const bySourceRow = new Map(table.rows.map((row: ParsedRow): [number, ParsedRow] => [row.sourceRow, row]));
  const columns: DocumentColumn[] = [
    column("error-row", labels.row, "number"),
    column("error-field", labels.field, "text"),
    column("error-problem", labels.problem, "text"),
    column("error-message", labels.message, "text"),
    ...table.headers.map((header: string, index: number): DocumentColumn =>
      column(`source-${String(index + 1)}`, header, "text"),
    ),
  ];
  const rows = errors.map((error: RowError, index: number): DocumentRow => {
    const source = bySourceRow.get(error.sourceRow);
    return {
      kind: "data",
      id: `error-${String(index + 1)}`,
      depth: 0,
      cells: [
        { value: { kind: "number", number: error.sourceRow }, text: String(error.sourceRow) },
        textCell(error.fieldId ?? ""),
        textCell(error.code),
        textCell(error.message),
        ...table.headers.map((_header: string, cellIndex: number): DocumentCell => {
          const value: DocumentValue = source?.cells.at(cellIndex) ?? { kind: "empty" };
          return { value, text: defaultValueText(value) };
        }),
      ],
    };
  });
  return createTableDocument({ title: labels.title, columns, rows }).document;
}
