// A spreadsheet column as the workbook sees it (spec §5.7, answer 31): what kind of value it holds, whether people may
// edit it, whether its text may be a formula, and its display format. The functions here turn what a person types into
// the column's value, and a value back into the text the editor opens with, so typing the text again gives the same
// value. Refusals are codes; the view words them.

import { z } from "zod";

import { MS_PER_DAY } from "../../time/units";
import type { ColumnFormat } from "../format/column-format";
import { formulaEditorTextOf, readFormulaCellInput, type FormulaCellInput } from "../formulas/input";
import type { GridFillKind } from "../transactions/fill-series";
import { GRID_MAX_CELL_TEXT_LENGTH, type GridCellValue } from "../transactions/record-model";

/**
 * What a column holds. `general` reads typed text as Excel's General format does (numbers, TRUE and FALSE, else text);
 * `date` holds calendar dates as epoch days, so no time zone can move them and a fill counts days and months.
 */
export type WorkbookCellType = "general" | "text" | "number" | "boolean" | "date";

/** One column of a sheet. */
export interface WorkbookColumn {
  readonly id: string;
  /** The column's name in its header, the name box's tooltip and announcements. */
  readonly label: string;
  readonly type: WorkbookCellType;
  readonly readOnly: boolean;
  /** Whether text that starts with `=` is a formula. Off for record fields, so imported text is never evaluated. */
  readonly formulas: boolean;
  /** How values show; `null` for the type's default. */
  readonly format: ColumnFormat | null;
}

/** Why typed text cannot be a column's value. */
export type WorkbookCellRefusal = "read-only" | "too-long" | "not-a-number" | "not-a-boolean" | "not-a-date";

/** Typed text as a column's value, or why it cannot be one. */
export type WorkbookCellParse =
  | { readonly ok: true; readonly value: GridCellValue }
  | { readonly ok: false; readonly code: WorkbookCellRefusal };

const TextSchema = z.string();
const NumberSchema = z.number();
const BooleanSchema = z.boolean();
const NUMERIC_TEXT = /^\s*[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?\s*$/u;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
/** Characters of `YYYY-MM-DD` at the start of `Date#toISOString()`. */
const ISO_DATE_LENGTH = 10;

/** A column of `id`, with every other field at its default: general values, editable, no formulas, the default format. */
export function workbookColumn(id: string, overrides: Partial<Omit<WorkbookColumn, "id">> = {}): WorkbookColumn {
  return { id, label: id, type: "general", readOnly: false, formulas: false, format: null, ...overrides };
}

/** The epoch day of a `YYYY-MM-DD` calendar date, or `null` when the text is not one (`2027-02-30` is not). */
export function epochDayOfIsoDate(text: string): number | null {
  if (!ISO_DATE.test(text)) {
    return null;
  }
  const ms = Date.parse(`${text}T00:00:00.000Z`);
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, ISO_DATE_LENGTH) !== text ? null : ms / MS_PER_DAY;
}

/** The `YYYY-MM-DD` text of an epoch day. A day outside the calendar's range has none. */
export function isoDateOfEpochDay(day: number): string | null {
  const date = new Date(Math.round(day) * MS_PER_DAY);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, ISO_DATE_LENGTH);
}

/** Whether a value in a column is a formula: text that starts with `=`, in a column that holds formulas. */
export function isWorkbookFormula(column: WorkbookColumn, value: GridCellValue): boolean {
  const text = TextSchema.safeParse(value);
  return column.formulas && text.success && text.data.startsWith("=");
}

/** General text: a number, a logical, or text, as `readFormulaCellInput` reads it (a leading `'` forces text). */
function parseGeneral(text: string): GridCellValue {
  const input = readFormulaCellInput(text);
  switch (input.kind) {
    case "empty":
      return null;
    case "formula":
      return input.text;
    case "text":
      return input.value === "" ? null : input.value;
    case "number":
    case "boolean":
      return input.value;
  }
}

/** Text typed into a typed (not general) column. */
function parseTyped(type: Exclude<WorkbookCellType, "general">, text: string): WorkbookCellParse {
  const trimmed = text.trim();
  switch (type) {
    case "text":
      return { ok: true, value: text };
    case "number":
      return NUMERIC_TEXT.test(trimmed) && Number.isFinite(Number(trimmed))
        ? { ok: true, value: Number(trimmed) }
        : { ok: false, code: "not-a-number" };
    case "boolean": {
      const upper = trimmed.toUpperCase();
      return upper === "TRUE" || upper === "FALSE" ? { ok: true, value: upper === "TRUE" } : { ok: false, code: "not-a-boolean" };
    }
    case "date": {
      const day = epochDayOfIsoDate(trimmed);
      return day === null ? { ok: false, code: "not-a-date" } : { ok: true, value: day };
    }
  }
}

/**
 * What typed text becomes in a column: empty text clears the cell; in a formula column, text that starts with `=` is
 * kept as the formula; otherwise the column's type reads it. A read-only column refuses everything.
 */
export function parseWorkbookCellText(column: WorkbookColumn, text: string): WorkbookCellParse {
  if (column.readOnly) {
    return { ok: false, code: "read-only" };
  }
  if (text.length > GRID_MAX_CELL_TEXT_LENGTH) {
    return { ok: false, code: "too-long" };
  }
  if (column.formulas && text.startsWith("=")) {
    return { ok: true, value: text };
  }
  if (column.type === "general") {
    return { ok: true, value: parseGeneral(text) };
  }
  return text === "" ? { ok: true, value: null } : parseTyped(column.type, text);
}

/** The text the editor opens with for a value, so that typing it back gives the same value. */
export function workbookEditTextOf(column: WorkbookColumn, value: GridCellValue): string {
  if (value === null) {
    return "";
  }
  if (isWorkbookFormula(column, value)) {
    return String(value);
  }
  const number = NumberSchema.safeParse(value);
  if (column.type === "date" && number.success) {
    return isoDateOfEpochDay(number.data) ?? String(number.data);
  }
  if (column.type !== "general") {
    const flag = BooleanSchema.safeParse(value);
    return flag.success ? (flag.data ? "TRUE" : "FALSE") : String(value);
  }
  if (number.success) {
    return formulaEditorTextOf({ kind: "number", value: number.data });
  }
  const flag = BooleanSchema.safeParse(value);
  return flag.success
    ? formulaEditorTextOf({ kind: "boolean", value: flag.data })
    : formulaEditorTextOf({ kind: "text", value: String(value) });
}

/** A value as the formula engine's cell input: a formula only where the column holds formulas. */
export function workbookFormulaInputOf(column: WorkbookColumn, value: GridCellValue): FormulaCellInput {
  if (value === null) {
    return { kind: "empty" };
  }
  const number = NumberSchema.safeParse(value);
  if (number.success) {
    return { kind: "number", value: number.data };
  }
  const flag = BooleanSchema.safeParse(value);
  if (flag.success) {
    return { kind: "boolean", value: flag.data };
  }
  const text = String(value);
  return column.formulas && text.startsWith("=") ? { kind: "formula", text } : { kind: "text", value: text };
}

/** How a column's values fill: dates by days and months, numbers by their step, everything else as it looks. */
export function workbookFillKindOf(column: WorkbookColumn): GridFillKind {
  switch (column.type) {
    case "date":
      return "date";
    case "number":
      return "number";
    case "text":
      return "text";
    case "general":
    case "boolean":
      return "auto";
  }
}
