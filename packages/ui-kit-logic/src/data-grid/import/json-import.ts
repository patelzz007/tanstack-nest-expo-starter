// The JSON import parser. It reads the grid's own versioned envelope (`json-format.ts`), with its declared column
// types, or a plain array of flat objects, the shape most tools write. The bytes must be UTF-8; a `__proto__` key is
// dropped while parsing (it could reach a prototype later), and every keyed lookup goes through a `Map`. A nested
// value is kept as its JSON text, with a warning.

import { z } from "zod";

import type { TransferError } from "../export/build-document";
import {
  EMPTY_VALUE,
  EpochMsSchema,
  type ColumnValueType,
  type DocumentScalar,
  type DocumentValue,
} from "../export/document-value";
import { JsonTableDocumentSchema, type JsonCell, type JsonTableDocument } from "../export/json-format";
import type { TransferWarning } from "../export/table-document";
import type { FileSource, ImportRecordParser, ParseContext, ParseOutcome } from "../ports/import-ports";
import { limitBreach, type ParsedRow, type ParsedTable } from "./parsed-table";
import { readSourceBytes } from "./source-bytes";

/** Any JSON value, as `JSON.parse` returns it. */
type JsonValue = z.output<ReturnType<typeof z.json>>;

/** A key that would reach an object's prototype if it were ever assigned. */
const PROTOTYPE_KEY = "__proto__";

/** A scalar JSON value. */
const JsonScalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** A plain array of objects: one record per row. */
const JsonRecordsSchema = z.array(z.record(z.string(), z.json()));

/** A scalar JSON value as a typed value of a column of `type` (epoch ms in a date column are an instant). */
function scalarValue(value: string | number | boolean | null, type: ColumnValueType | null): DocumentScalar {
  if (value === null) {
    return EMPTY_VALUE;
  }
  if (value === true || value === false) {
    return { kind: "boolean", boolean: value };
  }
  const text = z.string().safeParse(value);
  if (text.success) {
    return { kind: "text", text: text.data };
  }
  const number = Number(value);
  const epochMs = EpochMsSchema.safeParse(number);
  return type === "date" && epochMs.success ? { kind: "date", epochMs: epochMs.data } : { kind: "number", number };
}

/** A cell of the envelope as a typed value. */
function envelopeValue(cell: JsonCell | undefined, type: ColumnValueType): DocumentValue {
  if (cell === undefined) {
    return EMPTY_VALUE;
  }
  const scalar = JsonScalarSchema.safeParse(cell);
  if (scalar.success) {
    return scalarValue(scalar.data, type);
  }
  const formula = z.object({ formula: z.string(), result: JsonScalarSchema }).parse(cell);
  return { kind: "formula", formula: formula.formula, result: scalarValue(formula.result, type) };
}

/** The table of the grid's own envelope: its data rows (group, subtotal and totals rows are summaries, not data). */
function envelopeTable(envelope: JsonTableDocument): { readonly table: ParsedTable; readonly warnings: TransferWarning[] } {
  const rows: ParsedRow[] = [];
  let summaries = envelope.totals === null ? 0 : 1;
  for (const [index, row] of envelope.rows.entries()) {
    if (row.kind !== "data") {
      summaries += 1;
      continue;
    }
    const values = new Map(Object.entries(row.values));
    rows.push({
      sourceRow: index + 1,
      cells: envelope.columns.map((column): DocumentValue => envelopeValue(values.get(column.id), column.type)),
    });
  }
  const warnings: TransferWarning[] =
    summaries === 0
      ? []
      : [{ code: "summary-rows-skipped", message: `${String(summaries)} group, subtotal or total row(s) were left out.` }];
  return {
    table: {
      headers: envelope.columns.map((column) => column.header),
      keys: envelope.columns.map((column) => column.id),
      columnTypes: envelope.columns.map((column) => column.type),
      rows,
    },
    warnings,
  };
}

