// Making untrusted text safe to write into a file another program opens (spec §5.10 and §10): spreadsheet formula
// injection, characters an XML part cannot hold, formulas that reach outside the workbook, and file names. Every
// export writer applies these to text cells only, never to typed numbers (audit D4: `-5` stays the number -5).

/**
 * A text cell starting with one of these could run as a formula once a spreadsheet opens it or a person edits it:
 * `= + - @`, a tab, a carriage return (OWASP "CSV injection"), and their full-width forms, which some spreadsheets
 * fold to the ASCII ones.
 */
const FORMULA_START = /^[=+\-@\t\r＝＋－＠]/u;

/**
 * Characters XML 1.0 cannot hold (§2.2): the C0 controls other than tab, line feed and carriage return, lone
 * surrogates, and U+FFFE and U+FFFF. An XLSX part that contains one is a damaged file.
 */
const XML_UNSAFE_CHARACTERS = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

/**
 * Functions that reach outside the workbook (the network, other programs, files) or hide a link: a formula that calls
 * one is written as text, never as a formula. `|` starts a DDE call (`=cmd|' /C calc'!A0`).
 */
const UNSAFE_FORMULA =
  /\b(?:WEBSERVICE|FILTERXML|HYPERLINK|CALL|REGISTER|REGISTER\.ID|EXEC|RTD|DDE|IMPORTXML|IMPORTDATA|IMPORTHTML|IMPORTFEED|IMPORTRANGE|IMAGE)\s*\(|\|/iu;

/** Whether `text` would start a formula in a spreadsheet. */
export function isFormulaLikeText(text: string): boolean {
  return FORMULA_START.test(text);
}

/**
 * `text` as a spreadsheet will read it as text: a leading `'` when it starts like a formula (the OWASP guard). Apply it
 * to text cells only; a number is never text.
 *
 * **How to use:** `guardFormulaText("=HYPERLINK(...)")` → `"'=HYPERLINK(...)"`.
 */
export function guardFormulaText(text: string): string {
  return isFormulaLikeText(text) ? `'${text}` : text;
}

/** `text` without the characters an XML part cannot hold. */
export function withoutXmlUnsafeCharacters(text: string): string {
  return text.replace(XML_UNSAFE_CHARACTERS, "");
}

/** Whether a formula's text calls a function that reaches outside the workbook, or starts a DDE call. */
export function isUnsafeFormula(formula: string): boolean {
  return UNSAFE_FORMULA.test(formula);
}

/** Characters Windows, macOS or Linux reject in a file name, and path separators. */
const UNSAFE_FILE_NAME_CHARACTERS = /[<>:"/\\|?*]/g;
/** Code points below this are control characters (C0), never kept in a name. */
const FIRST_PRINTABLE_CODE_POINT = 0x20;
/** Runs of whitespace, folded to one space. */
const WHITESPACE_RUN = /\s+/g;
/** Leading dots, which hide a file. */
const LEADING_DOTS = /^\.+/;
/** Runs of two or more dots, which climb a folder. */
const DOT_RUNS = /\.{2,}/g;
/** The longest stem kept, so the name with its extension stays under every file system's 255-byte limit. */
const MAX_FILE_STEM_LENGTH = 120;

/**
 * The name an exported file is saved as: `name` without folders, characters a file system rejects or control
 * characters, ending in `.extension` (once) — or `export.extension` when nothing is left.
 *
 * **How to use:** `exportFileName("Q3: sales", "xlsx")` → `"Q3 sales.xlsx"`.
 */
export function exportFileName(name: string, extension: string): string {
  const suffix = `.${extension}`;
  const printable = Array.from(name)
    .filter((character: string): boolean => Number(character.codePointAt(0)) >= FIRST_PRINTABLE_CODE_POINT)
    .join("");
  const cleaned = printable.replace(UNSAFE_FILE_NAME_CHARACTERS, " ").replace(DOT_RUNS, " ").replace(WHITESPACE_RUN, " ").trim();
  const withoutSuffix = cleaned.toLowerCase().endsWith(suffix) ? cleaned.slice(0, -suffix.length) : cleaned;
  const stem = Array.from(withoutSuffix.replace(LEADING_DOTS, "").trim()).slice(0, MAX_FILE_STEM_LENGTH).join("").trim();
  return `${stem.length > 0 ? stem : "export"}${suffix}`;
}
