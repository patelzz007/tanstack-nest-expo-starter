// Copy and fill semantics: a formula moved by whole rows and columns, as a fill, a copy or a paste moves it. Relative
// references move with it, `$`-pinned parts stay, and a reference shifted off the grid becomes `#REF!` (as Excel
// rewrites it). Works on A1 text, so the caller passes positions in the current display order. Pure.

import { DEFAULT_FORMULA_LIMITS, type FormulaLimits } from "./limits";
import { parseFormula } from "./parser";
import { printA1Formula } from "./printer";
import { mapFormulaReferences, type A1FormulaExpression, type A1Reference } from "./syntax";

/** How far a formula moves: whole rows down (negative: up) and columns right (negative: left). */
export interface FormulaOffset {
  readonly rows: number;
  readonly columns: number;
}

/** A reference shifted off the grid. */
const OFF_GRID: A1FormulaExpression = { kind: "error", code: "#REF!" };

/** One reference moved by `offset`, or `null` when it leaves the grid. */
function shiftReference(reference: A1Reference, offset: FormulaOffset, limits: FormulaLimits): A1Reference | null {
  const column = reference.absoluteColumn ? reference.column : reference.column + offset.columns;
  const row = reference.absoluteRow ? reference.row : reference.row + offset.rows;
  const onGrid = column >= 0 && row >= 0 && column < limits.maxColumns && row < limits.maxRows;
  return onGrid ? { ...reference, column, row } : null;
}

/** A parsed formula moved by `offset`. */
export function offsetFormulaExpression(
  expression: A1FormulaExpression,
  offset: FormulaOffset,
  limits: FormulaLimits = DEFAULT_FORMULA_LIMITS,
): A1FormulaExpression {
  return mapFormulaReferences<A1Reference, A1Reference>(
    expression,
    (reference) => {
      const moved = shiftReference(reference, offset, limits);
      return moved === null ? OFF_GRID : { kind: "reference", reference: moved };
    },
    (start, end) => {
      const movedStart = shiftReference(start, offset, limits);
      const movedEnd = shiftReference(end, offset, limits);
      return movedStart === null || movedEnd === null ? OFF_GRID : { kind: "range", start: movedStart, end: movedEnd };
    },
  );
}

/**
 * Formula text moved by `offset`, as a fill or a paste writes it into another cell. Text that does not parse as a
 * formula (plain text, or a broken formula) comes back unchanged.
 */
export function offsetFormulaText(text: string, offset: FormulaOffset, limits: FormulaLimits = DEFAULT_FORMULA_LIMITS): string {
  const parsed = parseFormula(text, limits);
  return parsed.ok ? printA1Formula(offsetFormulaExpression(parsed.expression, offset, limits)) : text;
}
