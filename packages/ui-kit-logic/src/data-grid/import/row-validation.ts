// Validating imported rows: each mapped cell is coerced to its field's type, the record is checked with the
// consumer's Zod schema, and duplicates are found by the consumer's key fields, within the file and against the keys
// that already exist. Every failure is a row-level error with the file's row number, for the preview and the error
// report. Work runs in batches, checking for a cancel and yielding between them, so a large file never blocks the
// thread in one piece.

import type { z } from "zod";

import { resolvedValue, type DocumentScalar, type DocumentValue } from "../export/document-value";
import type { ImportProgress, ValidRecord } from "../ports/import-ports";
import type { ImportField, ResolvedMapping } from "./column-mapping";
import type { ParsedRow, ParsedTable } from "./parsed-table";
import { parseBooleanText, parseInstantText, parseLocaleNumber, POINT_DECIMAL, type NumberFormat } from "./type-inference";

/** A value of an imported record before the consumer's schema reads it. Dates are epoch milliseconds. */
export type ImportScalar = string | number | boolean | null;

/** What the consumer's import expects. */
export interface ImportDefinition<TRecord> {
  readonly fields: readonly ImportField[];
  /** Validates one record, built with one key per field id. */
  readonly schema: z.ZodType<TRecord>;
  /** The fields whose values together identify a record, for duplicate detection. */
  readonly keyFields?: readonly string[];
  /** The keys (see {@link importKey}) of the records that already exist. */
  readonly existingKeys?: ReadonlySet<string>;
  readonly number?: NumberFormat;
  /** The zone a date without one is read in. `UTC` when left out. */
  readonly timeZone?: string;
}

/** One row-level error. `fieldId` is `null` when the whole row is at fault. */
export interface RowError {
  readonly sourceRow: number;
  readonly fieldId: string | null;
  readonly code: string;
  readonly message: string;
}

/** A coerced value, or why it could not be. */
export type Coercion =
  | { readonly ok: true; readonly value: ImportScalar }
  | { readonly ok: false; readonly code: string; readonly message: string };

/** A failed coercion. */
function refuse(code: string, message: string): Coercion {
  return { ok: false, code, message };
}

/** A scalar that holds a value. */
type FilledScalar = Exclude<DocumentScalar, { readonly kind: "empty" }>;

/** A filled scalar as text. */
function scalarText(value: FilledScalar): string {
  switch (value.kind) {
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
      return new Date(value.epochMs).toISOString();
    }
  }
}

/** A scalar coerced to a number. */
function toNumber(value: FilledScalar, format: NumberFormat): Coercion {
  if (value.kind === "number") {
    return { ok: true, value: value.number };
  }
  const number = value.kind === "text" ? parseLocaleNumber(value.text, format) : null;
  return number === null ? refuse("not-a-number", `"${scalarText(value)}" is not a number.`) : { ok: true, value: number };
}

/** A scalar coerced to a boolean. */
function toBoolean(value: FilledScalar): Coercion {
  if (value.kind === "boolean") {
    return { ok: true, value: value.boolean };
  }
  if (value.kind === "number" && (value.number === 0 || value.number === 1)) {
    return { ok: true, value: value.number === 1 };
  }
  const boolean = value.kind === "text" ? parseBooleanText(value.text) : null;
  return boolean === null ? refuse("not-a-boolean", `"${scalarText(value)}" is not yes or no.`) : { ok: true, value: boolean };
}

/** A scalar coerced to an instant. */
function toInstant(value: FilledScalar, timeZone: string): Coercion {
  if (value.kind === "date") {
    return { ok: true, value: value.epochMs };
  }
  const instant = value.kind === "text" ? parseInstantText(value.text, timeZone) : null;
  return instant === null ? refuse("not-a-date", `"${scalarText(value)}" is not a date.`) : { ok: true, value: instant };
}

/**
 * A cell coerced to a field's type. Empty is `null` (a required field refuses it); a formula counts as its cached
 * result and is never evaluated, so one without a result is refused.
 */
export function coerceCell(
  value: DocumentValue,
  field: ImportField,
  options: { readonly number: NumberFormat; readonly timeZone: string },
): Coercion {
  if (value.kind === "formula" && value.result.kind === "empty") {
    return refuse("formula-without-value", `The formula =${value.formula} has no calculated value in the file.`);
  }
  const scalar = resolvedValue(value);
  if (scalar.kind === "empty" || (scalar.kind === "text" && scalar.text.trim().length === 0)) {
    return field.required === true ? refuse("required", `"${field.label}" is required.`) : { ok: true, value: null };
  }
  switch (field.type) {
    case "text": {
      return { ok: true, value: scalarText(scalar) };
    }
    case "number": {
      return toNumber(scalar, options.number);
    }
    case "boolean": {
      return toBoolean(scalar);
    }
    case "date": {
      return toInstant(scalar, options.timeZone);
    }
  }
}

/** The separator of the values in a composite key: the ASCII unit separator, which no ordinary value contains. */
const KEY_SEPARATOR = "\u001F";

