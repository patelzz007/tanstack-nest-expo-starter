// A small streaming CSV writer for server exports (RFC 4180, answer 38). It stays the API's own: the API is compiled
// with `nodenext` and run by Node from `dist`, and `@repo/ui-kit-logic` ships extensionless TypeScript source, which
// neither accepts. Its formula guard is the same rule as the grid's one guard
// (`packages/ui-kit-logic/src/data-grid/security/formula-guard.ts`), full-width forms included.

/** The byte order mark, so that a spreadsheet reads the file as UTF-8. */
export const CSV_BOM = "\uFEFF";
const LINE_END = "\r\n";
/** How many lines go into one chunk of the stream. */
const LINES_PER_CHUNK = 500;

/** A plain number, such as `-5` or `12.50`, which a spreadsheet reads as a number and not as a formula. */
const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u;
/**
 * What a spreadsheet takes for the start of a formula: `=`, `+`, `-`, `@`, a tab, a carriage return, or the full-width
 * `＝ ＋ － ＠`, which some spreadsheets read the same way.
 */
const FORMULA_START = /^[=+\-@\t\r＝＋－＠]/u;
/** What makes a cell need quotes. */
const NEEDS_QUOTES = /[",\r\n]|^\s|\s$/u;

/**
 * Text a spreadsheet will not run as a formula (spec §10: formula injection): a `'` in front of text that starts like
 * one, except a plain number such as `-5`. A workbook's text cells get it too.
 */
export function formulaSafeText(text: string): string {
  return FORMULA_START.test(text) && !PLAIN_NUMBER.test(text) ? `'${text}` : text;
}

/**
 * One cell as CSV: formula-safe (`formulaSafeText`), and quoted, with its quotes doubled, when it holds a comma, a
 * quote, a line break or spaces around it.
 */
export function csvCell(text: string): string {
  const safe = formulaSafeText(text);
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** One line of cells, with its line end. */
export function csvLine(cells: readonly string[]): string {
  return cells.map(csvCell).join(",") + LINE_END;
}

/** A table to write: the headings, and the rows as text, read only as the file is written. */
export interface CsvTable {
  readonly header: readonly string[];
  readonly rows: Iterable<readonly string[]>;
}

/** The text of a CSV file in chunks of lines, the byte order mark and the headings first. */
export function* csvChunks(table: CsvTable): Generator<string> {
  let chunk = CSV_BOM + csvLine(table.header);
  let lines = 1;
  for (const row of table.rows) {
    chunk += csvLine(row);
    lines += 1;
    if (lines === LINES_PER_CHUNK) {
      yield chunk;
      chunk = "";
      lines = 0;
    }
  }
  if (chunk !== "") yield chunk;
}
