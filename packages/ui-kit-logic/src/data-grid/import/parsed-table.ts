// What every import parser produces, whatever the file: the column headers (and the keys the source used for them),
// any column types the file declared, and the rows of typed cell values, each with the row number it had in the file
// so an error report can point at it. The CSV, JSON and XLSX parsers all end here; mapping, inference and validation
// start here. The limits every import obeys live here too (answer 49: 100 MB and 500,000 rows by default).

import { z } from "zod";

import { ColumnValueTypeSchema, DocumentValueSchema, type ColumnValueType, type DocumentValue } from "../export/document-value";

/** The kinds of content the grid imports, as sniffed from the bytes (never from the name or the media type). */
export const ImportContentKindSchema = z.enum(["xlsx", "json", "text"]);

/** The kinds of content the grid imports. `text` is delimited text (CSV, TSV), read by the CSV module. */
export type ImportContentKind = z.output<typeof ImportContentKindSchema>;

/** One row of a parsed file: its 1-based row number in the file, and one value per column. */
export interface ParsedRow {
  readonly sourceRow: number;
  readonly cells: readonly DocumentValue[];
}

/** A parsed file. `keys` are what the file names its columns by (JSON ids); `columnTypes` are declared types, or `null`. */
export interface ParsedTable {
  readonly headers: readonly string[];
  readonly keys: readonly string[];
  readonly columnTypes: readonly (ColumnValueType | null)[];
  readonly rows: readonly ParsedRow[];
}

/** A parsed table, checked: what a Web Worker sends back is parsed with this before it is used. */
export const ParsedTableSchema = z.object({
  headers: z.array(z.string()),
  keys: z.array(z.string()),
  columnTypes: z.array(ColumnValueTypeSchema.nullable()),
  rows: z.array(z.object({ sourceRow: z.number().int().min(1), cells: z.array(DocumentValueSchema) })),
});

const BYTES_PER_MEBIBYTE = 1024 * 1024;
/** The largest file imported by default: 100 MB (answer 49). */
export const DEFAULT_IMPORT_MAX_BYTES = 100 * BYTES_PER_MEBIBYTE;
/** The most rows imported by default (answer 49). */
export const DEFAULT_IMPORT_MAX_ROWS = 500_000;
/** The most columns imported by default. */
export const DEFAULT_IMPORT_MAX_COLUMNS = 1000;

/** The limits of one import. Each is configurable; a limit reached is an error, never a silent truncation. */
export const ImportLimitsSchema = z.object({
  maxBytes: z.number().int().positive().default(DEFAULT_IMPORT_MAX_BYTES),
  maxRows: z.number().int().positive().default(DEFAULT_IMPORT_MAX_ROWS),
  maxColumns: z.number().int().positive().default(DEFAULT_IMPORT_MAX_COLUMNS),
});

/** The limits of one import. */
export type ImportLimits = z.output<typeof ImportLimitsSchema>;

/** The limits a consumer may give: any left out takes its default. */
export type ImportLimitsInput = z.input<typeof ImportLimitsSchema>;

/** The default limits. */
export const DEFAULT_IMPORT_LIMITS: ImportLimits = ImportLimitsSchema.parse({});

/** Why a parsed table breaks a limit, or `null` when it keeps them. */
export function limitBreach(
  table: ParsedTable,
  limits: ImportLimits,
): { readonly code: string; readonly message: string } | null {
  if (table.rows.length > limits.maxRows) {
    return {
      code: "too-many-rows",
      message: `The file has more than ${String(limits.maxRows)} rows, the most one import takes.`,
    };
  }
  if (table.headers.length > limits.maxColumns) {
    return {
      code: "too-many-columns",
      message: `The file has more than ${String(limits.maxColumns)} columns, the most one import takes.`,
    };
  }
  return null;
}

/** The text of a header cell that has none: `Column 3`. */
export function fallbackHeader(index: number): string {
  return `Column ${String(index + 1)}`;
}

/** Headers made unique (`Name`, `Name (2)`), and whether any had to be renamed. */
export function uniqueHeaders(headers: readonly string[]): { readonly headers: readonly string[]; readonly renamed: boolean } {
  const seen = new Set<string>();
  let renamed = false;
  const unique = headers.map((header: string): string => {
    let candidate = header;
    for (let copy = 2; seen.has(candidate.toLowerCase()); copy += 1) {
      candidate = `${header} (${String(copy)})`;
      renamed = true;
    }
    seen.add(candidate.toLowerCase());
    return candidate;
  });
  return { headers: unique, renamed };
}
