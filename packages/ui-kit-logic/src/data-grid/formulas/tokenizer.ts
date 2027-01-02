// Splits a formula's body into tokens: numbers, "text", error literals, references (sheet-qualified or not), names,
// and operators. Pure; it never throws. A reference past the grid's limits reads as a name (as Excel reads XFE1), so it
// later gives `#NAME?` rather than reaching a cell that cannot exist.

import { a1ColumnIndex } from "./a1";
import { FormulaErrorCodeSchema, type FormulaErrorCode } from "./errors";
import type { A1Reference } from "./syntax";

/** One token of a formula. */
export type FormulaToken =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "error"; readonly code: FormulaErrorCode }
  | { readonly kind: "reference"; readonly reference: A1Reference }
  | { readonly kind: "name"; readonly text: string }
  | { readonly kind: "operator"; readonly text: string };

/** How far a reference may reach. */
export interface FormulaGridSize {
  readonly maxRows: number;
  readonly maxColumns: number;
}

/** A reference's parts: the `$` pins, the column letters and the row digits. */
const CELL_PARTS = /^(?<columnPin>\$?)(?<letters>[A-Za-z]{1,3})(?<rowPin>\$?)(?<digits>[1-9]\d{0,6})$/u;

/** Reads `$B$2` on `sheet`; `null` when it lies past the grid. Only text the token pattern matched as a cell reaches here. */
function readCell(text: string, sheet: string | null, size: FormulaGridSize): A1Reference | null {
  const { columnPin = "", letters = "", rowPin = "", digits = "" } = { ...CELL_PARTS.exec(text)?.groups };
  const column = a1ColumnIndex(letters);
  const row = Number(digits) - 1;
  if (column >= size.maxColumns || row >= size.maxRows) {
    return null;
  }
  return { sheet, column, row, absoluteColumn: columnPin === "$", absoluteRow: rowPin === "$" };
}

/** `'My ''quoted'' sheet'` → `My 'quoted' sheet`. */
function unquoteSheet(quoted: string): string {
  return quoted.slice(1, -1).replaceAll("''", "'");
}

/**
 * The tokens of a formula body (the text after `=`), or `null` at the first character that belongs to no token, or a
 * number too large for a double.
 */
export function tokenizeFormula(body: string, size: FormulaGridSize): FormulaToken[] | null {
  const tokens: FormulaToken[] = [];
  let index = 0;
  while (index < body.length) {
    // A fresh literal per step: Hermes drops named groups on a reused or copied regex.
    const match =
      /\s*(?:(?<number>(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)|(?<text>"(?:[^"]|"")*")|(?<error>#(?:DIV\/0!|REF!|NAME\?|VALUE!|NUM!|CYCLE!|ERROR!))|(?:(?<quotedSheet>'(?:[^']|'')+')|(?<bareSheet>[A-Za-z_][A-Za-z0-9_.]*))!(?<sheetCell>\$?[A-Za-z]{1,3}\$?[1-9]\d{0,6})(?![A-Za-z0-9_.(!])|(?<cell>\$?[A-Za-z]{1,3}\$?[1-9]\d{0,6})(?![A-Za-z0-9_.(!])|(?<name>[A-Za-z_][A-Za-z0-9_.]*)|(?<operator><=|>=|<>|[-+*/^&=<>(),:%]))/iy;
    match.lastIndex = index;
    const found = match.exec(body);
    const [whole = ""] = found ?? [];
    const groups = found?.groups;
    if (groups === undefined || whole.length === 0) {
      return body.slice(index).trim() === "" ? tokens : null;
    }
    index = match.lastIndex;
    const token = readToken(groups, size);
    if (token === null) {
      return null;
    }
    tokens.push(token);
  }
  return tokens;
}

/** The named groups one token match can fill. */
interface TokenGroups {
  readonly number?: string;
  readonly text?: string;
  readonly error?: string;
  readonly quotedSheet?: string;
  readonly bareSheet?: string;
  readonly sheetCell?: string;
  readonly cell?: string;
  readonly name?: string;
  readonly operator?: string;
}

/** The token one match describes, or `null` for a number that does not fit a double or a sheet cell past the grid. */
function readToken(groups: TokenGroups, size: FormulaGridSize): FormulaToken | null {
  if (groups.number !== undefined) {
    const value = Number(groups.number);
    return Number.isFinite(value) ? { kind: "number", value } : null;
  }
  if (groups.text !== undefined) {
    return { kind: "text", value: groups.text.slice(1, -1).replaceAll('""', '"') };
  }
  if (groups.error !== undefined) {
    // The token pattern lists exactly the schema's codes, in either case.
    return { kind: "error", code: FormulaErrorCodeSchema.parse(groups.error.toUpperCase()) };
  }
  if (groups.sheetCell !== undefined) {
    const sheet = groups.quotedSheet === undefined ? [groups.bareSheet].join("") : unquoteSheet(groups.quotedSheet);
    const reference = readCell(groups.sheetCell, sheet, size);
    return reference === null ? null : { kind: "reference", reference };
  }
  if (groups.cell !== undefined) {
    const reference = readCell(groups.cell, null, size);
    return reference === null ? { kind: "name", text: groups.cell } : { kind: "reference", reference };
  }
  if (groups.name !== undefined) {
    return { kind: "name", text: groups.name };
  }
  // The token pattern's last alternative: an operator.
  return { kind: "operator", text: [groups.operator].join("") };
}
