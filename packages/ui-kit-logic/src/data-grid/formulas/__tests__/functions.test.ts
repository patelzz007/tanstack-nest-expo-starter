import { describe, expect, it } from "vite-plus/test";

import { formulaError } from "../errors";
import { DEFAULT_FORMULA_FUNCTIONS, formulaScalarArgument, STANDARD_FORMULA_FUNCTIONS } from "../functions";
import { formulaBooleanValue, formulaNumberValue, formulaTextValue, type FormulaValue } from "../values";
import { evaluateA1, evaluateA1Value, type A1Sheet } from "./a1-sheet.fixtures";

// A1:A3 = 4, 6, "x"; A4 empty; A5 TRUE; B1:B3 = 0.1, 0.2, 0.3; C1 #REF!; D1 "5"; E1:E2 = TRUE, 0.
const SHEET: A1Sheet = {
  cells: new Map<string, FormulaValue>([
    ["A1", formulaNumberValue(4)],
    ["A2", formulaNumberValue(6)],
    ["A3", formulaTextValue("x")],
    ["A5", formulaBooleanValue(true)],
    ["B1", formulaNumberValue(0.1)],
    ["B2", formulaNumberValue(0.2)],
    ["B3", formulaNumberValue(0.3)],
    ["C1", formulaError("#REF!", "missing-reference")],
    ["D1", formulaTextValue("5")],
    ["E1", formulaBooleanValue(true)],
    ["E2", formulaNumberValue(0)],
  ]),
};

/** A formula's displayed result on the test sheet. */
function show(text: string): string {
  return evaluateA1(text, SHEET);
}

describe("the function registry", () => {
  it("holds the fourteen functions of the first release by upper-case name", () => {
    expect([...DEFAULT_FORMULA_FUNCTIONS.keys()]).toEqual([
      "SUM",
      "AVERAGE",
      "MIN",
      "MAX",
      "COUNT",
      "COUNTA",
      "IF",
      "IFERROR",
      "AND",
      "OR",
      "NOT",
      "ROUND",
      "ABS",
      "CONCAT",
    ]);
    expect(STANDARD_FORMULA_FUNCTIONS).toHaveLength(14);
  });

  it("matches function names in any case", () => {
    expect(show("=sum(1,2)")).toBe("3");
  });
});

describe("formulaScalarArgument", () => {
  it("reads one value out of an argument", () => {
    expect(formulaScalarArgument(undefined)).toEqual(formulaError("#VALUE!", "argument-count"));
    expect(formulaScalarArgument({ kind: "value", value: formulaNumberValue(1) })).toEqual(formulaNumberValue(1));
    expect(formulaScalarArgument({ kind: "cells", rows: 1, columns: 1, values: [formulaNumberValue(2)] })).toEqual(
      formulaNumberValue(2),
    );
    expect(formulaScalarArgument({ kind: "cells", rows: 0, columns: 0, values: [] })).toEqual(
      formulaError("#VALUE!", "range-in-value-position"),
    );
    expect(
      formulaScalarArgument({ kind: "cells", rows: 2, columns: 1, values: [formulaNumberValue(1), formulaNumberValue(2)] }),
    ).toEqual(formulaError("#VALUE!", "range-in-value-position"));
  });
});

describe("SUM and AVERAGE", () => {
  it("add decimals exactly, skipping text, logicals and empty cells in a range", () => {
    expect(show("=SUM(B1:B3)")).toBe("0.6");
    expect(evaluateA1Value("=SUM(B1:B2)=0.3", SHEET)).toEqual(formulaBooleanValue(true));
    expect(show("=SUM(A1:A5)")).toBe("10");
    expect(show("=SUM(A3)")).toBe("0");
    expect(show("=AVERAGE(B1:B2)")).toBe("0.15");
    expect(show("=AVERAGE(A1:A5)")).toBe("5");
  });

  it("coerce direct arguments, and refuse text that is not a number", () => {
    expect(show('=SUM("5",TRUE,1)')).toBe("7");
    expect(show('=SUM("x")')).toBe("#VALUE!");
    expect(show("=SUM(C1)")).toBe("#REF!");
    expect(show("=SUM(A1:C1)")).toBe("#REF!");
  });

  it("give #DIV/0! for an average of nothing and #NUM! on overflow", () => {
    expect(show("=AVERAGE(A3:A4)")).toBe("#DIV/0!");
    expect(show("=SUM(1e308,1e308)")).toBe("#NUM!");
    expect(show("=AVERAGE(1e308,1e308)")).toBe("#NUM!");
  });
});

