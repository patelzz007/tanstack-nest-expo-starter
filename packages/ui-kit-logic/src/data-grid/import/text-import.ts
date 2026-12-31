// The delimited-text import parser (CSV, TSV): the CSV module's streaming parser, plugged into the import engine's
// `ImportRecordParser` port as the `text` kind. The file is read chunk by chunk, decoded as UTF-8 as it streams, and
// pushed to the parser, so a large file is never held as one string. The first record names the columns; the
// delimiter and the line ending are detected. Every field is text (or empty), and the pipeline infers each column's
// type afterwards, as for any file. A limit reached is an error, never a silent truncation.

import type { CsvIssue } from "../csv/csv-issues";
import { CsvParseOptionsSchema, type CsvParseOptions } from "../csv/csv-options";
import { createCsvParser, type CsvRow, type CsvStreamParser } from "../csv/csv-parser";
import type { DocumentValue } from "../export/document-value";
import type { TransferWarning } from "../export/table-document";
import type { FileSource, ImportRecordParser, ParseContext, ParseOutcome } from "../ports/import-ports";
import { limitBreach, type ImportLimits, type ParsedRow, type ParsedTable } from "./parsed-table";
import { IMPORT_CANCELLED, SOURCE_CHUNK_BYTES, tooLarge } from "./source-bytes";

/** The refusal of a file that is not UTF-8. */
const NOT_UTF8: ParseOutcome = { ok: false, error: { code: "not-utf8", message: "The file is not UTF-8 text." } };

/** What each kind of recovered problem says, after its count. */
const ISSUE_MESSAGES: ReadonlyMap<string, string> = new Map([
  ["missing-quote", "field(s) had a quote that was never closed; they were kept as written"],
  ["invalid-quote", "field(s) had text after a closing quote; they were kept as written"],
  ["too-few-fields", "row(s) had fewer fields than the header; the missing cells are empty"],
  ["too-many-fields", "row(s) had more fields than the header; the extra fields were left out"],
  ["undetectable-delimiter", "time(s) the delimiter could not be detected, so a comma was used"],
]);

/** The parse options of an import: a header row, the dialect detected, blank lines skipped, within the limits. */
function importParseOptions(limits: ImportLimits): CsvParseOptions {
  return CsvParseOptionsSchema.parse({ header: true, skipEmpty: "empty", maxBytes: limits.maxBytes, maxRows: limits.maxRows });
}

/** The text of the next chunk (or, with no chunk, the end of the input), or `null` when the bytes are not UTF-8. */
function decoded(decoder: TextDecoder, chunk: Uint8Array | undefined): string | null {
  try {
    return chunk === undefined ? decoder.decode() : decoder.decode(chunk, { stream: true });
  } catch {
    return null;
  }
}

/** Appends rows one by one: one chunk can complete more rows than a spread may pass as arguments. */
function appendRows(target: CsvRow[], rows: readonly CsvRow[]): void {
  for (const row of rows) {
    target.push(row);
  }
}

/** Whether the parser stopped at a limit, so the rest of the file is not read (a file whose size lied stops here). */
function reachedLimit(issues: readonly CsvIssue[]): boolean {
  return issues.some((issue: CsvIssue): boolean => issue.kind === "row-limit" || issue.kind === "byte-limit");
}

/** One field as a cell: empty, or text for the pipeline to infer a type from. */
function fieldValue(field: string): DocumentValue {
  return field === "" ? { kind: "empty" } : { kind: "text", text: field };
}

/** A parsed row, one cell per header (missing fields are empty, extra ones dropped), numbered as in the file. */
function parsedRow(row: CsvRow, columns: number): ParsedRow {
  return {
    sourceRow: row.record,
    cells: Array.from({ length: columns }, (_cell, index: number): DocumentValue => fieldValue(row.fields.at(index) ?? "")),
  };
}

/** One warning per kind of problem the parser recovered from, with how many there were. */
function issueWarnings(issues: readonly CsvIssue[]): TransferWarning[] {
  const counts = new Map<string, number>();
  for (const issue of issues) {
    counts.set(issue.kind, (counts.get(issue.kind) ?? 0) + 1);
  }
  const warnings: TransferWarning[] = [];
  if (counts.has("renamed-header")) {
    warnings.push({ code: "headers-renamed", message: "Some columns had the same header; later ones were renamed." });
  }
  for (const [kind, message] of ISSUE_MESSAGES) {
    const count = counts.get(kind);
    if (count !== undefined) {
      warnings.push({ code: `csv-${kind}`, message: `${String(count)} ${message}.` });
    }
  }
  return warnings;
}

/** Reads the whole source through the parser: its rows, or the refusal of bytes that are not UTF-8. */
async function readRows(source: FileSource, context: ParseContext, parser: CsvStreamParser): Promise<CsvRow[] | null> {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const rows: CsvRow[] = [];
  let read = 0;
  for await (const chunk of source.chunks(SOURCE_CHUNK_BYTES, context.signal)) {
    read += chunk.byteLength;
    const text = decoded(decoder, chunk);
    if (text === null) {
      return null;
    }
    appendRows(rows, parser.push(text));
    context.onProgress?.({ phase: "parsing", done: read, total: source.size });
    if (reachedLimit(parser.issues())) {
      break;
    }
  }
  const rest = decoded(decoder, undefined);
  if (rest === null) {
    return null;
  }
  appendRows(rows, parser.push(rest));
  return rows;
}

/**
 * The delimited-text import parser.
 *
 * **How to use:** `parseImportFile(source, { parsers: [textImportParser(), jsonImportParser()] })`.
 * **Design:** adapter of the `ImportRecordParser` port over the CSV module's streaming parser.
 */
export function textImportParser(): ImportRecordParser {
  return {
    kind: "text",
    parse: async (source: FileSource, context: ParseContext): Promise<ParseOutcome> => {
      const { limits } = context;
      if (source.size > limits.maxBytes) {
        return { ok: false, error: tooLarge(limits.maxBytes) };
      }
      const parser = createCsvParser(importParseOptions(limits), context.signal);
      const rows = await readRows(source, context, parser);
      if (rows === null) {
        return NOT_UTF8;
      }
      if (context.signal?.aborted === true) {
        return { ok: false, error: IMPORT_CANCELLED };
      }
      const ended = parser.end();
      appendRows(rows, ended.rows);
      if (ended.stop.kind === "row-limit") {
        return {
          ok: false,
          error: {
            code: "too-many-rows",
            message: `The file has more than ${String(limits.maxRows)} rows, the most one import takes.`,
          },
        };
      }
      if (ended.stop.kind === "byte-limit") {
        return { ok: false, error: tooLarge(limits.maxBytes) };
      }
      const headers = ended.meta.fields ?? [];
      const table: ParsedTable = {
        headers,
        keys: headers,
        columnTypes: headers.map((): null => null),
        rows: rows.map((row: CsvRow): ParsedRow => parsedRow(row, headers.length)),
      };
      const breach = limitBreach(table, limits);
      return breach === null ? { ok: true, table, warnings: issueWarnings(ended.issues) } : { ok: false, error: breach };
    },
  };
}
