// Every word the Spreadsheet shows or announces, in one object with English defaults. A consumer passes `labels` with
// the entries it rewords; the rest keep the defaults. Sentences that carry numbers or names are functions, so a
// translation can order the words its own way.

import type { FormulaErrorReason, WorkbookCellRefusal, WorkbookColumn } from "@repo/ui-kit-logic";

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The Spreadsheet's words. */
export interface SpreadsheetLabels {
  readonly grid: string;
  readonly toolbar: string;
  readonly undo: string;
  readonly redo: string;
  readonly cut: string;
  readonly copy: string;
  readonly paste: string;
  readonly fillDown: string;
  readonly fillRight: string;
  readonly format: string;
  readonly formatGeneral: string;
  readonly formatNumber: string;
  readonly formatCurrency: string;
  readonly formatPercent: string;
  readonly formatDate: string;
  readonly negativeNumbers: string;
  readonly negativeRed: string;
  readonly nameBox: string;
  readonly formulaBar: string;
  readonly sheets: string;
  readonly addSheet: string;
  readonly sheetActions: (name: string) => string;
  readonly renameSheet: string;
  readonly removeSheet: string;
  readonly sheetName: string;
  readonly selectAll: string;
  readonly status: string;
  readonly count: string;
  readonly sum: string;
  readonly average: string;
  readonly minimum: string;
  readonly maximum: string;
  readonly tooManyCells: string;
  readonly cellEditor: (address: string) => string;
  readonly checking: string;
  readonly checkFailed: string;
  readonly saving: string;
  readonly saveFailed: string;
  readonly conflict: string;
  readonly retry: string;
  readonly keepTheirs: string;
  readonly keepMine: string;
  readonly dismiss: string;
  readonly issueRejected: (reason: string) => string;
  readonly issueConflict: (count: number) => string;
  readonly yourValue: string;
  readonly theirValue: string;
  readonly pasteTitle: string;
  readonly pasteChanges: (count: number) => string;
  readonly pasteFailures: (count: number) => string;
  readonly pasteUnchanged: (count: number) => string;
  readonly pasteClipped: (rows: number, columns: number) => string;
  readonly pasteValid: string;
  readonly pasteAll: string;
  readonly pasteBlocked: string;
  readonly cancel: string;
  readonly pasted: (count: number) => string;
  readonly cleared: (count: number) => string;
  readonly filled: (count: number) => string;
  readonly edited: (address: string) => string;
  readonly undone: string;
  readonly redone: string;
  readonly nothingToUndo: string;
  readonly nothingToRedo: string;
  readonly waitForSave: string;
  readonly cannotUndo: string;
  readonly multipleRanges: string;
  readonly pasteTooLarge: (limit: number) => string;
  readonly pasteWithKeys: (shortcut: string) => string;
  readonly copyWithKeys: (shortcut: string) => string;
  readonly unknownReference: (text: string) => string;
  readonly nameDefined: (name: string) => string;
  readonly sheetAdded: (name: string) => string;
  readonly sheetRemoved: (name: string) => string;
  readonly sheetRenamed: (name: string) => string;
  readonly sheetNameTaken: string;
  readonly sheetNameInvalid: string;
  readonly lastSheet: string;
  readonly sheetPending: string;
  /** The refusals of a Ctrl/Cmd+Enter: one message per refusing cell. */
  readonly multiEditRefused: (messages: readonly string[]) => string;
  readonly refusal: (code: WorkbookCellRefusal, column: WorkbookColumn) => string;
  readonly errorReason: (reason: FormulaErrorReason) => string;
  /** The read side of a sheet the server fills (`source`): its sort, filter and search. */
  readonly queryBar: string;
  readonly search: string;
  readonly sortBy: string;
  /** The server's own order: no sort asked. */
  readonly sheetOrder: string;
  readonly sortChoice: (header: string, direction: "asc" | "desc", numeric: boolean) => string;
  readonly filterColumn: string;
  readonly noFilter: string;
  readonly filterOperator: string;
  readonly operatorLabel: (operator: "contains" | "eq" | "gt" | "lt") => string;
  readonly filterValue: string;
  readonly filterNeedsNumber: string;
  readonly clearQuery: string;
  readonly rowsLoading: string;
  readonly rowsUpdating: string;
  readonly rowsFailed: (message: string | null) => string;
  /** How many rows the sheet shows: all that match, or the first `shown` of `total`. */
  readonly rowsShown: (shown: number, total: number | null) => string;
}

