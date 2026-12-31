// The values a formula works with and a cell shows, and how one kind is read as another (coercion). A value is a
// tagged union, so nothing inspects JavaScript types at run time. A number value is always finite.

import { formulaError, type FormulaErrorValue } from "./errors";

/** A number, text, a logical, an error, or an empty cell. */
export type FormulaValue =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "boolean"; readonly value: boolean }
  | FormulaErrorValue
  | { readonly kind: "empty" };

/** The value of an empty cell. */
export const EMPTY_FORMULA_VALUE: FormulaValue = { kind: "empty" };

/** Text that reads as a number: digits with an optional sign, decimal point and exponent, and spaces around them. */
export const FORMULA_NUMERIC_TEXT = /^\s*[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?\s*$/u;

/** A number value, or `#NUM!` when the number is not finite (an overflow, or NaN from `(-8)^(1/3)`). */
export function formulaNumberValue(value: number | null): FormulaValue {
  return value !== null && Number.isFinite(value) ? { kind: "number", value } : formulaError("#NUM!", "number-out-of-range");
}

/** A text value. */
export function formulaTextValue(value: string): FormulaValue {
  return { kind: "text", value };
}

/** A logical value. */
export function formulaBooleanValue(value: boolean): FormulaValue {
  return { kind: "boolean", value };
}

/** A number read for arithmetic: booleans count 1 and 0, empty counts 0, numeric text is read, other text is `#VALUE!`. */
export type FormulaNumberOutcome =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly error: FormulaErrorValue };

/** Reads a value as a number for arithmetic; an error stays that error. */
export function coerceFormulaNumber(value: FormulaValue): FormulaNumberOutcome {
  switch (value.kind) {
    case "number":
      return { ok: true, value: value.value };
    case "boolean":
      return { ok: true, value: value.value ? 1 : 0 };
    case "empty":
      return { ok: true, value: 0 };
    case "text":
      return readNumericText(value.value);
    case "error":
      return { ok: false, error: value };
  }
}

/** Numeric text as a number; any other text, or a number too large for a double, is `#VALUE!`. */
function readNumericText(text: string): FormulaNumberOutcome {
  const number = Number(text);
  return FORMULA_NUMERIC_TEXT.test(text) && Number.isFinite(number)
    ? { ok: true, value: number }
    : { ok: false, error: formulaError("#VALUE!", "wrong-type") };
}

/** A logical read as a condition: zero, FALSE and empty are false; text that is not a number is `#VALUE!`. */
export type FormulaBooleanOutcome =
  | { readonly ok: true; readonly value: boolean }
  | { readonly ok: false; readonly error: FormulaErrorValue };

/** Reads a value as a condition; an error stays that error. Excel also reads the text TRUE and FALSE. */
export function coerceFormulaBoolean(value: FormulaValue): FormulaBooleanOutcome {
  if (value.kind === "boolean") {
    return { ok: true, value: value.value };
  }
  if (value.kind === "text") {
    const upper = value.value.trim().toUpperCase();
    if (upper === "TRUE" || upper === "FALSE") {
      return { ok: true, value: upper === "TRUE" };
    }
  }
  const number = coerceFormulaNumber(value);
  return number.ok ? { ok: true, value: number.value !== 0 } : number;
}

/** Significant digits a number shows, as a spreadsheet's General format shows them: float noise past them is hidden. */
const DISPLAY_SIGNIFICANT_DIGITS = 15;

/** A number as text, to 15 significant digits: 0.30000000000000004 shows as 0.3. Locale formatting is the renderer's. */
export function formatFormulaNumber(value: number): string {
  return String(Number(value.toPrecision(DISPLAY_SIGNIFICANT_DIGITS)));
}

/** A value as the plain text a cell shows and `&` joins: numbers to 15 digits, TRUE / FALSE, the error code, or "". */
export function formatFormulaValue(value: FormulaValue): string {
  switch (value.kind) {
    case "number":
      return formatFormulaNumber(value.value);
    case "text":
      return value.value;
    case "boolean":
      return value.value ? "TRUE" : "FALSE";
    case "error":
      return value.code;
    case "empty":
      return "";
  }
}

/** Whether two values are the same: same kind and same content (errors by code and reason). */
export function sameFormulaValue(left: FormulaValue, right: FormulaValue): boolean {
  switch (left.kind) {
    case "number":
      return right.kind === "number" && left.value === right.value;
    case "text":
      return right.kind === "text" && left.value === right.value;
    case "boolean":
      return right.kind === "boolean" && left.value === right.value;
    case "error":
      return right.kind === "error" && left.code === right.code && left.reason === right.reason;
    case "empty":
      return right.kind === "empty";
  }
}
