// The CSV writer, the parser's other half: rows in, text out, quoted where needed, with a choice of delimiter and
// line ending, and a guard against spreadsheet formula injection.
//
// The guard is the grid's one formula-injection guard (`data-grid/security/formula-guard.ts`), the same rule every
// writer uses: a text cell that would run as a formula gets a leading apostrophe; a plain decimal number does not.
// Typed numbers, booleans and empty cells are never touched.

import { guardFormulaText } from "../security/formula-guard";
import {
  CSV_BYTE_ORDER_MARK,
  DEFAULT_CSV_WRITE_OPTIONS,
  type CsvCell,
  type CsvFormulaGuard,
  type CsvWriteOptions,
} from "./csv-options";

/** A cell to write: text, a typed value, or nothing. */
export type CsvWriteCell = CsvCell | undefined;

/** A table to write: an optional header row, then the rows. A row needs at least one cell to survive a parse. */
export interface CsvWriteTable {
  readonly header?: readonly CsvWriteCell[];
  readonly rows: readonly (readonly CsvWriteCell[])[];
}

/**
 * A cell as text. Text goes through the guard; a finite number is written as JavaScript prints it and never guarded;
 * a non-finite number is text (`-Infinity` would read as a formula). Booleans are `true` and `false`; nothing is empty.
 */
export function csvCellText(cell: CsvWriteCell, guard: CsvFormulaGuard): string {
  if (cell === null || cell === undefined) return "";
  if (cell === true || cell === false) return cell ? "true" : "false";
  const text = String(cell);
  const isFiniteNumber = Number.isFinite(cell);
  return guard === "escape" && !isFiniteNumber ? guardFormulaText(text) : text;
}

/**
 * Whether a field must be quoted to read back the same: it holds the delimiter, the quote, a line break, the escape
 * (when it differs from the quote), starts or ends with a space, starts with a byte order mark, or is the only field
 * of the last record with no line ending after it (unquoted, it would read as no record at all).
 */
function needsQuotes(text: string, options: CsvWriteOptions, aloneAtEnd: boolean): boolean {
  if (options.quoting === "always" || (aloneAtEnd && text === "")) return true;
  const { delimiter, quote, escape } = options;
  return (
    text.includes(delimiter) ||
    text.includes(quote) ||
    text.includes(escape) ||
    text.includes("\r") ||
    text.includes("\n") ||
    text.startsWith(" ") ||
    text.endsWith(" ") ||
    text.startsWith(CSV_BYTE_ORDER_MARK)
  );
}

/** A field in quotes: the escape doubled when it differs from the quote, then each quote escaped. */
function quoteField(text: string, options: CsvWriteOptions): string {
  const { quote, escape } = options;
  const escaped =
    escape === quote
      ? text.replaceAll(quote, `${quote}${quote}`)
      : text.replaceAll(escape, `${escape}${escape}`).replaceAll(quote, `${escape}${quote}`);
  return `${quote}${escaped}${quote}`;
}

/** One record as a line, without its line ending. */
function writeRecord(cells: readonly CsvWriteCell[], options: CsvWriteOptions, isLast: boolean): string {
  const aloneAtEnd = isLast && !options.trailingNewline && cells.length === 1;
  return cells
    .map((cell: CsvWriteCell): string => {
      const text = csvCellText(cell, options.formulaGuard);
      return needsQuotes(text, options, aloneAtEnd) ? quoteField(text, options) : text;
    })
    .join(options.delimiter);
}

/** A table as CSV text. Parsing it back with the same delimiter, quote and escape gives the same fields. */
export function writeCsv(table: CsvWriteTable, options: CsvWriteOptions = DEFAULT_CSV_WRITE_OPTIONS): string {
  const records = table.header === undefined ? table.rows : [table.header, ...table.rows];
  const lines = records.map((cells: readonly CsvWriteCell[], index: number): string =>
    writeRecord(cells, options, index === records.length - 1),
  );
  const body = lines.join(options.newline);
  const ending = options.trailingNewline && lines.length > 0 ? options.newline : "";
  return `${options.byteOrderMark ? CSV_BYTE_ORDER_MARK : ""}${body}${ending}`;
}
