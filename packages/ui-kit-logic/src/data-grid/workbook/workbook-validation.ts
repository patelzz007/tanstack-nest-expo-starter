// Validation of what people type and paste (spec §5.7 "Editing" and "Clipboard"). Each cell's text goes through its
// column first (a number column takes numbers), then through the consumer's validator port, synchronously for edits,
// pastes and fills, and asynchronously (the server's check) for edits of the columns it names. The domain decides what
// is valid; the view only words the column's refusals and shows the messages.

import { itemAt } from "../../list/item-at";
import { mapValue } from "../../list/map-value";
import type { GridCallOptions } from "../ports/grid-ports";
import type { GridCellSelection, GridRangeBounds } from "../selection/cell-selection";
import { activeGridRange, gridRangeBounds } from "../selection/cell-selection";
import type { GridCellBlock } from "../selection/cell-selection";
import type { GridSelectionLayout } from "../selection/selection-layout";
import type { GridCellValidator, GridPasteValidation } from "../transactions/clipboard";
import type { GridCellWrite, GridCommand } from "../transactions/commands";
import type { GridEditCheck } from "../transactions/edit-session";
import type { GridCellValue } from "../transactions/record-model";
import type { SpreadsheetWorkbook } from "./workbook";
import { parseWorkbookCellText, type WorkbookCellRefusal, type WorkbookColumn } from "./workbook-column";

/** What the consumer's validator is asked about one cell. */
export interface SpreadsheetValidationInput {
  readonly sheetId: string;
  readonly rowId: string;
  readonly columnId: string;
  /** The value the column made of the text. */
  readonly value: GridCellValue;
  readonly text: string;
}

/** The validator's answer. */
export type SpreadsheetValidationResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

/** The consumer's validator port: rules the columns' types cannot know (a budget line cannot be negative). */
export interface SpreadsheetCellValidator {
  /** A synchronous rule, for edits, pastes and fills. */
  readonly validate?: ((input: SpreadsheetValidationInput) => SpreadsheetValidationResult) | undefined;
  /** A rule only the server can check (a code that must exist), for edits of `asyncColumns`. */
  readonly validateAsync?:
    | ((input: SpreadsheetValidationInput, options: GridCallOptions) => Promise<SpreadsheetValidationResult>)
    | undefined;
  /** The columns `validateAsync` checks. */
  readonly asyncColumns?: readonly string[] | undefined;
}

/** How the view words a column's refusal ("Enter a number"). */
export type WorkbookRefusalWords = (code: WorkbookCellRefusal, column: WorkbookColumn) => string;

/** Where a paste's text came from, when it was copied from this workbook: its formulas move by the distance. */
export interface WorkbookPasteOrigin {
  /** The copied block's first cell. */
  readonly rowIndex: number;
  readonly columnIndex: number;
  readonly height: number;
  readonly width: number;
  /** The paste's first cell. */
  readonly target: { readonly top: number; readonly left: number };
}

/**
 * One cell's text as its value, through the column and then the consumer's synchronous rule. A cell of a column the
 * sheet does not have is read-only.
 */
export function checkWorkbookCell(
  workbook: SpreadsheetWorkbook,
  sheetId: string,
  cell: { readonly rowId: string; readonly columnId: string },
  text: string,
  words: WorkbookRefusalWords,
  validator?: SpreadsheetCellValidator,
): GridPasteValidation {
  const column = workbook.column(sheetId, cell.columnId);
  if (column === null) {
    return { ok: false, reason: "readonly", message: "" };
  }
  const parsed = parseWorkbookCellText(column, text);
  if (!parsed.ok) {
    return { ok: false, reason: parsed.code === "read-only" ? "readonly" : "invalid", message: words(parsed.code, column) };
  }
  const rule = validator?.validate?.({ sheetId, rowId: cell.rowId, columnId: cell.columnId, value: parsed.value, text });
  return rule === undefined || rule.ok
    ? { ok: true, value: parsed.value }
    : { ok: false, reason: "invalid", message: rule.message };
}

/**
 * The paste validator of a sheet. With `origin`, text copied from this workbook keeps its formulas' meaning: each one
 * moves by the distance from the cell it was copied from, as in Excel.
 */
export function workbookPasteValidator(
  workbook: SpreadsheetWorkbook,
  sheetId: string,
  layout: GridSelectionLayout,
  words: WorkbookRefusalWords,
  validator?: SpreadsheetCellValidator,
  origin?: WorkbookPasteOrigin,
): GridCellValidator {
  return {
    parse: ({ rowId, columnId, text }): GridPasteValidation => {
      const rowIndex = mapValue(layout.rowIndexById, rowId, 0);
      const columnIndex = mapValue(layout.columnIndexById, columnId, 0);
      const moved =
        origin === undefined || !text.startsWith("=")
          ? text
          : workbook.shiftFormula(text, {
              rows: rowIndex - (origin.rowIndex + ((rowIndex - origin.target.top) % origin.height)),
              columns: columnIndex - (origin.columnIndex + ((columnIndex - origin.target.left) % origin.width)),
            });
      return checkWorkbookCell(workbook, sheetId, { rowId, columnId }, moved, words, validator);
    },
  };
}

