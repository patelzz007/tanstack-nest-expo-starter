// What a cell holds before it is worked out, and how the text a person types becomes one. A formula is only ever a
// formula because it was marked as one: text from an import or a record stays text even when it starts with `=`, and
// a leading `'` in the editor forces text, as in Excel.

import { z } from "zod";

import { isFormulaLogicalLiteral } from "./a1";
import { isFormulaText } from "./parser";
import {
  formulaBooleanValue,
  EMPTY_FORMULA_VALUE,
  FORMULA_NUMERIC_TEXT,
  formulaNumberValue,
  formulaTextValue,
  type FormulaValue,
} from "./values";

/** A cell's input: empty, a typed literal (never evaluated), or a formula marked as one. */
export const FormulaCellInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("empty") }),
  z.object({ kind: z.literal("number"), value: z.number() }),
  z.object({ kind: z.literal("text"), value: z.string() }),
  z.object({ kind: z.literal("boolean"), value: z.boolean() }),
  z.object({ kind: z.literal("formula"), text: z.string() }),
]);

/** One cell's input. */
export type FormulaCellInput = z.output<typeof FormulaCellInputSchema>;

/** The empty input. */
export const EMPTY_FORMULA_CELL_INPUT: FormulaCellInput = { kind: "empty" };

/** A literal input: anything but a formula. */
export type FormulaLiteralInput = Exclude<FormulaCellInput, { readonly kind: "formula" }>;

/**
 * What the text a person typed into a cell means: `'…` is text (the quote is dropped); `=…` is a formula; a number is
 * a number; TRUE and FALSE are logicals; "" is empty; anything else is text.
 */
export function readFormulaCellInput(text: string): FormulaCellInput {
  if (text === "") {
    return EMPTY_FORMULA_CELL_INPUT;
  }
  if (text.startsWith("'")) {
    return { kind: "text", value: text.slice(1) };
  }
  if (isFormulaText(text)) {
    return { kind: "formula", text };
  }
  const number = Number(text);
  if (FORMULA_NUMERIC_TEXT.test(text) && Number.isFinite(number)) {
    return { kind: "number", value: number };
  }
  if (isFormulaLogicalLiteral(text.trim())) {
    return { kind: "boolean", value: text.trim().toUpperCase() === "TRUE" };
  }
  return { kind: "text", value: text };
}

/** Whether text typed as-is would be read as something other than this text, so the editor must show it quoted. */
function needsQuote(text: string): boolean {
  const read = readFormulaCellInput(text);
  return read.kind !== "text" || read.value !== text;
}

/** The text the editor shows for a literal input, so that typing it back gives the same input. */
export function formulaEditorTextOf(input: FormulaLiteralInput): string {
  switch (input.kind) {
    case "empty":
      return "";
    case "number":
      return String(input.value);
    case "boolean":
      return input.value ? "TRUE" : "FALSE";
    case "text":
      return input.value !== "" && needsQuote(input.value) ? `'${input.value}` : input.value;
  }
}

/** A literal input's value: a number that is not finite is `#NUM!`; text is text, even when it starts with `=`. */
export function formulaLiteralValue(input: FormulaLiteralInput): FormulaValue {
  switch (input.kind) {
    case "empty":
      return EMPTY_FORMULA_VALUE;
    case "number":
      return formulaNumberValue(input.value);
    case "boolean":
      return formulaBooleanValue(input.value);
    case "text":
      return input.value === "" ? EMPTY_FORMULA_VALUE : formulaTextValue(input.value);
  }
}

/** Whether two inputs are the same. */
export function sameFormulaCellInput(left: FormulaCellInput, right: FormulaCellInput): boolean {
  switch (left.kind) {
    case "empty":
      return right.kind === "empty";
    case "number":
      return right.kind === "number" && left.value === right.value;
    case "text":
      return right.kind === "text" && left.value === right.value;
    case "boolean":
      return right.kind === "boolean" && left.value === right.value;
    case "formula":
      return right.kind === "formula" && left.text === right.text;
  }
}