/** The key of a record from its key fields' values, as {@link ImportDefinition.existingKeys} holds them. */
export function importKey(values: readonly ImportScalar[]): string {
  return values.map((value: ImportScalar): string => (value === null ? "" : String(value))).join(KEY_SEPARATOR);
}

/** How validation runs. */
export interface ValidationOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: ImportProgress) => void;
  /** Rows per batch between cancel checks and yields. */
  readonly batchSize?: number;
  /** Lets the host breathe between batches (a macrotask on the web). A resolved promise by default. */
  readonly yieldToHost?: () => Promise<void>;
}

/** What validation found. */
export type ValidationResult<TRecord> =
  | { readonly kind: "validated"; readonly valid: readonly ValidRecord<TRecord>[]; readonly errors: readonly RowError[] }
  | { readonly kind: "cancelled"; readonly processed: number };

/** The rows per batch by default. */
export const DEFAULT_VALIDATION_BATCH = 1000;

/** One row's record and errors. */
function validateRow<TRecord>(
  row: ParsedRow,
  mapping: ResolvedMapping,
  definition: ImportDefinition<TRecord>,
  options: { readonly number: NumberFormat; readonly timeZone: string },
): { readonly record: TRecord | null; readonly values: ReadonlyMap<string, ImportScalar>; readonly errors: readonly RowError[] } {
  const errors: RowError[] = [];
  const values = new Map<string, ImportScalar>();
  for (const field of definition.fields) {
    const source = mapping.get(field.id) ?? null;
    const cell: DocumentValue = source === null ? { kind: "empty" } : (row.cells.at(source) ?? { kind: "empty" });
    const coerced = coerceCell(cell, field, options);
    if (coerced.ok) {
      values.set(field.id, coerced.value);
    } else {
      errors.push({ sourceRow: row.sourceRow, fieldId: field.id, code: coerced.code, message: coerced.message });
    }
  }
  if (errors.length > 0) {
    return { record: null, values, errors };
  }
  // `Object.fromEntries` defines own properties, so a field id never reaches a prototype.
  const parsed = definition.schema.safeParse(Object.fromEntries(values));
  if (parsed.success) {
    return { record: parsed.data, values, errors };
  }
  return {
    record: null,
    values,
    errors: parsed.error.issues.map((issue): RowError => ({
      sourceRow: row.sourceRow,
      fieldId: issue.path.length === 0 ? null : String(issue.path.at(0)),
      code: "invalid",
      message: issue.message,
    })),
  };
}

/** The duplicate error of a row whose key appeared before, in the file or among the existing records. */
function duplicateError(sourceRow: number, firstRow: number | undefined): RowError {
  return firstRow === undefined
    ? { sourceRow, fieldId: null, code: "duplicate-existing", message: "A record with the same key already exists." }
    : { sourceRow, fieldId: null, code: "duplicate-key", message: `Row ${String(firstRow)} has the same key.` };
}

/**
 * Validates every row of a parsed table under a checked mapping: coercion, the consumer's schema, then duplicates.
 * Rows that fail are reported and left out; only valid rows register a key, so a bad row never blocks a good one.
 *
 * **Design:** pure logic, run in batches with cancel checks; the consumer's schema is its only callback.
 */
export async function validateRows<TRecord>(
  table: ParsedTable,
  mapping: ResolvedMapping,
  definition: ImportDefinition<TRecord>,
  options: ValidationOptions = {},
): Promise<ValidationResult<TRecord>> {
  const coercion = { number: definition.number ?? POINT_DECIMAL, timeZone: definition.timeZone ?? "UTC" };
  const batchSize = Math.max(1, options.batchSize ?? DEFAULT_VALIDATION_BATCH);
  const yieldToHost = options.yieldToHost ?? ((): Promise<void> => Promise.resolve());
  const keyFields = definition.keyFields ?? [];
  const existing = definition.existingKeys ?? new Set<string>();
  const seenKeys = new Map<string, number>();
  const valid: ValidRecord<TRecord>[] = [];
  const errors: RowError[] = [];
  const total = table.rows.length;
  for (let start = 0; start < total; start += batchSize) {
    if (options.signal?.aborted === true) {
      return { kind: "cancelled", processed: start };
    }
    for (const row of table.rows.slice(start, start + batchSize)) {
      const result = validateRow(row, mapping, definition, coercion);
      if (result.record === null) {
        errors.push(...result.errors);
        continue;
      }
      if (keyFields.length > 0) {
        const key = importKey(keyFields.map((fieldId: string): ImportScalar => result.values.get(fieldId) ?? null));
        if (existing.has(key) || seenKeys.has(key)) {
          errors.push(duplicateError(row.sourceRow, seenKeys.get(key)));
          continue;
        }
        seenKeys.set(key, row.sourceRow);
      }
      valid.push({ sourceRow: row.sourceRow, record: result.record });
    }
    options.onProgress?.({ phase: "validating", done: Math.min(total, start + batchSize), total });
    await yieldToHost();
  }
  if (options.signal?.aborted === true) {
    return { kind: "cancelled", processed: total };
  }
  return { kind: "validated", valid, errors };
}
