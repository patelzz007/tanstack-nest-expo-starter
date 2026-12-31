// The CSV writer, the parser's other half: rows in, text out, quoted where needed, with a choice of delimiter and
// line ending, and a guard against spreadsheet formula injection.
//
// The guard (OWASP, "CSV Injection"): a text cell whose first character is `=`, `+`, `-`, `@`, a tab or a CR is
// written with a leading apostrophe, so a spreadsheet shows it as text and never runs it. A text cell that is a
// plain decimal number (`-5`, `+3`, `-1.5e3`, `.5`) is left alone: a spreadsheet reads it as that number, with
// nothing to run. Typed numbers, booleans and empty cells are never touched.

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

/** The first characters that make a spreadsheet read a cell as a formula (OWASP). */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

/** A plain decimal number: an optional sign, digits with an optional fraction, an optional exponent. */
const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** The text a guarded cell starts with. */
const FORMULA_ESCAPE = "'";

/** Whether a text is a plain decimal number, which the guard leaves as it is. */
export function isPlainNumberText(text: string): boolean {
  return PLAIN_NUMBER.test(text);
}

/** Whether a text cell would run as a formula: it starts with a trigger and is not a plain number. */
export function isFormulaRisk(text: string): boolean {
  return FORMULA_TRIGGER.test(text) && !isPlainNumberText(text);
}

/** A text cell made safe to open in a spreadsheet: an apostrophe before a formula risk, anything else unchanged. */
export function guardCsvFormula(text: string): string {
  return isFormulaRisk(text) ? `${FORMULA_ESCAPE}${text}` : text;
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
  return guard === "escape" && !isFiniteNumber ? guardCsvFormula(text) : text;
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
