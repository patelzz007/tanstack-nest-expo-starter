// What a parse reports instead of throwing: one value per problem, each with a code (`kind`) and, where it
// belongs to a row, the row's number for an import's error download. Malformed input is recovered and reported,
// never thrown.

/**
 * A quote problem in one field. `missing-quote`: a quoted field still open at the end of the input; its text is kept
 * as written, opening quote included. `invalid-quote`: a closing quote followed by text other than a delimiter or a
 * line ending; the field is kept as written, quotes included. `row` is the data row's 1-based number, `null` in the
 * header; `record` counts every record of the file (the header, blank lines and comments too), as a spreadsheet
 * numbers its rows; `column` is 0-based.
 */
export interface CsvQuoteIssue {
  readonly kind: "missing-quote" | "invalid-quote";
  readonly row: number | null;
  readonly record: number;
  readonly column: number;
}

/** A data row with fewer or more fields than the header (or, with no header, the first data row). The row is kept. */
export interface CsvFieldCountIssue {
  readonly kind: "too-few-fields" | "too-many-fields";
  readonly row: number;
  readonly record: number;
  readonly expected: number;
  readonly actual: number;
}

/** A header name changed so that every column has its own: a repeat (`a`, `a_1`) or a reserved object key. */
export interface CsvHeaderIssue {
  readonly kind: "renamed-header";
  readonly column: number;
  readonly from: string;
  readonly to: string;
  readonly reason: "duplicate" | "reserved";
}

/** No candidate split the first records consistently, so the parse fell back to `fallback`. */
export interface CsvDelimiterIssue {
  readonly kind: "undetectable-delimiter";
  readonly fallback: string;
}

/** The parse stopped at a limit: more data rows than `limit`, or more bytes than `limit`. The rows before it stay. */
export interface CsvLimitIssue {
  readonly kind: "row-limit" | "byte-limit";
  readonly limit: number;
}

/** Everything a parse can report. */
export type CsvIssue = CsvQuoteIssue | CsvFieldCountIssue | CsvHeaderIssue | CsvDelimiterIssue | CsvLimitIssue;

/**
 * Why a parse stopped: the input ended, the preview had its rows, a limit was passed, or the caller aborted.
 * Anything but `complete` means the rows are not the whole file.
 */
export type CsvStop =
  | { readonly kind: "complete" }
  | { readonly kind: "preview"; readonly rows: number }
  | { readonly kind: "row-limit"; readonly limit: number }
  | { readonly kind: "byte-limit"; readonly limit: number }
  | { readonly kind: "aborted" };