describe("MIN and MAX", () => {
  it("find the extremes, or 0 when there are no numbers", () => {
    expect(show("=MIN(A1:A5,B1)")).toBe("0.1");
    expect(show("=MAX(A1:A5,-1)")).toBe("6");
    expect(show("=MIN(A3:A4)")).toBe("0");
    expect(show("=MAX(A3)")).toBe("0");
    expect(show("=MAX(C1)")).toBe("#REF!");
  });
});

describe("COUNT and COUNTA", () => {
  it("COUNT counts numbers in ranges, and numbers, logicals and numeric text given directly", () => {
    expect(show("=COUNT(A1:A5)")).toBe("2");
    expect(show('=COUNT(1,TRUE,"5","x",C1)')).toBe("3");
    expect(show("=COUNT(IF(TRUE,A4))")).toBe("0");
  });

  it("COUNTA counts every value that is not empty, errors included", () => {
    expect(show("=COUNTA(A1:A5)")).toBe("4");
    expect(show("=COUNTA(A1:C1)")).toBe("3");
    expect(show('=COUNTA("",1)')).toBe("2");
    expect(show("=COUNTA(A4)")).toBe("0");
  });
});

describe("IF and IFERROR", () => {
  it("IF picks a branch, and gives FALSE when the false branch is left out", () => {
    expect(show('=IF(A1>5,"big","small")')).toBe("small");
    expect(show('=IF(A2>5,"big","small")')).toBe("big");
    expect(show("=IF(0,1)")).toBe("FALSE");
    expect(show("=IF(1,A1)")).toBe("4");
    expect(show('=IF("TRUE",1,2)')).toBe("1");
  });

  it("IF passes on its condition's error and refuses a condition that is not one", () => {
    expect(show("=IF(C1,1,2)")).toBe("#REF!");
    expect(show("=IF(A3,1,2)")).toBe("#VALUE!");
    expect(show("=IF(A1:A2,1,2)")).toBe("#VALUE!");
  });

  it("IFERROR replaces an error and passes any other value through", () => {
    expect(show('=IFERROR(1/0,"none")')).toBe("none");
    expect(show("=IFERROR(C1,0)")).toBe("0");
    expect(show("=IFERROR(A1,0)")).toBe("4");
  });
});

describe("AND, OR and NOT", () => {
  it("combine logicals, skipping text and empty cells in a range", () => {
    expect(show("=AND(TRUE,1)")).toBe("TRUE");
    expect(show("=AND(E1:E2)")).toBe("FALSE");
    expect(show("=OR(E1:E2)")).toBe("TRUE");
    expect(show("=OR(0,FALSE)")).toBe("FALSE");
    expect(show("=AND(A3:A5)")).toBe("TRUE");
  });

  it("give #VALUE! with no logical at all or for text given directly, and pass errors on", () => {
    expect(show("=AND(A3:A4)")).toBe("#VALUE!");
    expect(show('=OR("x")')).toBe("#VALUE!");
    expect(show("=AND(C1)")).toBe("#REF!");
    expect(show("=OR(TRUE,C1)")).toBe("#REF!");
  });

  it("NOT negates a condition", () => {
    expect(show("=NOT(TRUE)")).toBe("FALSE");
    expect(show("=NOT(0)")).toBe("TRUE");
    expect(show("=NOT(A3)")).toBe("#VALUE!");
  });
});

describe("ROUND and ABS", () => {
  it("ROUND rounds half away from zero, to places either side of the point", () => {
    expect(show("=ROUND(1.005,2)")).toBe("1.01");
    expect(show("=ROUND(2.5)")).toBe("3");
    expect(show("=ROUND(-2.5,0)")).toBe("-3");
    expect(show("=ROUND(1250,-2)")).toBe("1300");
    expect(show("=ROUND(3.14159,2.9)")).toBe("3.14");
  });

  it("ROUND refuses text for either argument", () => {
    expect(show("=ROUND(A3,1)")).toBe("#VALUE!");
    expect(show("=ROUND(1,A3)")).toBe("#VALUE!");
  });

  it("ABS gives the magnitude", () => {
    expect(show("=ABS(-4.5)")).toBe("4.5");
    expect(show("=ABS(A3)")).toBe("#VALUE!");
  });
});

describe("CONCAT", () => {
  it("joins values and ranges as text, and passes the first error on", () => {
    expect(show('=CONCAT(A1:A5,"-",0.1+0.2)')).toBe("46xTRUE-0.3");
    expect(show("=CONCAT(A1,C1)")).toBe("#REF!");
  });
});