const ERROR_REASONS: Readonly<Record<FormulaErrorReason, string>> = {
  syntax: "The formula is not written correctly.",
  "too-long": "The formula is too long.",
  "too-deep": "The formula has too many nested parts.",
  "divide-by-zero": "The formula divides by zero.",
  "missing-reference": "The formula refers to a cell that no longer exists.",
  "off-grid": "The formula refers past the edge of the sheet.",
  "unknown-sheet": "The formula refers to a sheet that does not exist.",
  "unknown-function": "The formula uses a function that does not exist.",
  "unknown-name": "The formula uses a name that is not defined.",
  "wrong-type": "The formula uses a value of the wrong kind.",
  "range-in-value-position": "The formula uses a range where one value is needed.",
  "argument-count": "A function has too many or too few arguments.",
  "number-out-of-range": "The result is too large or not a number.",
  "range-too-large": "The formula reads too many cells.",
  "step-limit": "The formula takes too long to work out.",
  "function-failed": "A function could not give a value.",
  cycle: "The formula depends on its own cell.",
  literal: "The cell holds an error value.",
};

const OPERATORS: Readonly<Record<"contains" | "eq" | "gt" | "lt", string>> = {
  contains: "contains",
  eq: "is",
  gt: "is more than",
  lt: "is less than",
};

const REFUSALS: Readonly<Record<WorkbookCellRefusal, string>> = {
  "read-only": "can't be changed",
  "too-long": "is too long",
  "not-a-number": "needs a number",
  "not-a-boolean": "needs TRUE or FALSE",
  "not-a-date": "needs a date such as 2027-01-31",
};

/** "1 cell", "3 cells", "1,234 cells". */
function cells(count: number): string {
  return count === 1 ? "1 cell" : `${formatRowCount(count)} cells`;
}

/** "1 row", "3 rows". */
function rows(count: number): string {
  return count === 1 ? "1 row" : `${formatRowCount(count)} rows`;
}

/** "1 column", "3 columns". */
function columns(count: number): string {
  return count === 1 ? "1 column" : `${formatRowCount(count)} columns`;
}

