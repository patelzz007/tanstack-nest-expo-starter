// The status bar's figures for the selected cells (spec §5.7): how many hold a value, and the count, sum, average,
// minimum and maximum of those that hold a number, in exact decimals so 0.1 + 0.2 sums to 0.3. A query over the
// selection: it reads cells through the caller's function and never changes anything. Bounded (spec §10): a selection
// larger than `GRID_MAX_SUMMARY_CELLS` is not summed at all.

import { itemAt } from "../../list/item-at";
import { GridDecimal } from "../decimal/decimal";
import { DEFAULT_GRID_ROUNDING_MODE } from "../decimal/rounding";
import type { FormulaValue } from "../formulas/values";
import { gridRangeBounds, gridSelectionCellCount, type GridCellSelection } from "../selection/cell-selection";
import type { GridSelectionLayout } from "../selection/selection-layout";

/** The most cells the status bar sums; past it, only the selection's size is known. */
export const GRID_MAX_SUMMARY_CELLS = 100_000;

/** Decimal places an average keeps. */
const AVERAGE_SCALE = 15;

/** The figures of a selection. Every decimal is `null` when no selected cell holds a number. */
export interface GridSelectionSummary {
  /** Cells that hold anything, errors included. */
  readonly count: number;
  /** Cells that hold a number. */
  readonly numericCount: number;
  readonly sum: GridDecimal | null;
  readonly average: GridDecimal | null;
  readonly min: GridDecimal | null;
  readonly max: GridDecimal | null;
  /** Whether the selection was too large to read; then every figure is empty. */
  readonly truncated: boolean;
}

/** The figures of nothing. */
const NOTHING: GridSelectionSummary = {
  count: 0,
  numericCount: 0,
  sum: null,
  average: null,
  min: null,
  max: null,
  truncated: false,
};

/**
 * The figures of the selected cells, each counted once even where ranges overlap. `read` gives a cell's value (a
 * formula's result for a formula cell). Logicals and text count as values, not numbers, as in Excel's status bar.
 */
export function summarizeGridSelection(
  selection: GridCellSelection | null,
  layout: GridSelectionLayout,
  read: (rowId: string, columnId: string) => FormulaValue,
): GridSelectionSummary {
  if (selection === null) {
    return NOTHING;
  }
  if (gridSelectionCellCount(selection, layout) > GRID_MAX_SUMMARY_CELLS) {
    return { ...NOTHING, truncated: true };
  }
  const seen = new Set<string>();
  let count = 0;
  const numbers: GridDecimal[] = [];
  for (const range of selection.ranges) {
    const bounds = gridRangeBounds(range, layout);
    for (let rowIndex = bounds.top; rowIndex <= bounds.bottom; rowIndex += 1) {
      const rowId = itemAt(layout.rowIds, rowIndex, "");
      for (let columnIndex = bounds.left; columnIndex <= bounds.right; columnIndex += 1) {
        const columnId = itemAt(layout.columnIds, columnIndex, "");
        const key = `${String(rowIndex)}:${String(columnIndex)}`;
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        const value = read(rowId, columnId);
        if (value.kind === "empty") {
          continue;
        }
        count += 1;
        const decimal = value.kind === "number" ? GridDecimal.parse(value.value) : null;
        if (decimal?.ok === true) {
          numbers.push(decimal.value);
        }
      }
    }
  }
  return summarize(count, numbers);
}

/** The figures of the numbers found. */
function summarize(count: number, numbers: readonly GridDecimal[]): GridSelectionSummary {
  const [first] = numbers;
  if (first === undefined) {
    return { ...NOTHING, count };
  }
  let sum = GridDecimal.zero();
  let min = first;
  let max = first;
  for (const number of numbers) {
    sum = sum.plus(number);
    min = number.compare(min) < 0 ? number : min;
    max = number.compare(max) > 0 ? number : max;
  }
  const average = sum.dividedBy(GridDecimal.fromBigInt(BigInt(numbers.length)), AVERAGE_SCALE, DEFAULT_GRID_ROUNDING_MODE);
  return { count, numericCount: numbers.length, sum, average, min, max, truncated: false };
}
