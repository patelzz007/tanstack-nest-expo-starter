// The typed value of one cell in an exported or imported table: the "raw" side of a cell, as opposed to the text a
// person reads. Export writers and import parsers speak this one shape, so XLSX, JSON, PDF and CSV agree on what a
// number, a date or a formula is. Dates are instants in epoch milliseconds; a formula keeps its text and, when known,
// its last result. Pure values, parsed with Zod at the edges.

import { z } from "zod";

/** The value types a column holds. `date` is an instant in epoch milliseconds. */
export const ColumnValueTypeSchema = z.enum(["text", "number", "boolean", "date"]);

/** The value types a column holds. */
export type ColumnValueType = z.output<typeof ColumnValueTypeSchema>;

/** The largest instant a JavaScript `Date` holds, in milliseconds either side of 1970 (ECMA-262 §21.4.1.1). */
export const MAX_EPOCH_MS = 8.64e15;

/** An instant in epoch milliseconds: a whole number a `Date` can hold. */
export const EpochMsSchema = z.number().int().min(-MAX_EPOCH_MS).max(MAX_EPOCH_MS);

/** A cell with no value. */
const EmptyValueSchema = z.object({ kind: z.literal("empty") });
/** A cell of text. */
const TextValueSchema = z.object({ kind: z.literal("text"), text: z.string() });
/** A cell of a finite number (`NaN` and the infinities are not numbers here). */
const NumberValueSchema = z.object({ kind: z.literal("number"), number: z.number() });
/** A cell of `true` or `false`. */
const BooleanValueSchema = z.object({ kind: z.literal("boolean"), boolean: z.boolean() });
/** A cell holding an instant. */
const DateValueSchema = z.object({ kind: z.literal("date"), epochMs: EpochMsSchema });

/** A value that is not a formula: what a formula's result can be. */
export const DocumentScalarSchema = z.discriminatedUnion("kind", [
  EmptyValueSchema,
  TextValueSchema,
  NumberValueSchema,
  BooleanValueSchema,
  DateValueSchema,
]);

/** A value that is not a formula. */
export type DocumentScalar = z.output<typeof DocumentScalarSchema>;

/** A formula: its text without the leading `=`, and its last result (`empty` when it was never calculated). */
const FormulaValueSchema = z.object({ kind: z.literal("formula"), formula: z.string(), result: DocumentScalarSchema });

/** The typed value of one cell. */
export const DocumentValueSchema = z.discriminatedUnion("kind", [
  EmptyValueSchema,
  TextValueSchema,
  NumberValueSchema,
  BooleanValueSchema,
  DateValueSchema,
  FormulaValueSchema,
]);

/** The typed value of one cell. */
export type DocumentValue = z.output<typeof DocumentValueSchema>;

/** A formula value. */
export type DocumentFormulaValue = z.output<typeof FormulaValueSchema>;

/** The empty value, shared. */
export const EMPTY_VALUE: DocumentScalar = { kind: "empty" };

/** A formula as a consumer's column reads it: the text (with or without `=`) and, optionally, its last result. */
export interface FormulaInput {
  readonly formula: string;
  readonly result?: string | number | boolean | null;
}

/** What a consumer's column may read from a row. A `date` column reads epoch milliseconds. */
export type CellInput = string | number | boolean | null | undefined | FormulaInput;

/** A scalar input as a typed value; `null`, `undefined`, `NaN` and the infinities match none of these. */
const ScalarInputSchema = z.union([
  z.string().transform((text: string): DocumentScalar => ({ kind: "text", text })),
  z.number().transform((number: number): DocumentScalar => ({ kind: "number", number })),
  z.boolean().transform((boolean: boolean): DocumentScalar => ({ kind: "boolean", boolean })),
]);
const FormulaInputSchema = z.object({
  formula: z.string(),
  result: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
});

/** A scalar input as a value of `type`: numbers stay numbers, epoch milliseconds in a date column become dates. */
function scalarValue(input: CellInput, type: ColumnValueType): DocumentScalar {
  const parsed = ScalarInputSchema.safeParse(input);
  if (!parsed.success) {
    return EMPTY_VALUE;
  }
  const value = parsed.data;
  if (value.kind !== "number" || type !== "date") {
    return value;
  }
  const epochMs = EpochMsSchema.safeParse(value.number);
  return epochMs.success ? { kind: "date", epochMs: epochMs.data } : EMPTY_VALUE;
}

/** A formula's text without its leading `=`, trimmed. */
export function formulaText(formula: string): string {
  return formula.trim().replace(/^=/, "").trim();
}

/**
 * What a cell input is as a typed value of a column of `type`. Text stays text in any column (no data is lost when a
 * row carries a string where a number was expected); `NaN`, the infinities and out-of-range instants are empty.
 *
 * **How to use:** `toDocumentValue(row.amount, "number")`.
 * **Design:** pure function; Zod narrows the input, so no `typeof`.
 */
export function toDocumentValue(input: CellInput, type: ColumnValueType): DocumentValue {
  const formula = FormulaInputSchema.safeParse(input);
  if (formula.success) {
    return {
      kind: "formula",
      formula: formulaText(formula.data.formula),
      result: scalarValue(formula.data.result, type),
    };
  }
  return scalarValue(input, type);
}

/** The ISO 8601 text of an instant in UTC (`2027-01-01T00:00:00.000Z`). */
export function isoInstantText(epochMs: number): string {
  return new Date(epochMs).toISOString();
}

/** The plain text of a scalar: what it reads as when no formatter is given. */
function scalarText(value: DocumentScalar): string {
  switch (value.kind) {
    case "empty": {
      return "";
    }
    case "text": {
      return value.text;
    }
    case "number": {
      return String(value.number);
    }
    case "boolean": {
      return String(value.boolean);
    }
    case "date": {
      return isoInstantText(value.epochMs);
    }
  }
}

/**
 * The default text of a value: numbers as JavaScript writes them, dates as ISO 8601 in UTC, a formula as `=` and its
 * text. A column's own formatter (the viewer's locale and time zone) replaces it.
 */
export function defaultValueText(value: DocumentValue): string {
  return value.kind === "formula" ? `=${value.formula}` : scalarText(value);
}

/** The value a formula stands for when formulas are exported as values: its result. Other values are themselves. */
export function resolvedValue(value: DocumentValue): DocumentScalar {
  return value.kind === "formula" ? value.result : value;
}

/** The text of a value once a formula is replaced by its result. */
export function resolvedValueText(value: DocumentValue): string {
  return scalarText(resolvedValue(value));
}
