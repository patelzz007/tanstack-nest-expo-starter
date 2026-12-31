// A one-sheet A1 harness for the evaluator's tests: cells by address, names by upper-case name.

import { formatA1Position } from "../a1";
import { formulaError } from "../errors";
import { evaluateFormula, type FormulaCellsOutcome, type FormulaEvaluationContext } from "../evaluator";
import { DEFAULT_FORMULA_FUNCTIONS, type FormulaFunctionRegistry } from "../functions";
import { resolveFormulaLimits, type FormulaLimitsInput } from "../limits";
import { parseFormula } from "../parser";
import type { A1Reference } from "../syntax";
import { EMPTY_FORMULA_VALUE, formatFormulaValue, type FormulaValue } from "../values";

/** Where a name points, as A1 corners. */
export interface A1Name {
  readonly start: A1Reference;
  readonly end: A1Reference;
}

/** What one harness sheet holds. */
export interface A1Sheet {
  readonly cells?: ReadonlyMap<string, FormulaValue>;
  readonly names?: ReadonlyMap<string, A1Name>;
  readonly functions?: FormulaFunctionRegistry;
  readonly limits?: FormulaLimitsInput;
}

/** The address of a reference on the harness sheet: a sheet-qualified one points nowhere. */
function addressOf(reference: A1Reference): string | null {
  return reference.sheet === null ? formatA1Position(reference.column, reference.row, false, false) : null;
}

/** The evaluation context of one harness sheet. */
export function a1Context(sheet: A1Sheet = {}): FormulaEvaluationContext<A1Reference> {
  const cells = sheet.cells ?? new Map<string, FormulaValue>();
  const limits = resolveFormulaLimits(sheet.limits);
  const valueOf = (reference: A1Reference): FormulaValue => {
    const address = addressOf(reference);
    return address === null ? formulaError("#REF!", "unknown-sheet") : (cells.get(address) ?? EMPTY_FORMULA_VALUE);
  };
  const cellsOf = (start: A1Reference, end: A1Reference): FormulaCellsOutcome => {
    const rows = Math.abs(end.row - start.row) + 1;
    const columns = Math.abs(end.column - start.column) + 1;
    if (rows * columns > limits.maxRangeCells) {
      return formulaError("#NUM!", "range-too-large");
    }
    const values: FormulaValue[] = [];
    for (let row = Math.min(start.row, end.row); row < Math.min(start.row, end.row) + rows; row += 1) {
      for (let column = Math.min(start.column, end.column); column < Math.min(start.column, end.column) + columns; column += 1) {
        values.push(valueOf({ ...start, row, column }));
      }
    }
    return { kind: "cells", rows, columns, values };
  };
  return {
    valueOf,
    cellsOf,
    cellsOfName: (name) => {
      const target = sheet.names?.get(name.toUpperCase());
      return target === undefined ? formulaError("#NAME?", "unknown-name") : cellsOf(target.start, target.end);
    },
    functions: sheet.functions ?? DEFAULT_FORMULA_FUNCTIONS,
    limits,
  };
}

/** Works one formula out on a harness sheet and shows the result as a cell would; a parse failure shows its reason. */
export function evaluateA1(text: string, sheet: A1Sheet = {}): string {
  const context = a1Context(sheet);
  const parsed = parseFormula(text, context.limits);
  return parsed.ok ? formatFormulaValue(evaluateFormula(parsed.expression, context)) : `parse: ${parsed.reason}`;
}

/** The value of one formula on a harness sheet. */
export function evaluateA1Value(text: string, sheet: A1Sheet = {}): FormulaValue {
  const context = a1Context(sheet);
  const parsed = parseFormula(text, context.limits);
  return parsed.ok ? evaluateFormula(parsed.expression, context) : formulaError("#ERROR!", parsed.reason);
}