/** The English words. */
export const DEFAULT_SPREADSHEET_LABELS: SpreadsheetLabels = {
  grid: "Spreadsheet",
  toolbar: "Spreadsheet tools",
  undo: "Undo",
  redo: "Redo",
  cut: "Cut",
  copy: "Copy",
  paste: "Paste",
  fillDown: "Fill down",
  fillRight: "Fill right",
  format: "Number format",
  formatGeneral: "General",
  formatNumber: "Number",
  formatCurrency: "Currency",
  formatPercent: "Percent",
  formatDate: "Date",
  negativeNumbers: "Negative numbers",
  negativeRed: "in red",
  nameBox: "Name box",
  formulaBar: "Formula bar",
  sheets: "Sheets",
  addSheet: "Add sheet",
  sheetActions: (name) => `Actions for ${name}`,
  renameSheet: "Rename",
  removeSheet: "Remove",
  sheetName: "Sheet name",
  selectAll: "Select all cells",
  status: "Selection summary",
  count: "Count",
  sum: "Sum",
  average: "Average",
  minimum: "Min",
  maximum: "Max",
  tooManyCells: "Too many cells to add up",
  cellEditor: (address) => `Edit ${address}`,
  checking: "Checking…",
  checkFailed: "The value could not be checked. Try again.",
  saving: "Saving",
  saveFailed: "Not saved",
  conflict: "Changed by someone else",
  retry: "Try again",
  keepTheirs: "Keep theirs",
  keepMine: "Keep mine",
  dismiss: "Dismiss",
  issueRejected: (reason) => `A change was not saved: ${reason}`,
  issueConflict: (count) => `Someone else changed ${cells(count)} you edited.`,
  yourValue: "Yours",
  theirValue: "Theirs",
  pasteTitle: "Check the paste",
  pasteChanges: (count) => `${cells(count)} will change.`,
  pasteFailures: (count) => `${cells(count)} can't take the pasted text.`,
  pasteUnchanged: (count) => `${cells(count)} already hold it.`,
  pasteClipped: (rowCount, columnCount) =>
    `${rows(rowCount)} and ${columns(columnCount)} fall past the edge of the sheet and are left out.`,
  pasteValid: "Paste the valid cells",
  pasteAll: "Paste",
  pasteBlocked: "Fix the copied cells first: this sheet pastes all of them or none.",
  cancel: "Cancel",
  pasted: (count) => `Pasted ${cells(count)}.`,
  cleared: (count) => `Cleared ${cells(count)}.`,
  filled: (count) => `Filled ${cells(count)}.`,
  edited: (address) => `${address} changed.`,
  undone: "Undone.",
  redone: "Redone.",
  nothingToUndo: "Nothing to undo.",
  nothingToRedo: "Nothing to redo.",
  waitForSave: "Undo waits until the last change is saved.",
  cannotUndo: "That change can't be undone here. Make a new change to reverse it.",
  multipleRanges: "Copy one range at a time.",
  pasteTooLarge: (limit) => `That paste is larger than ${formatRowCount(limit)} cells.`,
  pasteWithKeys: (shortcut) => `The browser did not allow pasting from this button. Press ${shortcut} to paste.`,
  copyWithKeys: (shortcut) => `The browser did not allow copying from this button. Press ${shortcut} to copy.`,
  unknownReference: (text) => `"${text}" is not a cell, a range or a name.`,
  nameDefined: (name) => `Named the selection ${name}.`,
  sheetAdded: (name) => `Added ${name}.`,
  sheetRemoved: (name) => `Removed ${name}.`,
  sheetRenamed: (name) => `Renamed the sheet ${name}.`,
  sheetNameTaken: "Another sheet has that name.",
  sheetNameInvalid: "Use 1 to 31 characters, none of : \\ / ? * [ ], and no ' at either end.",
  lastSheet: "A workbook keeps at least one sheet.",
  sheetPending: "Wait until the sheet's changes are saved.",
  multiEditRefused: (messages) => `${cells(messages.length)} refused the value: ${messages.slice(0, 1).join("")}`,
  refusal: (code, column) => `${column.label} ${REFUSALS[code]}.`,
  errorReason: (reason) => ERROR_REASONS[reason],
  queryBar: "Sort and filter the rows",
  search: "Search the rows",
  sortBy: "Sort by",
  sheetOrder: "Sheet order",
  sortChoice: (header, direction, numeric) =>
    numeric
      ? `${header}, ${direction === "asc" ? "smallest first" : "largest first"}`
      : `${header}, ${direction === "asc" ? "A to Z" : "Z to A"}`,
  filterColumn: "Filter by",
  noFilter: "No filter",
  filterOperator: "Condition",
  operatorLabel: (operator) => OPERATORS[operator],
  filterValue: "Filter value",
  filterNeedsNumber: "Type a number to filter by.",
  clearQuery: "Clear sort and filter",
  rowsLoading: "Loading rows…",
  rowsUpdating: "Updating rows…",
  rowsFailed: (message) =>
    message === null || message === "" ? "The rows could not be loaded." : `The rows could not be loaded: ${message}`,
  rowsShown: (shown, total) =>
    total === null || total <= shown ? `${rows(shown)}` : `The first ${rows(shown)} of ${formatRowCount(total)}`,
};

/**
 * The words of the language on screen (`pack`, a provider's `dataGrid.spreadsheet`), or the English defaults without
 * one, with the consumer's entries over them.
 */
export function resolveSpreadsheetLabels(
  labels: Partial<SpreadsheetLabels> | undefined,
  pack: SpreadsheetLabels | null = null,
): SpreadsheetLabels {
  return { ...(pack ?? DEFAULT_SPREADSHEET_LABELS), ...labels };
}
