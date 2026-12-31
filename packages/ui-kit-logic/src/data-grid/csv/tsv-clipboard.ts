// Clipboard text for copy and paste between the grid, Excel and Google Sheets: TSV and plain text only, never
// HTML (answer 50). Pasting reads Excel's quoting (a cell with a line break, a tab or a quote is quoted, inner
// quotes doubled), any line ending, and Excel's final line ending; ragged rows are padded into a rectangle. It is
// the CSV parser with a tab delimiter, so there is one quoted-field scanner, not two.

import { z } from "zod";

import type { CsvIssue, CsvStop } from "./csv-issues";
import {
  CSV_DEFAULT_MAX_BYTES,
  CSV_DEFAULT_MAX_ROWS,
  CsvOptionsError,
  CsvParseOptionsSchema,
  CsvWriteOptionsSchema,
  type CsvFormulaGuard,
} from "./csv-options";
import { parseCsv, type CsvRow } from "./csv-parser";
import { writeCsv, type CsvWriteCell } from "./csv-writer";

/** The default most cells a paste may make, padding included: a million. */
export const TSV_CLIPBOARD_DEFAULT_MAX_CELLS = 1_000_000;

/** The limits of one paste. Padding a ragged paste multiplies its rows by its widest row, hence `maxCells`. */
export const TsvClipboardLimitsSchema = z
  .object({
    maxBytes: z.number().int().positive().default(CSV_DEFAULT_MAX_BYTES),
    maxRows: z.number().int().positive().default(CSV_DEFAULT_MAX_ROWS),
    maxCells: z.number().int().positive().default(TSV_CLIPBOARD_DEFAULT_MAX_CELLS),
  })
  .brand<"TsvClipboardLimits">();

/** What a caller passes to set paste limits: every field is optional. */
export type TsvClipboardLimitsInput = z.input<typeof TsvClipboardLimitsSchema>;

/** Valid paste limits. Only {@link createTsvClipboardLimits} (or the defaults) can make one. */
export type TsvClipboardLimits = z.output<typeof TsvClipboardLimitsSchema>;

/** Paste limits, or why they were refused. */
export type TsvClipboardLimitsResult =
  | { readonly success: true; readonly limits: TsvClipboardLimits }
  | { readonly success: false; readonly error: CsvOptionsError };

/** Builds paste limits from a caller's input. Never throws. */
export function createTsvClipboardLimits(input: TsvClipboardLimitsInput = {}): TsvClipboardLimitsResult {
  const parsed = TsvClipboardLimitsSchema.safeParse(input);
  return parsed.success
    ? { success: true, limits: parsed.data }
    : { success: false, error: new CsvOptionsError({ cause: parsed.error }) };
}

/** The default limits: the CSV ones, and a million cells. */
export const DEFAULT_TSV_CLIPBOARD_LIMITS: TsvClipboardLimits = TsvClipboardLimitsSchema.parse({});

/** Why a paste stopped: as a CSV parse does, or at the cell limit. */
export type TsvClipboardStop = CsvStop | { readonly kind: "cell-limit"; readonly limit: number };

/**
 * A paste as a rectangle: every row has `columnCount` cells, the short ones padded with empty text. `issues` holds
 * quote problems only; ragged rows are normal on a clipboard. An empty clipboard is no rows.
 */
export interface TsvClipboardGrid {
  readonly cells: readonly (readonly string[])[];
  readonly rowCount: number;
  readonly columnCount: number;
  readonly issues: readonly CsvIssue[];
  readonly stop: TsvClipboardStop;
}

/** Whether an issue matters on a clipboard: field counts do not, since a paste is padded. */
function isClipboardIssue(issue: CsvIssue): boolean {
  return issue.kind !== "too-few-fields" && issue.kind !== "too-many-fields";
}

/** A row padded to `width` cells. */
function padded(row: CsvRow, width: number): readonly string[] {
  const cells = [...row.fields];
  while (cells.length < width) cells.push("");
  return cells;
}

/** Parses clipboard text (TSV, or plain text as one column) into a rectangle. Never throws. */
export function parseTsvClipboard(text: string, limits: TsvClipboardLimits = DEFAULT_TSV_CLIPBOARD_LIMITS): TsvClipboardGrid {
  const options = CsvParseOptionsSchema.parse({
    delimiter: "\t",
    newline: "any",
    maxBytes: limits.maxBytes,
    maxRows: limits.maxRows,
  });
  const parsed = parseCsv(text, options);
  const issues = parsed.issues.filter(isClipboardIssue);
  const columnCount = parsed.rows.reduce((widest: number, row: CsvRow): number => Math.max(widest, row.fields.length), 0);
  const fits = columnCount === 0 ? parsed.rows.length : Math.floor(limits.maxCells / columnCount);
  const rows = parsed.rows.slice(0, fits);
  const stop: TsvClipboardStop = rows.length < parsed.rows.length ? { kind: "cell-limit", limit: limits.maxCells } : parsed.stop;
  const cells = rows.map((row: CsvRow): readonly string[] => padded(row, columnCount));
  return { cells, rowCount: cells.length, columnCount, issues, stop };
}

/**
 * A grid as clipboard TSV, as Excel writes it: tabs between cells, CRLF after every row, a cell quoted when it holds
 * a tab, a line break or a quote. The formula guard is off by default, so a copied formula pastes as a formula; turn
 * it on when the cells are untrusted text bound for another application.
 */
export function writeTsvClipboard(grid: readonly (readonly CsvWriteCell[])[], formulaGuard: CsvFormulaGuard = "off"): string {
  const options = CsvWriteOptionsSchema.parse({ delimiter: "\t", newline: "\r\n", trailingNewline: true, formulaGuard });
  return writeCsv({ rows: grid }, options);
}
