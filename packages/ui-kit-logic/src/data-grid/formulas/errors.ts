// The formula engine's error values. A formula never throws on what a person typed: every failure is one of these
// values, which a cell shows and which flows on through every formula that reads it (errors propagate).

import { z } from "zod";

/**
 * What a cell shows when its formula cannot give a value.
 *
 * - `#DIV/0!`: a division by zero, or an average of nothing.
 * - `#REF!`: a reference to a cell, row, column or sheet that does not exist (deleted, or shifted off the grid).
 * - `#NAME?`: an unknown function or named range.
 * - `#VALUE!`: a value of the wrong kind, such as text where a number is needed, or a range where one value is.
 * - `#NUM!`: a number out of range (an overflow, `0^0`), or a formula that went past an evaluation limit.
 * - `#CYCLE!`: the formula depends on itself, directly or through other cells (a circular reference). Not an Excel
 *   code: Excel warns and shows 0, which hides the mistake.
 * - `#ERROR!`: the text is not a formula the grammar accepts, or is longer or deeper than the limits allow.
 */
export const FormulaErrorCodeSchema = z.enum(["#DIV/0!", "#REF!", "#NAME?", "#VALUE!", "#NUM!", "#CYCLE!", "#ERROR!"]);

/** One of the formula error codes. */
export type FormulaErrorCode = z.output<typeof FormulaErrorCodeSchema>;

/**
 * Why an error value arose, for a tooltip or a test. The code is what a cell shows; the reason says which rule gave it.
 * `propagated` errors keep the reason of the cell they came from.
 */
export const FormulaErrorReasonSchema = z.enum([
  "syntax",
  "too-long",
  "too-deep",
  "divide-by-zero",
  "missing-reference",
  "off-grid",
  "unknown-sheet",
  "unknown-function",
  "unknown-name",
  "wrong-type",
  "range-in-value-position",
  "argument-count",
  "number-out-of-range",
  "range-too-large",
  "step-limit",
  "function-failed",
  "cycle",
  "literal",
]);

/** One of the reasons an error value can carry. */
export type FormulaErrorReason = z.output<typeof FormulaErrorReasonSchema>;

/** An error value: the code a cell shows and the reason behind it. */
export interface FormulaErrorValue {
  readonly kind: "error";
  readonly code: FormulaErrorCode;
  readonly reason: FormulaErrorReason;
}

/** Builds an error value. */
export function formulaError(code: FormulaErrorCode, reason: FormulaErrorReason): FormulaErrorValue {
  return { kind: "error", code, reason };
}