/** The table of a plain array of records: the keys in the order first seen, nested values as their JSON text. */
function recordsTable(
  records: readonly Record<string, JsonValue>[],
  maxColumns: number,
): { readonly table: ParsedTable; readonly warnings: TransferWarning[] } | TransferError {
  const keys: string[] = [];
  const seen = new Set<string>();
  const maps = records.map((record) => new Map(Object.entries(record)));
  for (const map of maps) {
    for (const key of map.keys()) {
      if (!seen.has(key)) {
        seen.add(key);
        keys.push(key);
      }
    }
    if (keys.length > maxColumns) {
      return {
        code: "too-many-columns",
        message: `The file has more than ${String(maxColumns)} columns, the most one import takes.`,
      };
    }
  }
  let nested = 0;
  const rows = maps.map((map, index: number): ParsedRow => ({
    sourceRow: index + 1,
    cells: keys.map((key: string): DocumentValue => {
      const value = map.get(key);
      if (value === undefined) {
        return EMPTY_VALUE;
      }
      const scalar = JsonScalarSchema.safeParse(value);
      if (scalar.success) {
        return scalarValue(scalar.data, null);
      }
      nested += 1;
      return { kind: "text", text: JSON.stringify(value) };
    }),
  }));
  const warnings: TransferWarning[] =
    nested === 0
      ? []
      : [{ code: "nested-values-flattened", message: `${String(nested)} nested value(s) were kept as JSON text.` }];
  return { table: { headers: keys, keys, columnTypes: keys.map((): null => null), rows }, warnings };
}

/** Whether a records result is an error. */
function isTransferError(
  result: { readonly table: ParsedTable; readonly warnings: TransferWarning[] } | TransferError,
): result is TransferError {
  return z.object({ code: z.string(), message: z.string() }).safeParse(result).success;
}

/** Parses JSON text, dropping `__proto__` keys and counting them. */
function parseJson(text: string): { readonly value: JsonValue; readonly dropped: number } | null {
  let dropped = 0;
  try {
    const value: JsonValue = JSON.parse(text, (key: string, entry: JsonValue): JsonValue | undefined => {
      if (key === PROTOTYPE_KEY) {
        dropped += 1;
        return undefined;
      }
      return entry;
    });
    return { value, dropped };
  } catch {
    return null;
  }
}

/** The UTF-8 text of bytes without a byte order mark, or `null` when they are not UTF-8. */
function utf8Text(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    return null;
  }
}

/** The parse of a JSON file's bytes. */
export function parseJsonTable(bytes: Uint8Array, context: Pick<ParseContext, "limits">): ParseOutcome {
  const text = utf8Text(bytes);
  if (text === null) {
    return { ok: false, error: { code: "not-utf8", message: "The file is not UTF-8 text." } };
  }
  const parsed = parseJson(text);
  if (parsed === null) {
    return { ok: false, error: { code: "invalid-json", message: "The file is not valid JSON." } };
  }
  const dropped: TransferWarning[] =
    parsed.dropped === 0
      ? []
      : [{ code: "unsafe-key-dropped", message: `${String(parsed.dropped)} "__proto__" key(s) were ignored.` }];
  const envelope = JsonTableDocumentSchema.safeParse(parsed.value);
  const records = JsonRecordsSchema.safeParse(parsed.value);
  let result: { readonly table: ParsedTable; readonly warnings: TransferWarning[] } | TransferError;
  if (envelope.success) {
    result = envelopeTable(envelope.data);
  } else if (records.success) {
    result = recordsTable(records.data, context.limits.maxColumns);
  } else {
    return {
      ok: false,
      error: { code: "invalid-json", message: "The JSON is neither a grid export nor an array of objects." },
    };
  }
  if (isTransferError(result)) {
    return { ok: false, error: result };
  }
  const breach = limitBreach(result.table, context.limits);
  return breach === null
    ? { ok: true, table: result.table, warnings: [...dropped, ...result.warnings] }
    : { ok: false, error: breach };
}

/**
 * The JSON import parser.
 *
 * **Design:** adapter of the `ImportRecordParser` port; the file is read within the byte limit first.
 */
export function jsonImportParser(): ImportRecordParser {
  return {
    kind: "json",
    parse: async (source: FileSource, context: ParseContext): Promise<ParseOutcome> => {
      const read = await readSourceBytes(source, context.limits.maxBytes, context);
      if (!read.ok) {
        return read;
      }
      context.onProgress?.({ phase: "parsing", done: 0, total: null });
      return parseJsonTable(read.bytes, context);
    },
  };
}
