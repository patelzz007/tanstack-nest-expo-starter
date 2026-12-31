// What a spreadsheet cell shows: its literal value, or its formula's result, written with the cell's or the column's
// format in the viewer's locale and zone. Presentation only (no CQRS here): one pure function, so a cell, the status
// bar and a copy of formatted text agree. A spreadsheet holds money as a plain number of major units, as Excel does, so
// a currency format converts the amount to exact minor units before the shared formatter writes it.

import { z } from "zod";

import { GridDecimal } from "../decimal/decimal";
import { DEFAULT_GRID_ROUNDING_MODE } from "../decimal/rounding";
import { formatCellValue, type ColumnFormat, type FormatContext } from "../format/column-format";
import { minorUnitExponentOf } from "../format/currency";
import type { CellScalar, CellTone, FormatFailure, FormatResult } from "../format/format-result";
import type { FormulaErrorCode, FormulaErrorReason } from "../formulas/errors";
import { formatFormulaNumber, type FormulaValue } from "../formulas/values";
import type { GridCellValue } from "../transactions/record-model";
import { isoDateOfEpochDay, type WorkbookColumn } from "./workbook-column";

/** Where a cell's text sits: numbers at the end, logicals in the middle, text at the start. */
export type WorkbookCellAlign = "start" | "center" | "end";

/** What a cell shows. */
export type WorkbookCellDisplay =
  | { readonly kind: "empty" }
  | {
      readonly kind: "text";
      readonly text: string;
      readonly align: WorkbookCellAlign;
      /** The format's own tone (a negative amount in the `tone` style), or `null`. */
      readonly tone: CellTone | null;
      readonly negative: boolean;
    }
  /** A formula's error value: the code the cell shows, and the reason a tooltip gives. */
  | { readonly kind: "error"; readonly code: FormulaErrorCode; readonly reason: FormulaErrorReason }
  /** A value its format cannot write (text in a currency column): the raw text, and why. */
  | { readonly kind: "invalid"; readonly text: string; readonly reason: FormatFailure };

/** What displaying a cell needs. */
export interface WorkbookDisplayInput {
  readonly column: WorkbookColumn;
  /** The cell's stored value: a literal, or a formula's text. */
  readonly value: GridCellValue;
  /** The formula's result, for a formula cell; `null` for a literal. */
  readonly result: FormulaValue | null;
  /** The cell's own format, which wins over the column's. */
  readonly format: ColumnFormat | null;
  readonly context: FormatContext;
}

const NumberSchema = z.number();
const BooleanSchema = z.boolean();

/** A text display. */
function text(value: string, align: WorkbookCellAlign, tone: CellTone | null = null, negative = false): WorkbookCellDisplay {
  return { kind: "text", text: value, align, tone, negative };
}

/** A logical, as a spreadsheet writes it. */
function logical(value: boolean): WorkbookCellDisplay {
  return text(value ? "TRUE" : "FALSE", "center");
}

/** A formatter's result as a display; `raw` is what an unwritable value shows instead. */
function fromResult(result: FormatResult, align: WorkbookCellAlign, raw: string): WorkbookCellDisplay {
  switch (result.kind) {
    case "formatted":
      return text(result.text, align, result.tone, result.negative);
    case "empty":
      return { kind: "empty" };
    case "invalid":
      return { kind: "invalid", text: raw, reason: result.reason };
  }
}

/** Major units as exact integer minor units of `currency`, or the value unchanged when the code is unknown. */
function minorUnitsOf(amount: number, currency: string): bigint | number {
  const lookup = minorUnitExponentOf(currency);
  const decimal = GridDecimal.parse(amount);
  return lookup.kind === "known" && decimal.ok
    ? decimal.value.toScaledBigInt(lookup.exponent, DEFAULT_GRID_ROUNDING_MODE)
    : amount;
}

/** A number written with a format; epoch days for calendar formats, major units for money. */
function formatNumber(value: number, format: ColumnFormat, context: FormatContext): WorkbookCellDisplay {
  const raw = formatFormulaNumber(value);
  switch (format.type) {
    case "currency":
      return fromResult(formatCellValue(minorUnitsOf(value, format.currency), format, context), "end", raw);
    case "localDate":
      return fromResult(formatCellValue(isoDateOfEpochDay(value) ?? raw, format, context), "end", raw);
    default:
      return fromResult(formatCellValue(value, format, context), "end", raw);
  }
}

/** A number as its format, or its column's type, writes it: General shows up to 15 significant digits. */
function displayNumber(input: WorkbookDisplayInput, value: number): WorkbookCellDisplay {
  if (input.format !== null) {
    return formatNumber(value, input.format, input.context);
  }
  if (input.column.type === "date") {
    return formatNumber(value, { type: "localDate", style: "date" }, input.context);
  }
  return text(formatFormulaNumber(value), "end", null, value < 0);
}

/** A literal value. */
function displayLiteral(input: WorkbookDisplayInput, value: GridCellValue): WorkbookCellDisplay {
  if (value === null) {
    // A format may still say how an empty cell reads; the shared formatter decides, as for every other value.
    return input.format === null
      ? { kind: "empty" }
      : fromResult(formatCellValue(null, input.format, input.context), "start", "");
  }
  const number = NumberSchema.safeParse(value);
  if (number.success) {
    return displayNumber(input, number.data);
  }
  const flag = BooleanSchema.safeParse(value);
  if (flag.success) {
    return input.format?.type === "boolean"
      ? fromResult(formatCellValue(flag.data, input.format, input.context), "center", flag.data ? "TRUE" : "FALSE")
      : logical(flag.data);
  }
  return text(String(value), "start");
}

/** A formula's result. */
function displayResult(input: WorkbookDisplayInput, result: FormulaValue): WorkbookCellDisplay {
  switch (result.kind) {
    case "empty":
      return { kind: "empty" };
    case "error":
      return { kind: "error", code: result.code, reason: result.reason };
    case "text":
      return text(result.value, "start");
    case "boolean":
      return displayLiteral(input, result.value);
    case "number":
      return displayNumber(input, result.value);
  }
}

/** What a cell shows: its formula's result when it has one, else its literal value, in its format. */
export function displayWorkbookCell(input: WorkbookDisplayInput): WorkbookCellDisplay {
  return input.result === null ? displayLiteral(input, input.value) : displayResult(input, input.result);
}

/** The plain text of a display, for an accessible name, the status bar or a copy of what is shown. */
export function workbookDisplayText(display: WorkbookCellDisplay): string {
  switch (display.kind) {
    case "empty":
      return "";
    case "error":
      return display.code;
    case "text":
    case "invalid":
      return display.text;
  }
}

/** A cell's value as a conditional formatting rule reads it: numbers, text and logicals as they are, errors and empty cells as `null`. */
export function workbookScalarOf(value: FormulaValue): CellScalar {
  return value.kind === "error" || value.kind === "empty" ? null : value.value;
}
