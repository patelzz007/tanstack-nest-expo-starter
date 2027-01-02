// The grid's one guard against spreadsheet formula injection (OWASP, "CSV Injection"), for every file it writes: CSV,
// TSV, XLSX. A text cell that a spreadsheet would read as a formula is written with a leading apostrophe, so it shows
// as text and never runs. The rule:
//
// - a text cell is a risk when it starts with `=`, `+`, `-`, `@`, a tab or a carriage return, or the full-width
//   `＝ ＋ － ＠`, which some spreadsheets fold to the ASCII ones;
// - unless the text is a plain decimal number (`-5`, `+3`, `-1.5e3`, `.5`): a spreadsheet reads that as the number,
//   with nothing to run, and guarding it would corrupt negative numbers (the audit's bug D4);
// - typed numbers, booleans and empty cells are never guarded: only text is.

/** The first characters that make a spreadsheet read a cell as a formula, with their full-width forms. */
const FORMULA_TRIGGER = /^[=+\-@\t\r＝＋－＠]/u;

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

/**
 * A text cell made safe to open in a spreadsheet: an apostrophe before a formula risk, anything else unchanged. Apply
 * it to text cells only; a number is never text.
 *
 * **How to use:** `guardFormulaText("=HYPERLINK(...)")` → `"'=HYPERLINK(...)"`; `guardFormulaText("-5")` → `"-5"`.
 */
export function guardFormulaText(text: string): string {
  return isFormulaRisk(text) ? `${FORMULA_ESCAPE}${text}` : text;
}
