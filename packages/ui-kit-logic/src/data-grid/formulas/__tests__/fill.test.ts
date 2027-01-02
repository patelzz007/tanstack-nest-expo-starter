import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { offsetFormulaExpression, offsetFormulaText } from "../fill";
import { resolveFormulaLimits } from "../limits";
import { collectFormulaReferences, type A1Reference } from "../syntax";
import { a1FormulaExpression } from "./formula.fixtures";

describe("offsetFormulaText", () => {
  it("moves relative references and keeps pinned parts", () => {
    expect(offsetFormulaText("=A1+$B$1+$C1+D$1", { rows: 2, columns: 1 })).toBe("=B3+$B$1+$C3+E$1");
    expect(offsetFormulaText("=SUM(A1:B2)*Data!C3", { rows: 1, columns: 0 })).toBe("=SUM(A2:B3)*Data!C4");
    expect(offsetFormulaText("=Rate*2", { rows: 5, columns: 5 })).toBe("=Rate*2");
  });

  it("turns a reference shifted off the grid into #REF!, on either side", () => {
    expect(offsetFormulaText("=A1+1", { rows: -1, columns: 0 })).toBe("=#REF!+1");
    expect(offsetFormulaText("=SUM(A1:B2)", { rows: 0, columns: -1 })).toBe("=SUM(#REF!)");
    expect(offsetFormulaText("=SUM(A1:B2)", { rows: 1, columns: 0 }, resolveFormulaLimits({ maxRows: 2 }))).toBe("=SUM(#REF!)");
    expect(offsetFormulaText("=B1", { rows: 0, columns: 1 }, resolveFormulaLimits({ maxColumns: 2 }))).toBe("=#REF!");
    expect(offsetFormulaText("=$A$1", { rows: -1, columns: -1 })).toBe("=$A$1");
  });

  it("leaves text that is not a formula as it is", () => {
    expect(offsetFormulaText("hello", { rows: 1, columns: 1 })).toBe("hello");
    expect(offsetFormulaText("=1+", { rows: 1, columns: 1 })).toBe("=1+");
  });
});

/** Whether every reference of a moved formula stays on the default grid. */
function staysOnGrid(references: readonly A1Reference[], rows: number, columns: number): boolean {
  return references.every((reference) => {
    const column = reference.absoluteColumn ? reference.column : reference.column + columns;
    const row = reference.absoluteRow ? reference.row : reference.row + rows;
    return column >= 0 && row >= 0 && column < 16_384 && row < 1_048_576;
  });
}

describe("offsetFormulaExpression", () => {
  it("restores the formula when moved by an offset and back, if nothing went off the grid", () => {
    const offset = fc.integer({ min: -2000, max: 2000 });
    fc.assert(
      fc.property(a1FormulaExpression, offset, offset, (tree, rows, columns) => {
        const found = collectFormulaReferences(tree);
        const corners = [...found.references, ...found.ranges.flatMap((range) => [range.start, range.end])];
        fc.pre(staysOnGrid(corners, rows, columns));
        const there = offsetFormulaExpression(tree, { rows, columns });
        expect(offsetFormulaExpression(there, { rows: -rows, columns: -columns })).toEqual(tree);
      }),
      { numRuns: 300 },
    );
  });
});
