// A1 addressing as people read and write it: column letters (A, Z, AA), one-based row numbers, `$` pins, and sheet
// qualifiers (`Sheet2!`, `'My Sheet'!`). Positions inside are zero-based. Pure.

const LETTER_COUNT = 26;
const LETTER_A_CODE = "A".charCodeAt(0);
const ONE_BASED = 1;

/** `0` → `A`, `25` → `Z`, `26` → `AA`. */
export function a1ColumnLetters(columnIndex: number): string {
  let letters = "";
  let remaining = columnIndex + ONE_BASED;
  while (remaining > 0) {
    const offset = (remaining - ONE_BASED) % LETTER_COUNT;
    letters = String.fromCharCode(LETTER_A_CODE + offset) + letters;
    remaining = Math.floor((remaining - ONE_BASED) / LETTER_COUNT);
  }
  return letters;
}

/** The zero-based column index of text already checked to be column letters, either case: `A` → 0, `aa` → 26. */
export function a1ColumnIndex(letters: string): number {
  let index = 0;
  for (const letter of letters.toUpperCase()) {
    index = index * LETTER_COUNT + (letter.charCodeAt(0) - LETTER_A_CODE + ONE_BASED);
  }
  return index - ONE_BASED;
}

/** A position written as A1: `$` pins, letters and the one-based row number (column 1, row 1, pinned row → `B$2`). */
export function formatA1Position(column: number, row: number, absoluteColumn: boolean, absoluteRow: boolean): string {
  return `${absoluteColumn ? "$" : ""}${a1ColumnLetters(column)}${absoluteRow ? "$" : ""}${String(row + ONE_BASED)}`;
}

/** Text that reads as a cell reference: up to three letters, then a row number. A name or bare sheet must not look like one. */
const LOOKS_LIKE_CELL = /^[A-Za-z]{1,3}[1-9]\d{0,6}$/u;
/** A sheet name that needs no quotes: a letter or underscore, then letters, digits, underscores and dots. */
const BARE_SHEET_NAME = /^[A-Za-z_][A-Za-z0-9_.]*$/u;

/** Whether text could be read as a cell reference such as `B2` or `XFD100`. */
export function looksLikeA1Reference(text: string): boolean {
  return LOOKS_LIKE_CELL.test(text);
}

/** Whether text is a logical literal, which a sheet or a name may not be written as without quotes. */
export function isFormulaLogicalLiteral(text: string): boolean {
  const upper = text.toUpperCase();
  return upper === "TRUE" || upper === "FALSE";
}

/** `Sheet2` → `Sheet2!`; a name with spaces, punctuation or a reference's shape is quoted: `'My Sheet'!`, `'it''s'!`. */
export function formatFormulaSheetQualifier(sheetName: string): string {
  const bare = BARE_SHEET_NAME.test(sheetName) && !looksLikeA1Reference(sheetName) && !isFormulaLogicalLiteral(sheetName);
  return bare ? `${sheetName}!` : `'${sheetName.replaceAll("'", "''")}'!`;
}

/** Characters a sheet name may not hold, as in Excel. */
const SHEET_NAME_FORBIDDEN = /[:\\/?*[\]]/u;
/** The longest sheet name, as in Excel. */
const MAX_SHEET_NAME_LENGTH = 31;

/** Whether a sheet name is allowed: 1 to 31 characters, none of `: \ / ? * [ ]`, not starting or ending with `'`. */
export function isValidFormulaSheetName(name: string): boolean {
  return (
    name.trim().length > 0 &&
    name.length <= MAX_SHEET_NAME_LENGTH &&
    !SHEET_NAME_FORBIDDEN.test(name) &&
    !name.startsWith("'") &&
    !name.endsWith("'")
  );
}
