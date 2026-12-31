// Shared fixtures of the import tests: parsed tables built from plain values, and text sources.

import { toDocumentValue, type CellInput, type ColumnValueType } from "../../export/document-value";
import type { FileSource, ParseContext } from "../../ports/import-ports";
import { DEFAULT_IMPORT_LIMITS, type ParsedTable } from "../parsed-table";
import { memoryFileSource } from "../source-bytes";

/** A parsed table of text-typed cells (numbers stay numbers, booleans booleans), rows numbered from 2 like a sheet. */
export function parsedTable(
  headers: readonly string[],
  rows: readonly (readonly CellInput[])[],
  type: ColumnValueType = "text",
): ParsedTable {
  return {
    headers,
    keys: headers,
    columnTypes: headers.map((): null => null),
    rows: rows.map((cells, index: number) => ({
      sourceRow: index + 2,
      cells: cells.map((cell: CellInput) => toDocumentValue(cell, type)),
    })),
  };
}

/** A UTF-8 text source. */
export function textSource(text: string, name = "data.json", mediaType = "application/json"): FileSource {
  return memoryFileSource(new TextEncoder().encode(text), name, mediaType);
}

/** A parse context with the default limits. */
export const PARSE_CONTEXT: ParseContext = { limits: DEFAULT_IMPORT_LIMITS, timeZone: "UTC" };
