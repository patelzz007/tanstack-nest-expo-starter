import { describe, expect, it } from "vite-plus/test";

import { formulaError } from "../errors";
import { createFormulaFunctionRegistry, STANDARD_FORMULA_FUNCTIONS } from "../functions";
import { formulaBooleanValue, formulaNumberValue, formulaTextValue, type FormulaValue } from "../values";
import { evaluateA1, evaluateA1Value, type A1Sheet } from "./a1-sheet.fixtures";

const CELLS = new Map<string, FormulaValue>([
  ["A1", formulaNumberValue(4)],
  ["A2", formulaNumberValue(6)],
  ["A3", formulaTextValue("x")],
  ["A5", formulaBooleanValue(true)],
  ["B1", formulaNumberValue(0.1)],
  ["B2", formulaNumberValue(0.2)],
  ["C1", formulaError("#REF!", "missing-reference")],
  ["D1", formulaTextValue("5")],
]);
const SHEET: A1Sheet = { cells: CELLS };

/** A formula's displayed result on the test sheet. */
function show(text: string): string {
  return evaluateA1(text, SHEET);
}

describe("evaluateFormula: literals and references", () => {
  it("gives literals, reference values and error literals", () => {
    expect(show("=12.5")).toBe("12.5");
    expect(show('="hi"')).toBe("hi");
    expect(show("=TRUE")).toBe("TRUE");
    expect(evaluateA1Value("=#NUM!", SHEET)).toEqual(formulaError("#NUM!", "literal"));
    expect(show("=A1")).toBe("4");
    expect(show("=A4")).toBe("");
    expect(show("=Other!A1")).toBe("#REF!");
  });

  it("gives #VALUE! for a range where one value is needed, and the range's own error otherwise", () => {
    expect(evaluateA1Value("=A1:A2", SHEET)).toEqual(formulaError("#VALUE!", "range-in-value-position"));
    expect(evaluateA1Value("=A1:B2", { ...SHEET, limits: { maxRangeCells: 3 } })).toEqual(
      formulaError("#NUM!", "range-too-large"),
    );
  });

  it("reads a named range: one cell as its value, more as #VALUE!, unknown as #NAME?", () => {
    const corner = { sheet: null, absoluteColumn: true, absoluteRow: true };
    const names = new Map([
      ["RATE", { start: { ...corner, column: 0, row: 0 }, end: { ...corner, column: 0, row: 0 } }],
      ["PAIR", { start: { ...corner, column: 0, row: 0 }, end: { ...corner, column: 0, row: 1 } }],
    ]);
    expect(evaluateA1("=rate*2", { cells: CELLS, names })).toBe("8");
    expect(evaluateA1("=SUM(Pair)", { cells: CELLS, names })).toBe("10");
    expect(evaluateA1Value("=Pair", { cells: CELLS, names })).toEqual(formulaError("#VALUE!", "range-in-value-position"));
    expect(evaluateA1Value("=Missing", { cells: CELLS, names })).toEqual(formulaError("#NAME?", "unknown-name"));
    expect(evaluateA1Value("=SUM(Missing)", { cells: CELLS, names })).toEqual(formulaError("#NAME?", "unknown-name"));
  });
});

