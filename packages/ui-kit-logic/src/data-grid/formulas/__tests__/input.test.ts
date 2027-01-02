import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { formulaError } from "../errors";
import {
  EMPTY_FORMULA_CELL_INPUT,
  FormulaCellInputSchema,
  formulaEditorTextOf,
  formulaLiteralValue,
  readFormulaCellInput,
  sameFormulaCellInput,
  type FormulaCellInput,
  type FormulaLiteralInput,
} from "../input";
import { EMPTY_FORMULA_VALUE, formulaBooleanValue, formulaNumberValue, formulaTextValue } from "../values";

describe("readFormulaCellInput", () => {
  it("reads what a person typed", () => {
    expect(readFormulaCellInput("")).toEqual(EMPTY_FORMULA_CELL_INPUT);
    expect(readFormulaCellInput("=A1+1")).toEqual({ kind: "formula", text: "=A1+1" });
    expect(readFormulaCellInput("'=A1+1")).toEqual({ kind: "text", value: "=A1+1" });
    expect(readFormulaCellInput("'42")).toEqual({ kind: "text", value: "42" });
    expect(readFormulaCellInput(" 42.5 ")).toEqual({ kind: "number", value: 42.5 });
    expect(readFormulaCellInput("1e999")).toEqual({ kind: "text", value: "1e999" });
    expect(readFormulaCellInput("true")).toEqual({ kind: "boolean", value: true });
    expect(readFormulaCellInput(" FALSE")).toEqual({ kind: "boolean", value: false });
    expect(readFormulaCellInput("=")).toEqual({ kind: "text", value: "=" });
    expect(readFormulaCellInput("hello")).toEqual({ kind: "text", value: "hello" });
  });
});

describe("formulaEditorTextOf", () => {
  it("writes a literal so that typing it back gives the same input", () => {
    expect(formulaEditorTextOf({ kind: "empty" })).toBe("");
    expect(formulaEditorTextOf({ kind: "number", value: -4.5 })).toBe("-4.5");
    expect(formulaEditorTextOf({ kind: "boolean", value: true })).toBe("TRUE");
    expect(formulaEditorTextOf({ kind: "boolean", value: false })).toBe("FALSE");
    expect(formulaEditorTextOf({ kind: "text", value: "plain" })).toBe("plain");
    expect(formulaEditorTextOf({ kind: "text", value: "" })).toBe("");
    expect(formulaEditorTextOf({ kind: "text", value: "=1+2" })).toBe("'=1+2");
    expect(formulaEditorTextOf({ kind: "text", value: "42" })).toBe("'42");
    expect(formulaEditorTextOf({ kind: "text", value: "TRUE" })).toBe("'TRUE");
    expect(formulaEditorTextOf({ kind: "text", value: "'quoted" })).toBe("''quoted");
  });

  it("round-trips any literal through the editor", () => {
    const literal: fc.Arbitrary<FormulaLiteralInput> = fc.oneof(
      fc.constant<FormulaLiteralInput>({ kind: "empty" }),
      fc
        .double({ noNaN: true, noDefaultInfinity: true })
        .filter((value) => !Object.is(value, -0))
        .map((value): FormulaLiteralInput => ({ kind: "number", value })),
      fc.boolean().map((value): FormulaLiteralInput => ({ kind: "boolean", value })),
      fc.string({ minLength: 1 }).map((value): FormulaLiteralInput => ({ kind: "text", value })),
    );
    fc.assert(
      fc.property(literal, (input) => {
        expect(readFormulaCellInput(formulaEditorTextOf(input))).toEqual(input);
      }),
    );
  });
});

describe("formulaLiteralValue", () => {
  it("gives a literal's value, and never evaluates text", () => {
    expect(formulaLiteralValue({ kind: "empty" })).toEqual(EMPTY_FORMULA_VALUE);
    expect(formulaLiteralValue({ kind: "number", value: 3 })).toEqual(formulaNumberValue(3));
    expect(formulaLiteralValue({ kind: "number", value: Number.NaN })).toEqual(formulaError("#NUM!", "number-out-of-range"));
    expect(formulaLiteralValue({ kind: "boolean", value: true })).toEqual(formulaBooleanValue(true));
    expect(formulaLiteralValue({ kind: "text", value: "=1+2" })).toEqual(formulaTextValue("=1+2"));
    expect(formulaLiteralValue({ kind: "text", value: "" })).toEqual(EMPTY_FORMULA_VALUE);
  });
});

describe("FormulaCellInputSchema and sameFormulaCellInput", () => {
  it("parses an input from untrusted data", () => {
    expect(FormulaCellInputSchema.parse({ kind: "formula", text: "=1" })).toEqual({ kind: "formula", text: "=1" });
    expect(FormulaCellInputSchema.safeParse({ kind: "script", text: "x" }).success).toBe(false);
  });

  it("compares inputs by kind and content", () => {
    const inputs: FormulaCellInput[] = [
      { kind: "empty" },
      { kind: "number", value: 1 },
      { kind: "text", value: "1" },
      { kind: "boolean", value: true },
      { kind: "formula", text: "=1" },
    ];
    for (const [index, input] of inputs.entries()) {
      for (const [otherIndex, other] of inputs.entries()) {
        expect(sameFormulaCellInput(input, other)).toBe(index === otherIndex);
      }
    }
    expect(sameFormulaCellInput({ kind: "number", value: 1 }, { kind: "number", value: 2 })).toBe(false);
    expect(sameFormulaCellInput({ kind: "text", value: "a" }, { kind: "text", value: "b" })).toBe(false);
    expect(sameFormulaCellInput({ kind: "boolean", value: true }, { kind: "boolean", value: false })).toBe(false);
    expect(sameFormulaCellInput({ kind: "formula", text: "=1" }, { kind: "formula", text: "=2" })).toBe(false);
  });
});
