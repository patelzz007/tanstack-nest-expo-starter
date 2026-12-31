import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { isFormulaLogicalLiteral, looksLikeA1Reference } from "../a1";
import { FormulaErrorCodeSchema } from "../errors";
import { resolveFormulaLimits } from "../limits";
import { isFormulaText, parseFormula, type FormulaParseOutcome } from "../parser";
import { printA1Formula } from "../printer";
import type { A1FormulaExpression, A1Reference, FormulaInfixOperator } from "../syntax";

/** Parses and prints back: the shortest check of the tree's shape, brackets included. */
function roundTrip(text: string): string {
  const outcome = parseFormula(text);
  return outcome.ok ? printA1Formula(outcome.expression) : `failed: ${outcome.reason}`;
}

/** A reference on the formula's own sheet. */
function cell(column: number, row: number, pins: Partial<A1Reference> = {}): A1Reference {
  return { sheet: null, column, row, absoluteColumn: false, absoluteRow: false, ...pins };
}

/** The outcome of a formula that parses to `expression`. */
function parsesTo(expression: A1FormulaExpression): FormulaParseOutcome {
  return { ok: true, expression };
}

describe("isFormulaText", () => {
  it("is a formula when the text starts with = and has more after it", () => {
    expect(isFormulaText("=A1")).toBe(true);
    expect(isFormulaText("=")).toBe(false);
    expect(isFormulaText(" =A1")).toBe(false);
    expect(isFormulaText("A1")).toBe(false);
  });
});

describe("parseFormula: literals", () => {
  it("reads numbers, text, logicals and error literals", () => {
    expect(parseFormula("=12.5")).toEqual(parsesTo({ kind: "number", value: 12.5 }));
    expect(parseFormula("=.5e1")).toEqual(parsesTo({ kind: "number", value: 5 }));
    expect(parseFormula('="say ""hi"""')).toEqual(parsesTo({ kind: "text", value: 'say "hi"' }));
    expect(parseFormula("=true")).toEqual(parsesTo({ kind: "boolean", value: true }));
    expect(parseFormula("=FALSE")).toEqual(parsesTo({ kind: "boolean", value: false }));
    for (const code of FormulaErrorCodeSchema.options) {
      expect(parseFormula(`=${code.toLowerCase()}`)).toEqual(parsesTo({ kind: "error", code }));
    }
  });
});

describe("parseFormula: references", () => {
  it("reads relative, absolute and mixed references", () => {
    expect(parseFormula("=B2")).toEqual(parsesTo({ kind: "reference", reference: cell(1, 1) }));
    expect(parseFormula("=$B$2")).toEqual(
      parsesTo({ kind: "reference", reference: cell(1, 1, { absoluteColumn: true, absoluteRow: true }) }),
    );
    expect(parseFormula("=b$2")).toEqual(parsesTo({ kind: "reference", reference: cell(1, 1, { absoluteRow: true }) }));
    expect(parseFormula("=$B2")).toEqual(parsesTo({ kind: "reference", reference: cell(1, 1, { absoluteColumn: true }) }));
  });

  it("reads ranges", () => {
    expect(parseFormula("=A1:$C$4")).toEqual(
      parsesTo({ kind: "range", start: cell(0, 0), end: cell(2, 3, { absoluteColumn: true, absoluteRow: true }) }),
    );
  });

  it("reads sheet-qualified references and ranges, bare and quoted", () => {
    expect(parseFormula("=Sheet2!A1")).toEqual(parsesTo({ kind: "reference", reference: cell(0, 0, { sheet: "Sheet2" }) }));
    expect(parseFormula("='My Sheet'!A1:B2")).toEqual(
      parsesTo({ kind: "range", start: cell(0, 0, { sheet: "My Sheet" }), end: cell(1, 1, { sheet: "My Sheet" }) }),
    );
    expect(parseFormula("='it''s'!A1")).toEqual(parsesTo({ kind: "reference", reference: cell(0, 0, { sheet: "it's" }) }));
    expect(roundTrip("=Data!A1:data!B2")).toBe("=Data!A1:B2");
  });

  it("refuses a range whose corners are on different sheets", () => {
    expect(parseFormula("=Data!A1:Other!B2")).toEqual({ ok: false, reason: "syntax" });
    expect(parseFormula("=A1:Other!B2")).toEqual({ ok: false, reason: "syntax" });
  });

  it("reads a reference past the grid as a name, and refuses one on a named sheet", () => {
    const small = resolveFormulaLimits({ maxRows: 10, maxColumns: 2 });
    expect(parseFormula("=C1", small)).toEqual(parsesTo({ kind: "name", name: "C1" }));
    expect(parseFormula("=A11", small)).toEqual(parsesTo({ kind: "name", name: "A11" }));
    expect(parseFormula("=B10", small)).toEqual(parsesTo({ kind: "reference", reference: cell(1, 9) }));
    expect(parseFormula("=Data!C1", small)).toEqual({ ok: false, reason: "syntax" });
    expect(parseFormula("=XFE1")).toEqual(parsesTo({ kind: "name", name: "XFE1" }));
  });

  it("reads names, and a reference-shaped name followed by ( as a function", () => {
    expect(parseFormula("=TaxRate")).toEqual(parsesTo({ kind: "name", name: "TaxRate" }));
    expect(parseFormula("=log10(1)")).toEqual(parsesTo({ kind: "call", name: "LOG10", args: [{ kind: "number", value: 1 }] }));
  });
});

