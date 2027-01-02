// Benchmarks of the formula engine (answer 46, spec §5.11): a full calculation of 10,000 formula cells, a full
// recalculation after the rows are reordered, and the incremental recalculation one edit starts down a dependency chain.
// Results in packages/ui/docs/data-grid/PERFORMANCE.md.

import { describe } from "vite-plus/test";

import { benchmark } from "../../../../test/data-grid/bench-fixtures";
import { setFormulaCellInput, type FormulaCellEdit, type FormulaCellId, type FormulaSheetDefinition } from "../commands";
import { createFormulaEngine, type FormulaEngine } from "../engine";

/** A sheet `s1` of `rows` rows and the columns A and B. */
function sheetOf(rows: number): FormulaSheetDefinition {
  return {
    id: "s1",
    name: "Sheet1",
    rowIds: Array.from({ length: rows }, (_, index: number): string => `r${String(index + 1)}`),
    columnIds: ["A", "B"],
  };
}

/** The cell of row `row` (1-based) in `column`. */
function cell(row: number, column: "A" | "B"): FormulaCellId {
  return { sheetId: "s1", rowId: `r${String(row)}`, columnId: column };
}

/** A1:A`rows` hold numbers; B`n` is `=A{n}*2+1`: `rows` formulas, each independent of the others. */
function independentCells(rows: number): FormulaCellEdit[] {
  return Array.from({ length: rows }, (_, index: number): FormulaCellEdit[] => [
    { cell: cell(index + 1, "A"), input: { kind: "number", value: index } },
    { cell: cell(index + 1, "B"), input: { kind: "formula", text: `=A${String(index + 1)}*2+1` } },
  ]).flat();
}

/** A1 holds a number; B1 is `=A1`, and each B`n` is `=B{n-1}+A{n}`: a chain of `rows` formulas from A1 to the last B. */
function chainedCells(rows: number): FormulaCellEdit[] {
  return Array.from({ length: rows }, (_, index: number): FormulaCellEdit[] => [
    { cell: cell(index + 1, "A"), input: { kind: "number", value: 1 } },
    {
      cell: cell(index + 1, "B"),
      input: { kind: "formula", text: index === 0 ? "=A1" : `=B${String(index)}+A${String(index + 1)}` },
    },
  ]).flat();
}

/** An engine over `rows` rows with these cells. */
function engineOf(rows: number, cells: readonly FormulaCellEdit[]): FormulaEngine {
  return createFormulaEngine({ sheets: [sheetOf(rows)], cells });
}

describe("formula engine, 10,000 formula cells", () => {
  const rows = 10_000;
  const independent = independentCells(rows);
  const reordering = engineOf(rows, independent);
  const order = sheetOf(rows).rowIds;
  const reversed = order.toReversed();
  let flip = false;

  benchmark("build and calculate every formula (full calculation)", () => void engineOf(rows, independent), rows);
  benchmark(
    "reorder the rows: every formula recalculated",
    () => {
      flip = !flip;
      reordering.execute({ kind: "set-row-order", sheetId: "s1", rowIds: flip ? reversed : order });
    },
    rows,
  );
});

for (const length of [1000, 10_000]) {
  describe(`formula engine, one edit at the head of a ${String(length)}-cell chain`, () => {
    const chain = engineOf(length, chainedCells(length));
    const independent = engineOf(length, independentCells(length));
    let value = 0;

    benchmark(
      "edit A1: the whole chain recalculated",
      () => {
        value += 1;
        chain.execute(setFormulaCellInput(cell(1, "A"), { kind: "number", value }));
      },
      length,
    );
    benchmark(
      "edit A1 where one formula reads it: one cell recalculated",
      () => {
        value += 1;
        independent.execute(setFormulaCellInput(cell(1, "A"), { kind: "number", value }));
      },
      length,
    );
  });
}
