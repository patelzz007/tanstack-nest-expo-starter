// Optional dynamic typing, as a field transform: numbers, booleans, and empty fields as null. Off unless a parse
// is given the transform. Plain pattern matching, never `eval`. Text that would lose information as a number stays
// text: integers past 2^53, numbers too large for a double, and integers with a leading zero (postcodes, ids).

import type { CsvCell, CsvColumn, CsvFieldTransform } from "./csv-options";

/** The character between a number's whole and fractional parts. */
export type CsvDecimalSeparator = "." | ",";

/** Which columns to type, by 0-based index or header name (all when left out), and the decimal separator. */
export interface CsvDynamicTypingConfig {
  readonly decimalSeparator: CsvDecimalSeparator;
  readonly columns?: readonly (string | number)[];
}

/** A plain decimal number with a point: an optional sign, digits, an optional fraction and exponent. */
const POINT_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** A plain decimal number with a comma. */
const COMMA_NUMBER = /^[+-]?(?:\d+(?:,\d*)?|,\d+)(?:[eE][+-]?\d+)?$/;

/** An integer part with a leading zero, which a number would drop: `007`, `-01.5`. */
const LEADING_ZERO = /^[+-]?0\d/;

/** The default: a decimal point, every column. */
const DEFAULT_TYPING: CsvDynamicTypingConfig = { decimalSeparator: "." };

/** The number a text spells, or `undefined` when it is not a plain number or would lose information as one. */
function numberOf(field: string, decimalSeparator: CsvDecimalSeparator): number | undefined {
  const pattern = decimalSeparator === "." ? POINT_NUMBER : COMMA_NUMBER;
  if (!pattern.test(field) || LEADING_ZERO.test(field)) return undefined;
  const value = Number(field.replace(",", "."));
  if (!Number.isFinite(value)) return undefined;
  return Number.isInteger(value) && !Number.isSafeInteger(value) ? undefined : value;
}

/** One field as a typed cell: empty is `null`, `true` and `false` (any case) are booleans, plain numbers are numbers. */
export function inferCsvCell(field: string, decimalSeparator: CsvDecimalSeparator = "."): CsvCell {
  if (field === "") return null;
  const lower = field.toLowerCase();
  if (lower === "true" || lower === "false") return lower === "true";
  return numberOf(field, decimalSeparator) ?? field;
}

/** Whether a column is one the config types. */
function typesColumn(config: CsvDynamicTypingConfig, column: CsvColumn): boolean {
  const columns = config.columns;
  if (columns === undefined) return true;
  return columns.includes(column.index) || (column.name !== undefined && columns.includes(column.name));
}

/** A transform that types the configured columns with {@link inferCsvCell} and leaves the others as text. */
export function csvDynamicTyping(config: CsvDynamicTypingConfig = DEFAULT_TYPING): CsvFieldTransform {
  return (field: string, column: CsvColumn): CsvCell =>
    typesColumn(config, column) ? inferCsvCell(field, config.decimalSeparator) : field;
}