describe("parseFormula: operators and calls", () => {
  it("applies Excel's precedence and associativity", () => {
    expect(roundTrip("=1+2*3")).toBe("=1+2*3");
    expect(roundTrip("=(1+2)*3")).toBe("=(1+2)*3");
    expect(roundTrip("=1-(2-3)")).toBe("=1-(2-3)");
    expect(roundTrip("=1-2-3")).toBe("=1-2-3");
    expect(roundTrip("=2^3^2")).toBe("=2^3^2");
    expect(roundTrip("=(2^3)^2")).toBe("=(2^3)^2");
    expect(roundTrip("=-A1^2")).toBe("=-A1^2");
    expect(roundTrip("=-(A1^2)")).toBe("=-(A1^2)");
    expect(roundTrip("=2^-1")).toBe("=2^-1");
    expect(roundTrip('=A1&"x"=B1')).toBe('=A1&"x"=B1');
    expect(roundTrip("=A1<=B1")).toBe("=A1<=B1");
    expect(roundTrip("=1<>2")).toBe("=1<>2");
    expect(roundTrip("=1>=2")).toBe("=1>=2");
    expect(roundTrip("=1 > 2")).toBe("=1>2");
    expect(roundTrip("=1--+2")).toBe("=1--+2");
  });

  it("reads percent after an operand, tighter than ^", () => {
    expect(parseFormula("=50%")).toEqual(parsesTo({ kind: "percent", operand: { kind: "number", value: 50 } }));
    expect(roundTrip("=50%%")).toBe("=50%%");
    expect(roundTrip("=-5%")).toBe("=-5%");
    expect(roundTrip("=(-5)%")).toBe("=(-5)%");
    expect(roundTrip("=(1+2)%")).toBe("=(1+2)%");
    expect(roundTrip("=2^50%")).toBe("=2^50%");
  });

  it("reads function calls with no, one and several arguments", () => {
    expect(roundTrip("=sum(A1:B2, 3)")).toBe("=SUM(A1:B2,3)");
    expect(roundTrip("=NOW()")).toBe("=NOW()");
    expect(roundTrip("=IF(A1>0,ROUND(A1,2),-1)")).toBe("=IF(A1>0,ROUND(A1,2),-1)");
  });

  it("parses every infix operator", () => {
    const operators: FormulaInfixOperator[] = ["=", "<>", "<", "<=", ">", ">=", "&", "+", "-", "*", "/", "^"];
    for (const operator of operators) {
      expect(roundTrip(`=1${operator}2`)).toBe(`=1${operator}2`);
    }
  });
});

