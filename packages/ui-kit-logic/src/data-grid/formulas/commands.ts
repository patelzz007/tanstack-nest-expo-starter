// The formula engine's commands (the write side) and what they return. A command is a typed object; the engine's
// handler applies it atomically and returns which cells changed and the commands that undo it, or a rejection. It
// never returns values: those are read through the engine's queries. History, undo and transactions wrap these.

import type { FormulaCellInput } from "./input";

/** A cell by its stable identity: the sheet, the row and the column. Sorting or moving rows never changes it. */
export interface FormulaCellId {
  readonly sheetId: string;
  readonly rowId: string;
  readonly columnId: string;
}

/** A sheet: its identity, its name as formulas write it, and its rows and columns in display order. */
export interface FormulaSheetDefinition {
  readonly id: string;
  readonly name: string;
  readonly rowIds: readonly string[];
  readonly columnIds: readonly string[];
}

/** One cell's new input. */
export interface FormulaCellEdit {
  readonly cell: FormulaCellId;
  readonly input: FormulaCellInput;
}

/** A named range: its name, and the A1 reference it stands for (`$B$2:$B$9`, `Rates!A1`) read on `sheetId`. */
export interface FormulaNameDefinition {
  readonly name: string;
  readonly sheetId: string;
  readonly reference: string;
}

/** Every command the engine handles. */
export type FormulaCommand =
  /** Sets the inputs of one or more cells as one atomic change (an edit, a paste, a fill, an import). */
  | { readonly kind: "set-cell-inputs"; readonly edits: readonly FormulaCellEdit[] }
  /** Puts a sheet's rows in a new order (a sort or a move); ids left out are deleted with their cells, new ids are inserted. */
  | { readonly kind: "set-row-order"; readonly sheetId: string; readonly rowIds: readonly string[] }
  /** The same for columns. */
  | { readonly kind: "set-column-order"; readonly sheetId: string; readonly columnIds: readonly string[] }
  /** Adds a sheet, at `index` in the sheet order (the end when left out). */
  | { readonly kind: "add-sheet"; readonly sheet: FormulaSheetDefinition; readonly index?: number }
  | { readonly kind: "rename-sheet"; readonly sheetId: string; readonly name: string }
  /** Removes a sheet and its cells; references to it give `#REF!` until it is added back. */
  | { readonly kind: "remove-sheet"; readonly sheetId: string }
  /** Defines a named range, or redefines one. */
  | { readonly kind: "define-name"; readonly definition: FormulaNameDefinition }
  | { readonly kind: "remove-name"; readonly name: string };

/** Why a command was refused. Nothing changed. */
export type FormulaRejectionCode =
  | "unknown-sheet"
  | "unknown-row"
  | "unknown-column"
  | "duplicate-id"
  | "invalid-sheet-name"
  | "duplicate-sheet-name"
  | "invalid-name"
  | "invalid-reference"
  | "unknown-name";

/** A refused command: the code, and a message for a developer. */
export interface FormulaRejection {
  readonly code: FormulaRejectionCode;
  readonly message: string;
}

/** What a command gives back. */
export type FormulaCommandResult =
  | {
      readonly ok: true;
      /** The cells whose input or value changed, or that were removed. */
      readonly changedCells: readonly FormulaCellId[];
      /** The commands that undo this one, to run in order. */
      readonly undo: readonly FormulaCommand[];
    }
  | { readonly ok: false; readonly rejection: FormulaRejection };

/** The command that sets one cell's input (`SetCellInput`). */
export function setFormulaCellInput(cell: FormulaCellId, input: FormulaCellInput): FormulaCommand {
  return { kind: "set-cell-inputs", edits: [{ cell, input }] };
}

/** The command that sets several cells' inputs at once, atomically. */
export function setFormulaCellInputs(edits: readonly FormulaCellEdit[]): FormulaCommand {
  return { kind: "set-cell-inputs", edits };
}

/** A rejection. */
export function formulaRejection(code: FormulaRejectionCode, message: string): FormulaCommandResult {
  return { ok: false, rejection: { code, message } };
}
