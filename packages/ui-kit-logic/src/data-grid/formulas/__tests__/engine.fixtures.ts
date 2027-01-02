// A small workbook for the engine's tests, addressed in A1 as a person would.

import type { FormulaCellId, FormulaCommandResult, FormulaSheetDefinition } from "../commands";
import { setFormulaCellInput } from "../commands";
import { createFormulaEngine, type FormulaEngine, type FormulaEngineOptions } from "../engine";
import { readFormulaCellInput } from "../input";

/** A sheet with rows r1… and columns c1…, so that A1 is (r1, c1). */
export function sheet(id: string, name: string, rows = 5, columns = 4): FormulaSheetDefinition {
  return {
    id,
    name,
    rowIds: Array.from({ length: rows }, (_, index) => `${id}-r${String(index + 1)}`),
    columnIds: Array.from({ length: columns }, (_, index) => `${id}-c${String(index + 1)}`),
  };
}

/** A workbook of Sheet1 (`s1`) and `My Sheet` (`s2`). */
export function workbook(options: FormulaEngineOptions = {}): FormulaEngine {
  return createFormulaEngine({ sheets: [sheet("s1", "Sheet1"), sheet("s2", "My Sheet")], ...options });
}

/** The cell an address names on `sheetId`, now; throws when it names none, which a test never means. */
export function at(engine: FormulaEngine, address: string, sheetId = "s1"): FormulaCellId {
  const cell = engine.cellAt(sheetId, address);
  if (cell === null) {
    throw new Error(`${address} names no cell`);
  }
  return cell;
}

/** Types `text` into a cell, as the editor would. */
export function type(engine: FormulaEngine, address: string, text: string, sheetId = "s1"): FormulaCommandResult {
  return engine.execute(setFormulaCellInput(at(engine, address, sheetId), readFormulaCellInput(text)));
}

/** What a cell shows. */
export function show(engine: FormulaEngine, address: string, sheetId = "s1"): string {
  return engine.displayTextOf(at(engine, address, sheetId));
}

/** What the editor shows for a cell. */
export function editText(engine: FormulaEngine, address: string, sheetId = "s1"): string {
  return engine.editTextOf(at(engine, address, sheetId));
}

/** The addresses of the cells a result changed, sorted. */
export function changedAddresses(engine: FormulaEngine, result: FormulaCommandResult): string[] {
  if (!result.ok) {
    throw new Error(`the command was refused: ${result.rejection.message}`);
  }
  return result.changedCells.map((cell) => engine.addressOf(cell, true) ?? "gone").toSorted();
}

/** Runs every undo command of a result. */
export function undo(engine: FormulaEngine, result: FormulaCommandResult): void {
  if (!result.ok) {
    throw new Error(`the command was refused: ${result.rejection.message}`);
  }
  for (const command of result.undo) {
    const undone = engine.execute(command);
    if (!undone.ok) {
      throw new Error(`undo was refused: ${undone.rejection.message}`);
    }
  }
}
