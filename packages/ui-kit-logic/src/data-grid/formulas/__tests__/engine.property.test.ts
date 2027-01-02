import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { a1ColumnLetters } from "../a1";
import type { FormulaCellEdit } from "../commands";
import { setFormulaCellInput } from "../commands";
import { createFormulaEngine } from "../engine";
import type { FormulaCellInput } from "../input";
import { sheet } from "./engine.fixtures";

const ROWS = 4;
const COLUMNS = 3;
const SHEETS = [sheet("s1", "Sheet1", ROWS, COLUMNS), sheet("s2", "Other", ROWS, COLUMNS)];

/** Every cell of both sheets, as an id. */
const CELLS = SHEETS.flatMap((definition) =>
  definition.rowIds.flatMap((rowId) => definition.columnIds.map((columnId) => ({ sheetId: definition.id, rowId, columnId }))),
);

const address = fc
  .tuple(fc.integer({ min: 0, max: COLUMNS - 1 }), fc.integer({ min: 1, max: ROWS }))
  .map(([column, row]) => `${a1ColumnLetters(column)}${String(row)}`);
const reference = fc.tuple(fc.boolean(), address).map(([otherSheet, cell]) => (otherSheet ? `Other!${cell}` : cell));
const range = fc.tuple(address, address).map(([start, end]) => `${start}:${end}`);

/** Formula text over the small grid, often referring to cells that are formulas themselves (and so to cycles). */
const { formula } = fc.letrec<{ formula: string }>((tie) => ({
  formula: fc.oneof(
    { depthSize: "small", maxDepth: 3 },
    fc.integer({ min: -5, max: 5 }).map(String),
    reference,
    range.map((text) => `SUM(${text})`),
    fc
      .tuple(tie("formula"), fc.constantFrom("+", "-", "*", "/", "&", ">"), tie("formula"))
      .map(([left, operator, right]) => `(${left}${operator}${right})`),
    fc.tuple(tie("formula"), tie("formula"), tie("formula")).map(([condition, yes, no]) => `IF(${condition},${yes},${no})`),
    fc.tuple(tie("formula"), tie("formula")).map(([value, fallback]) => `IFERROR(${value},${fallback})`),
  ),
}));

const input: fc.Arbitrary<FormulaCellInput> = fc.oneof(
  fc.constant<FormulaCellInput>({ kind: "empty" }),
  fc.integer({ min: -9, max: 9 }).map((value): FormulaCellInput => ({ kind: "number", value })),
  fc.constant<FormulaCellInput>({ kind: "text", value: "x" }),
  formula.map((text): FormulaCellInput => ({ kind: "formula", text: `=${text}` })),
);

const edit: fc.Arbitrary<FormulaCellEdit> = fc.record({ cell: fc.constantFrom(...CELLS), input });

describe("incremental recalculation", () => {
  it("gives the same values as working the whole workbook out from scratch, after any edits", () => {
    fc.assert(
      fc.property(fc.array(edit, { minLength: 1, maxLength: 25 }), (edits) => {
        const incremental = createFormulaEngine({ sheets: SHEETS });
        for (const change of edits) {
          expect(incremental.execute(setFormulaCellInput(change.cell, change.input)).ok).toBe(true);
        }
        const fresh = createFormulaEngine({
          sheets: SHEETS,
          cells: CELLS.map((cell) => ({ cell, input: incremental.inputOf(cell) })),
        });
        for (const cell of CELLS) {
          expect(incremental.valueOf(cell)).toEqual(fresh.valueOf(cell));
        }
      }),
      { numRuns: 300 },
    );
  });
});