/** The check an edit session runs on a draft: the column, the synchronous rule, then whether the server must check it. */
export function workbookEditCheck(
  workbook: SpreadsheetWorkbook,
  sheetId: string,
  cell: { readonly rowId: string; readonly columnId: string },
  words: WorkbookRefusalWords,
  validator?: SpreadsheetCellValidator,
): (draft: string) => GridEditCheck {
  return (draft: string): GridEditCheck => {
    const checked = checkWorkbookCell(workbook, sheetId, cell, draft, words, validator);
    if (!checked.ok) {
      return { kind: "invalid", message: checked.message };
    }
    const remote = validator?.validateAsync !== undefined && (validator.asyncColumns ?? []).includes(cell.columnId);
    return remote ? { kind: "async" } : { kind: "valid", value: checked.value };
  };
}

/** What entering one draft into every selected cell (Ctrl/Cmd+Enter) gives: the command, or the cells that refuse it. */
export type WorkbookMultiEdit =
  | { readonly ok: true; readonly command: GridCommand }
  | {
      readonly ok: false;
      readonly failures: readonly { readonly rowId: string; readonly columnId: string; readonly message: string }[];
    };

/**
 * The draft entered into every cell of the active range, as one SetCells command. A formula moves with each cell, as
 * Excel's Ctrl+Enter does. When any cell refuses, nothing is written and the refusals are given, so the editor can stay
 * open with them.
 */
export function workbookMultiEdit(
  workbook: SpreadsheetWorkbook,
  sheetId: string,
  selection: GridCellSelection,
  layout: GridSelectionLayout,
  draft: string,
  words: WorkbookRefusalWords,
  validator?: SpreadsheetCellValidator,
): WorkbookMultiEdit {
  const bounds: GridRangeBounds = gridRangeBounds(activeGridRange(selection), layout);
  const { active } = selection;
  const cells: GridCellWrite[] = [];
  const failures: { rowId: string; columnId: string; message: string }[] = [];
  for (let rowIndex = bounds.top; rowIndex <= bounds.bottom; rowIndex += 1) {
    const rowId = itemAt(layout.rowIds, rowIndex, "");
    for (let columnIndex = bounds.left; columnIndex <= bounds.right; columnIndex += 1) {
      const columnId = itemAt(layout.columnIds, columnIndex, "");
      const text = draft.startsWith("=")
        ? workbook.shiftFormula(draft, { rows: rowIndex - active.rowIndex, columns: columnIndex - active.columnIndex })
        : draft;
      const checked = checkWorkbookCell(workbook, sheetId, { rowId, columnId }, text, words, validator);
      if (checked.ok) {
        cells.push({ rowId, columnId, value: checked.value });
      } else {
        failures.push({ rowId, columnId, message: checked.message });
      }
    }
  }
  return failures.length > 0 ? { ok: false, failures } : { ok: true, command: { type: "set-cells", cells } };
}

/** What the consumer's asynchronous rule is asked about a draft: the value the column makes of it, or `null`. */
export function workbookValidationInput(
  workbook: SpreadsheetWorkbook,
  sheetId: string,
  cell: { readonly rowId: string; readonly columnId: string },
  text: string,
): SpreadsheetValidationInput {
  const column = workbook.column(sheetId, cell.columnId);
  const parsed = column === null ? null : parseWorkbookCellText(column, text);
  return { sheetId, rowId: cell.rowId, columnId: cell.columnId, text, value: parsed?.ok === true ? parsed.value : null };
}

/** A block without its read-only columns: what Delete clears. */
export function workbookWritableBlock(workbook: SpreadsheetWorkbook, sheetId: string, block: GridCellBlock): GridCellBlock {
  return {
    rowIds: block.rowIds,
    columnIds: block.columnIds.filter((columnId) => workbook.column(sheetId, columnId)?.readOnly === false),
  };
}

/** The columns a command writes to. */
function writtenColumns(command: GridCommand): readonly string[] {
  switch (command.type) {
    case "set-cells":
    case "clear-cells":
    case "paste-cells":
      return command.cells.map((cell) => cell.columnId);
    case "fill-range":
      return command.target.columnIds;
    default:
      return [];
  }
}

/** The first read-only column a command would write to, or `null`: a fill over a read-only column is refused whole. */
export function workbookReadOnlyColumnOf(
  workbook: SpreadsheetWorkbook,
  sheetId: string,
  command: GridCommand,
): WorkbookColumn | null {
  for (const columnId of writtenColumns(command)) {
    const column = workbook.column(sheetId, columnId);
    if (column?.readOnly === true) {
      return column;
    }
  }
  return null;
}