describe("evaluateFormula: operators", () => {
  it("does arithmetic in exact decimal", () => {
    expect(show("=0.1+0.2")).toBe("0.3");
    expect(evaluateA1Value("=0.1+0.2=0.3", SHEET)).toEqual(formulaBooleanValue(true));
    expect(show("=B1+B2")).toBe("0.3");
    expect(show("=0.3-0.1")).toBe("0.2");
    expect(show("=1.1*1.1")).toBe("1.21");
    expect(show("=0.3/0.1")).toBe("3");
    expect(show("=2^10")).toBe("1024");
    expect(show("=-2^2")).toBe("4");
    expect(show("=+D1")).toBe("5");
    expect(show("=50%")).toBe("0.5");
    expect(show("=A1+A4")).toBe("4");
    expect(show("=A1*A5")).toBe("4");
    expect(show("=D1*2")).toBe("10");
  });

  it("gives #DIV/0! and #NUM! where a spreadsheet does", () => {
    expect(show("=1/0")).toBe("#DIV/0!");
    expect(show("=1/A4")).toBe("#DIV/0!");
    expect(show("=0^0")).toBe("#NUM!");
    expect(show("=0^-1")).toBe("#DIV/0!");
    expect(show("=(-8)^0.5")).toBe("#NUM!");
    expect(show("=10^400")).toBe("#NUM!");
    expect(show("=1e308*10")).toBe("#NUM!");
  });

  it("gives #VALUE! for text in arithmetic, on either side and under a sign or percent", () => {
    expect(show("=A3+1")).toBe("#VALUE!");
    expect(show("=1+A3")).toBe("#VALUE!");
    expect(show("=-A3")).toBe("#VALUE!");
    expect(show("=A3%")).toBe("#VALUE!");
  });

  it("propagates errors, the left one first", () => {
    expect(show("=C1+1")).toBe("#REF!");
    expect(show("=1+#NUM!")).toBe("#NUM!");
    expect(show("=#NAME?&#NUM!")).toBe("#NAME?");
    expect(show("=1/0=1")).toBe("#DIV/0!");
  });

  it("joins text with &", () => {
    expect(show('=A1&"-"&A3&A5&A4')).toBe("4-xTRUE");
  });

  it("compares numbers, text without case, logicals and mixed kinds", () => {
    const cases: [string, boolean][] = [
      ["=1<2", true],
      ["=2<=2", true],
      ["=3>2", true],
      ["=2>=3", false],
      ["=2=2", true],
      ["=2<>2", false],
      ['="abc"="ABC"', true],
      ['="a"<"b"', true],
      ["=TRUE>FALSE", true],
      ['=1<"a"', true],
      ['="a"<TRUE', true],
      ["=A4=0", true],
      ['=A4=""', true],
      ["=A4=FALSE", true],
      ['=""=A4', true],
      ["=A4=A4", true],
      ["=TRUE>1", true],
    ];
    for (const [formula, expected] of cases) {
      expect(evaluateA1Value(formula, SHEET)).toEqual(formulaBooleanValue(expected));
    }
  });
});

describe("evaluateFormula: calls", () => {
  it("gives #NAME? for an unknown function and #VALUE! for the wrong number of arguments", () => {
    expect(evaluateA1Value("=NOPE(1)", SHEET)).toEqual(formulaError("#NAME?", "unknown-function"));
    expect(evaluateA1Value("=ABS()", SHEET)).toEqual(formulaError("#VALUE!", "argument-count"));
    expect(evaluateA1Value("=ABS(1,2)", SHEET)).toEqual(formulaError("#VALUE!", "argument-count"));
  });

  it("calls a function the consumer adds, without touching the parser or evaluator", () => {
    const functions = createFormulaFunctionRegistry([
      ...STANDARD_FORMULA_FUNCTIONS,
      { name: "answer", minArgs: 0, maxArgs: 0, call: () => formulaNumberValue(42) },
    ]);
    expect(evaluateA1("=ANSWER()+SUM(1)", { functions })).toBe("43");
  });

  it("turns a consumer's function that throws into #VALUE!", () => {
    const functions = createFormulaFunctionRegistry([
      {
        name: "BROKEN",
        minArgs: 0,
        maxArgs: 0,
        call: () => {
          throw new Error("broken");
        },
      },
    ]);
    expect(evaluateA1Value("=BROKEN()", { functions })).toEqual(formulaError("#VALUE!", "function-failed"));
  });
});

describe("evaluateFormula: the step budget", () => {
  it("stops a formula that does more work than the budget allows", () => {
    expect(evaluateA1Value("=SUM(A1:A100)", { limits: { maxEvaluationSteps: 50 } })).toEqual(formulaError("#NUM!", "step-limit"));
    expect(evaluateA1Value("=1+2+3", { limits: { maxEvaluationSteps: 4 } })).toEqual(formulaError("#NUM!", "step-limit"));
    expect(evaluateA1("=1+2+3", { limits: { maxEvaluationSteps: 5 } })).toBe("6");
  });

  it("refuses a range that covers more cells than the limit before reading any of them", () => {
    expect(evaluateA1Value("=SUM(A1:XFD1048576)")).toEqual(formulaError("#NUM!", "range-too-large"));
  });
});
