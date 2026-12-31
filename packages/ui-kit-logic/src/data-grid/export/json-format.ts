// The grid's JSON interchange format, version 1: a self-describing envelope (`format`, `version`), the columns with
// their value types, and the rows with their kind and depth. Dates are epoch milliseconds in a `date` column; a kept
// formula is `{ "formula", "result" }`. The writer is here; the import side parses the same schema, so an export can
// be imported again without loss (the round-trip tests hold that).

import { z } from "zod";

import { itemAt } from "../../list/item-at";
import { ColumnValueTypeSchema, resolvedValue, type DocumentScalar, type DocumentValue } from "./document-value";
import { cellForExport, EMPTY_CELL, type DocumentCell, type DocumentRow, type TableDocument } from "./table-document";

/** The `format` of the envelope. */
export const JSON_TABLE_FORMAT = "repo.data-grid.table";

/** The version this writer writes and the reader reads. */
export const JSON_TABLE_VERSION = 1;

/** Spaces per level of indentation. */
const JSON_INDENT = 2;

/** A scalar cell in JSON. */
const JsonScalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** A cell in JSON: a scalar, or a kept formula. */
export const JsonCellSchema = z.union([JsonScalarSchema, z.object({ formula: z.string(), result: JsonScalarSchema })]);

/** A cell in JSON. */
export type JsonCell = z.output<typeof JsonCellSchema>;

/** The values of one row, by column id. */
const JsonValuesSchema = z.record(z.string(), JsonCellSchema);

/** One row in JSON. */
export const JsonTableRowSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("data"), id: z.string(), depth: z.number().int().min(0), values: JsonValuesSchema }),
  z.object({
    kind: z.enum(["group", "subtotal"]),
    label: z.string(),
    depth: z.number().int().min(0),
    values: JsonValuesSchema,
  }),
]);

/** One row in JSON. */
export type JsonTableRow = z.output<typeof JsonTableRowSchema>;

/** The whole envelope. */
export const JsonTableDocumentSchema = z.object({
  format: z.literal(JSON_TABLE_FORMAT),
  version: z.literal(JSON_TABLE_VERSION),
  title: z.string(),
  columns: z.array(z.object({ id: z.string(), header: z.string(), type: ColumnValueTypeSchema })),
  rows: z.array(JsonTableRowSchema),
  totals: z.object({ label: z.string(), values: JsonValuesSchema }).nullable(),
});

/** The whole envelope. */
export type JsonTableDocument = z.output<typeof JsonTableDocumentSchema>;

/** How the JSON writer writes values: typed or as their text, and formulas kept or as their results. */
export interface JsonWriteOptions {
  readonly values: "raw" | "formatted";
  readonly formulas: "keep" | "values";
}

/** A scalar as JSON: dates are epoch milliseconds, empty is `null`. */
function scalarJson(value: DocumentScalar): string | number | boolean | null {
  switch (value.kind) {
    case "empty": {
      return null;
    }
    case "text": {
      return value.text;
    }
    case "number": {
      return value.number;
    }
    case "boolean": {
      return value.boolean;
    }
    case "date": {
      return value.epochMs;
    }
  }
}

/** A value as JSON, a formula kept or replaced by its result. */
function valueJson(value: DocumentValue, formulas: "keep" | "values"): JsonCell {
  if (value.kind === "formula" && formulas === "keep") {
    return { formula: value.formula, result: scalarJson(value.result) };
  }
  return scalarJson(resolvedValue(value));
}

/** The values of a row by column id (`Object.fromEntries` defines own properties, so an id never reaches a prototype). */
function valuesJson(
  document: TableDocument,
  cells: readonly DocumentCell[],
  options: JsonWriteOptions,
): Record<string, JsonCell> {
  return Object.fromEntries(
    document.columns.map((column, index: number): [string, JsonCell] => {
      const cell = itemAt(cells, index, EMPTY_CELL);
      return [column.id, valueJson(cellForExport(cell, options.values), options.formulas)];
    }),
  );
}

/** One row as JSON. */
function rowJson(document: TableDocument, row: DocumentRow, options: JsonWriteOptions): JsonTableRow {
  const values = valuesJson(document, row.cells, options);
  return row.kind === "data"
    ? { kind: "data", id: row.id, depth: row.depth, values }
    : { kind: row.kind, label: row.label, depth: row.depth, values };
}

/**
 * The document as the versioned JSON envelope. "Formatted" writes every value as the text a person reads, and marks
 * every column `text`, so importing it again gives the same strings.
 *
 * **Design:** pure function; `JSON.stringify` escapes every string.
 */
export function writeJsonTable(document: TableDocument, options: JsonWriteOptions): string {
  const envelope: JsonTableDocument = {
    format: JSON_TABLE_FORMAT,
    version: JSON_TABLE_VERSION,
    title: document.title,
    columns: document.columns.map((column) => ({
      id: column.id,
      header: column.header,
      type: options.values === "formatted" ? "text" : column.type,
    })),
    rows: document.rows.map((row: DocumentRow) => rowJson(document, row, options)),
    totals:
      document.totals === null
        ? null
        : { label: document.totals.label, values: valuesJson(document, document.totals.cells, options) },
  };
  return JSON.stringify(envelope, null, JSON_INDENT);
}
