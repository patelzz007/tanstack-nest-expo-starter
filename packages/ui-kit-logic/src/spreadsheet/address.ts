// A1 addressing, shared by the web and native spreadsheets: column letters (A, Z, AA), cell references (B2) and
// ranges (A1:C4). Zero-based indexes inside, letters and one-based row numbers outside. Pure. The column letters come
// from the data grid's formula module, which replaces this one in Phase 13 of #51.

import { a1ColumnIndex, a1ColumnLetters } from "../data-grid/formulas/a1";

/** A cell by its zero-based column and row index. */
export interface SpreadsheetCellRef {
  readonly column: number;
  readonly row: number;
}

/** A rectangle of cells, both corners included, normalised so `start` is the top-left one. */
export interface SpreadsheetRangeRef {
  readonly start: SpreadsheetCellRef;
  readonly end: SpreadsheetCellRef;
}

const ONE_BASED = 1;
const CELL_REF = /^(?<letters>[A-Za-z]+)(?<digits>[1-9]\d*)$/u;
const COLUMN_LETTERS = /^[A-Za-z]+$/u;

/** `0` → `A`, `25` → `Z`, `26` → `AA`. */
export function spreadsheetColumnLetters(columnIndex: number): string {
  return a1ColumnLetters(columnIndex);
}

/** `A` → `0`, `AA` → `26`, lower case too; `null` for text that is not column letters. */
export function spreadsheetColumnIndex(letters: string): number | null {
  return COLUMN_LETTERS.test(letters) ? a1ColumnIndex(letters) : null;
}

/** `B2` → column 1, row 1; `null` for text that is not a cell reference. */
export function parseSpreadsheetCellRef(text: string): SpreadsheetCellRef | null {
  const groups = CELL_REF.exec(text.trim())?.groups;
  if (groups === undefined) {
    return null;
  }
  // The pattern requires both parts, and its letters are column letters.
  return spreadsheetCellRefOf([groups.letters].join(""), [groups.digits].join(""));
}

/** The cell that already-checked column `letters` and row `digits` name (`"B"`, `"2"` → column 1, row 1). */
export function spreadsheetCellRefOf(letters: string, digits: string): SpreadsheetCellRef {
  return { column: a1ColumnIndex(letters), row: Number(digits) - ONE_BASED };
}

/** Column 1, row 1 → `B2`. */
export function formatSpreadsheetCellRef(ref: SpreadsheetCellRef): string {
  return `${spreadsheetColumnLetters(ref.column)}${String(ref.row + ONE_BASED)}`;
}

/** `A1:C4` (either corner first) → the normalised range; a single cell `B2` is a one-cell range; `null` otherwise. */
export function parseSpreadsheetRangeRef(text: string): SpreadsheetRangeRef | null {
  const [first, second, ...rest] = text.split(":");
  if (first === undefined || rest.length > 0) {
    return null;
  }
  const a = parseSpreadsheetCellRef(first);
  const b = second === undefined ? a : parseSpreadsheetCellRef(second);
  if (a === null || b === null) {
    return null;
  }
  return {
    start: { column: Math.min(a.column, b.column), row: Math.min(a.row, b.row) },
    end: { column: Math.max(a.column, b.column), row: Math.max(a.row, b.row) },
  };
}

/** Every cell of a range, row by row, left to right. */
export function spreadsheetRangeCells(range: SpreadsheetRangeRef): SpreadsheetCellRef[] {
  const cells: SpreadsheetCellRef[] = [];
  for (let row = range.start.row; row <= range.end.row; row += 1) {
    for (let column = range.start.column; column <= range.end.column; column += 1) {
      cells.push({ column, row });
    }
  }
  return cells;
}

/** A cell moved by whole rows and columns, as a filled or pasted formula's relative reference moves; `null` off the sheet. */
export function offsetSpreadsheetCellRef(ref: SpreadsheetCellRef, rows: number, columns: number): SpreadsheetCellRef | null {
  const moved = { column: ref.column + columns, row: ref.row + rows };
  return moved.column < 0 || moved.row < 0 ? null : moved;
}