describe("parseFormula: failures", () => {
  it("refuses text that is not a formula", () => {
    for (const broken of [
      "",
      "=",
      "1+2",
      "=1+",
      "=(1",
      "=SUM(1,",
      "=SUM(1;2)",
      "=A1:",
      "=A1:B",
      "=1 2",
      "=#",
      "=1)",
      "=Data!",
      "='x'",
      "=1e999",
      "=   ",
      "=2^",
      "=-",
      "=*1",
      "=)",
      "=SUM(1 2)",
    ]) {
      expect(parseFormula(broken)).toEqual({ ok: false, reason: "syntax" });
    }
  });

  it("refuses a formula longer than the limit", () => {
    const limits = resolveFormulaLimits({ maxFormulaLength: 10 });
    expect(parseFormula("=1+2+3+4+5", limits).ok).toBe(true);
    expect(parseFormula("=1+2+3+4+56", limits)).toEqual({ ok: false, reason: "too-long" });
  });

  it("refuses nesting deeper than the limit, for brackets, calls, signs and powers alike", () => {
    const limits = resolveFormulaLimits({ maxParseDepth: 3 });
    expect(parseFormula("=((1))", limits).ok).toBe(true);
    for (const deep of ["=((((1))))", "=ABS(ABS(ABS(ABS(1))))", "=----1", "=2^2^2^2^2"]) {
      expect(parseFormula(deep, limits)).toEqual({ ok: false, reason: "too-deep" });
    }
  });

  it("refuses a pathologically deep formula by default instead of overflowing the stack", () => {
    expect(parseFormula(`=${"(".repeat(4000)}1${")".repeat(4000)}`)).toEqual({ ok: false, reason: "too-deep" });
    expect(parseFormula(`=${"-".repeat(8000)}1`)).toEqual({ ok: false, reason: "too-deep" });
  });
});

// ── Property: printing a tree and parsing it back gives the same tree ──────────────────────

const NAME_TEXT = /^[A-Za-z_][A-Za-z0-9_.]{0,8}$/u;

const sheetName = fc.string({ minLength: 1, maxLength: 8 });
const reference = (sheet: string | null): fc.Arbitrary<A1Reference> =>
  fc.record({
    sheet: fc.constant(sheet),
    column: fc.nat({ max: 16_383 }),
    row: fc.nat({ max: 1_048_575 }),
    absoluteColumn: fc.boolean(),
    absoluteRow: fc.boolean(),
  });
const anySheet = fc.option(sheetName, { nil: null });
const name = fc.stringMatching(NAME_TEXT).filter((text) => !looksLikeA1Reference(text) && !isFormulaLogicalLiteral(text));
const infixOperator = fc.constantFrom<FormulaInfixOperator>("=", "<>", "<", "<=", ">", ">=", "&", "+", "-", "*", "/", "^");

const { expression } = fc.letrec<{ expression: A1FormulaExpression }>((tie) => ({
  expression: fc.oneof(
    { depthSize: "small", maxDepth: 5 },
    fc
      .double({ min: 0, noNaN: true, noDefaultInfinity: true })
      .filter((value) => !Object.is(value, -0))
      .map((value): A1FormulaExpression => ({ kind: "number", value })),
    fc.string().map((value): A1FormulaExpression => ({ kind: "text", value })),
    fc.boolean().map((value): A1FormulaExpression => ({ kind: "boolean", value })),
    fc.constantFrom(...FormulaErrorCodeSchema.options).map((code): A1FormulaExpression => ({ kind: "error", code })),
    anySheet.chain((sheet) => reference(sheet)).map((ref): A1FormulaExpression => ({ kind: "reference", reference: ref })),
    anySheet
      .chain((sheet) => fc.tuple(reference(sheet), reference(sheet)))
      .map(([start, end]): A1FormulaExpression => ({ kind: "range", start, end })),
    name.map((text): A1FormulaExpression => ({ kind: "name", name: text })),
    fc
      .tuple(fc.constantFrom<"+" | "-">("+", "-"), tie("expression"))
      .map(([operator, operand]): A1FormulaExpression => ({ kind: "prefix", operator, operand })),
    tie("expression").map((operand): A1FormulaExpression => ({ kind: "percent", operand })),
    fc
      .tuple(infixOperator, tie("expression"), tie("expression"))
      .map(([operator, left, right]): A1FormulaExpression => ({ kind: "infix", operator, left, right })),
    fc
      .tuple(
        name.map((text) => text.toUpperCase()),
        fc.array(tie("expression"), { maxLength: 3 }),
      )
      .map(([callName, args]): A1FormulaExpression => ({ kind: "call", name: callName, args })),
  ),
}));

describe("parseFormula and printA1Formula", () => {
  it("round-trip: printing any tree and parsing it back gives the same tree", () => {
    fc.assert(
      fc.property(expression, (tree) => {
        expect(parseFormula(printA1Formula(tree))).toEqual(parsesTo(tree));
      }),
      { numRuns: 500 },
    );
  });
});
