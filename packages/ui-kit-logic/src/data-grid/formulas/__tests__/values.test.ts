import { describe, expect, it } from "vite-plus/test";

import { formulaError } from "../errors";
import {
  formulaBooleanValue,
  coerceFormulaBoolean,
  coerceFormulaNumber,
  EMPTY_FORMULA_VALUE,
  formatFormulaNumber,
  formatFormulaValue,
  formulaNumberValue,
  sameFormulaValue,
  formulaTextValue,
  type FormulaValue,
} from "../values";

const REF = formulaError("#REF!", "missing-reference");

describe("formula values", () => {
  it("keeps finite numbers and turns the rest into #NUM!", () => {
    expect(formulaNumberValue(2)).toEqual({ kind: "number", value: 2 });
    expect(formulaNumberValue(null)).toEqual(formulaError("#NUM!", "number-out-of-range"));
    expect(formulaNumberValue(Number.NaN)).toEqual(formulaError("#NUM!", "number-out-of-range"));
    expect(formulaNumberValue(Number.POSITIVE_INFINITY)).toEqual(formulaError("#NUM!", "number-out-of-range"));
  });

  it("reads every kind as a number", () => {
    expect(coerceFormulaNumber(formulaNumberValue(3))).toEqual({ ok: true, value: 3 });
    expect(coerceFormulaNumber(formulaBooleanValue(true))).toEqual({ ok: true, value: 1 });
    expect(coerceFormulaNumber(formulaBooleanValue(false))).toEqual({ ok: true, value: 0 });
    expect(coerceFormulaNumber(EMPTY_FORMULA_VALUE)).toEqual({ ok: true, value: 0 });
    expect(coerceFormulaNumber(formulaTextValue(" 1.5e2 "))).toEqual({ ok: true, value: 150 });
    expect(coerceFormulaNumber(formulaTextValue("abc"))).toEqual({ ok: false, error: formulaError("#VALUE!", "wrong-type") });
    expect(coerceFormulaNumber(formulaTextValue("1e999"))).toEqual({ ok: false, error: formulaError("#VALUE!", "wrong-type") });
    expect(coerceFormulaNumber(REF)).toEqual({ ok: false, error: REF });
  });

  it("reads every kind as a condition", () => {
    expect(coerceFormulaBoolean(formulaBooleanValue(false))).toEqual({ ok: true, value: false });
    expect(coerceFormulaBoolean(formulaTextValue(" true "))).toEqual({ ok: true, value: true });
    expect(coerceFormulaBoolean(formulaTextValue("False"))).toEqual({ ok: true, value: false });
    expect(coerceFormulaBoolean(formulaTextValue("2"))).toEqual({ ok: true, value: true });
    expect(coerceFormulaBoolean(formulaNumberValue(0))).toEqual({ ok: true, value: false });
    expect(coerceFormulaBoolean(EMPTY_FORMULA_VALUE)).toEqual({ ok: true, value: false });
    expect(coerceFormulaBoolean(formulaTextValue("yes"))).toEqual({ ok: false, error: formulaError("#VALUE!", "wrong-type") });
    expect(coerceFormulaBoolean(REF)).toEqual({ ok: false, error: REF });
  });

  it("shows numbers to 15 significant digits and every other kind as a cell does", () => {
    expect(formatFormulaNumber(0.1 + 0.2)).toBe("0.3");
    expect(formatFormulaNumber(1e21)).toBe("1e+21");
    expect(formatFormulaValue(formulaNumberValue(-4.25))).toBe("-4.25");
    expect(formatFormulaValue(formulaTextValue("hi"))).toBe("hi");
    expect(formatFormulaValue(formulaBooleanValue(true))).toBe("TRUE");
    expect(formatFormulaValue(formulaBooleanValue(false))).toBe("FALSE");
    expect(formatFormulaValue(REF)).toBe("#REF!");
    expect(formatFormulaValue(EMPTY_FORMULA_VALUE)).toBe("");
  });

  it("compares values by kind and content", () => {
    const values: FormulaValue[] = [
      formulaNumberValue(1),
      formulaTextValue("1"),
      formulaBooleanValue(true),
      REF,
      EMPTY_FORMULA_VALUE,
    ];
    for (const [index, value] of values.entries()) {
      for (const [otherIndex, other] of values.entries()) {
        expect(sameFormulaValue(value, other)).toBe(index === otherIndex);
      }
    }
    expect(sameFormulaValue(formulaNumberValue(1), formulaNumberValue(2))).toBe(false);
    expect(sameFormulaValue(formulaTextValue("a"), formulaTextValue("b"))).toBe(false);
    expect(sameFormulaValue(formulaBooleanValue(true), formulaBooleanValue(false))).toBe(false);
    expect(sameFormulaValue(REF, formulaError("#REF!", "off-grid"))).toBe(false);
    expect(sameFormulaValue(REF, formulaError("#NUM!", "missing-reference"))).toBe(false);
    expect(sameFormulaValue(REF, formulaError("#REF!", "missing-reference"))).toBe(true);
  });
});
