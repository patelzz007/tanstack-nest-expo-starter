// The CSV writer of an export: the grid engine's streaming CSV, the text of each cell, written as it is read.
import { csvChunks } from "@repo/grid-engine";

import type {
  DatasetExportCell,
  DatasetExportColumn,
  DatasetExportSheet,
  DatasetFileContent,
} from "../../application/ports/showcase-datasets.js";

/** The rows of a sheet as text. */
function* textRows(rows: Iterable<readonly DatasetExportCell[]>): Generator<string[]> {
  for (const row of rows) yield row.map((cell: DatasetExportCell): string => cell.text);
}

/** A sheet as CSV chunks, the byte order mark and the headings first. */
export function csvFile(sheet: DatasetExportSheet): DatasetFileContent {
  const header = sheet.columns.map((column: DatasetExportColumn): string => column.header);
  return { kind: "text", chunks: csvChunks({ header, rows: textRows(sheet.rows) }) };
}
