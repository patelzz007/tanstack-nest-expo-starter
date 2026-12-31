// The import pipeline, in CQRS terms:
// - `parseImportFile` reads and parses a file: the limits, content sniffing (never the name or the media type), and
//   the parser of the content's kind (JSON, XLSX, or the CSV module's), possibly behind a Web Worker.
// - `previewImport` is the read side: headers, a sample, the inferred types and the suggested mapping.
// - `runImport` handles the run-import command: check the mapping, validate every row, then commit through the
//   consumer's committer, atomically (all or nothing) or partially (the valid rows). It returns a result, never the
//   read model; a failed commit carries what to retry, and `retryImport` commits it again without re-reading the file.

import { itemAt } from "../../list/item-at";
import type { TransferError } from "../export/build-document";
import { EMPTY_VALUE, type ColumnValueType } from "../export/document-value";
import type { TransferWarning } from "../export/table-document";
import type {
  CommitBatch,
  FileSource,
  ImportCommitter,
  ImportProgress,
  ImportRecordParser,
  ValidRecord,
} from "../ports/import-ports";
import { checkMapping, suggestMapping, type ImportField, type ImportMapping, type MappingIssue } from "./column-mapping";
import { claimedContent, claimMismatchWarning, SNIFF_BYTES, sniffContent, type SniffedContent } from "./file-sniff";
import {
  DEFAULT_IMPORT_LIMITS,
  ImportLimitsSchema,
  limitBreach,
  type ImportContentKind,
  type ImportLimitsInput,
  type ParsedRow,
  type ParsedTable,
} from "./parsed-table";
import { validateRows, type ImportDefinition, type RowError, type ValidationOptions } from "./row-validation";
import { IMPORT_CANCELLED, tooLarge } from "./source-bytes";
import { inferColumnType, POINT_DECIMAL, type NumberFormat } from "./type-inference";

/** How a file is read. */
export interface ParseImportOptions {
  /** The parsers by content kind. */
  readonly parsers: readonly ImportRecordParser[];
  /** The kinds this import accepts; every kind a parser handles when left out. */
  readonly accept?: readonly ImportContentKind[];
  readonly limits?: ImportLimitsInput;
  readonly timeZone?: string;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: ImportProgress) => void;
}

/** A parsed file and what it really was, or why it could not be read. */
export type ParseImportResult =
  | {
      readonly ok: true;
      readonly kind: ImportContentKind;
      readonly table: ParsedTable;
      readonly warnings: readonly TransferWarning[];
    }
  | { readonly ok: false; readonly error: TransferError };

/** The import kind sniffed content stands for, or why the grid does not import it. */
function importKind(
  content: SniffedContent,
): { readonly ok: true; readonly kind: ImportContentKind } | { readonly ok: false; readonly error: TransferError } {
  switch (content) {
    case "xlsx":
    case "json":
    case "text": {
      return { ok: true, kind: content };
    }
    case "empty": {
      return { ok: false, error: { code: "empty-file", message: "The file is empty." } };
    }
    case "legacy-xls": {
      return {
        ok: false,
        error: { code: "legacy-xls", message: "This is an old .xls workbook. Save it as .xlsx and import it again." },
      };
    }
    case "pdf": {
      return {
        ok: false,
        error: { code: "unsupported-content", message: "This is a PDF. Import a spreadsheet, CSV or JSON file." },
      };
    }
    case "utf16-text": {
      return { ok: false, error: { code: "not-utf8", message: "The text is UTF-16. Save it as UTF-8 and import it again." } };
    }
    case "binary": {
      return { ok: false, error: { code: "unsupported-content", message: "The file is not a spreadsheet, CSV or JSON file." } };
    }
  }
}

/**
 * Reads and parses a file: within the limits, by what its bytes are, with the parser of that kind.
 *
 * **Design:** use case over the `FileSource` and `ImportRecordParser` ports.
 */
export async function parseImportFile(source: FileSource, options: ParseImportOptions): Promise<ParseImportResult> {
  const warnings: TransferWarning[] = [];
  const parsedLimits = ImportLimitsSchema.safeParse(options.limits ?? {});
  if (!parsedLimits.success) {
    warnings.push({ code: "limits-invalid", message: "The import limits were not usable, so the defaults apply." });
  }
  const limits = parsedLimits.success ? parsedLimits.data : DEFAULT_IMPORT_LIMITS;
  if (source.size > limits.maxBytes) {
    return { ok: false, error: tooLarge(limits.maxBytes) };
  }
  const sniffed = sniffContent(await source.read(0, SNIFF_BYTES));
  const content = importKind(sniffed);
  if (!content.ok) {
    return content;
  }
  const { kind } = content;
  const mismatch = claimMismatchWarning(claimedContent(source.name, source.mediaType), kind);
  if (mismatch !== null) {
    warnings.push(mismatch);
  }
  const parser = options.parsers.find((candidate: ImportRecordParser): boolean => candidate.kind === kind);
  if ((options.accept !== undefined && !options.accept.includes(kind)) || parser === undefined) {
    return { ok: false, error: { code: "unsupported-content", message: `This import does not take ${kind} files.` } };
  }
  if (options.signal?.aborted === true) {
    return { ok: false, error: IMPORT_CANCELLED };
  }
  const outcome = await parser.parse(source, {
    limits,
    timeZone: options.timeZone ?? "UTC",
    signal: options.signal,
    onProgress: options.onProgress,
  });
  if (!outcome.ok) {
    return outcome;
  }
  // A parser in a Web Worker is another program: its limits are checked again here.
  const breach = limitBreach(outcome.table, limits);
  if (breach !== null) {
    return { ok: false, error: breach };
  }
  return { ok: true, kind, table: outcome.table, warnings: [...warnings, ...outcome.warnings] };
}

/** The preview of an import: what the person checks before running it. */
export interface ImportPreview {
  readonly headers: readonly string[];
  readonly sampleRows: readonly ParsedRow[];
  readonly inferredTypes: readonly ColumnValueType[];
  readonly suggestedMapping: ImportMapping;
  readonly rowCount: number;
}

/** How a preview is made. */
export interface PreviewOptions {
  /** Rows in the sample; 20 by default. */
  readonly sampleSize?: number;
  readonly number?: NumberFormat;
  readonly timeZone?: string;
}

/** The rows of the preview sample by default. */
export const DEFAULT_PREVIEW_ROWS = 20;

/**
 * The preview of a parsed file (the read side of an import): a sample, each column's type (declared by the file, or
 * inferred from its values) and the suggested mapping onto the fields.
 */
export function previewImport(table: ParsedTable, fields: readonly ImportField[], options: PreviewOptions = {}): ImportPreview {
  const inference = { number: options.number ?? POINT_DECIMAL, timeZone: options.timeZone ?? "UTC" };
  return {
    headers: table.headers,
    sampleRows: table.rows.slice(0, Math.max(0, options.sampleSize ?? DEFAULT_PREVIEW_ROWS)),
    inferredTypes: table.headers.map(
      (_header: string, index: number): ColumnValueType =>
        table.columnTypes.at(index) ??
        inferColumnType(
          table.rows.map((row: ParsedRow) => itemAt(row.cells, index, EMPTY_VALUE)),
          inference,
        ),
    ),
    suggestedMapping: suggestMapping(table, fields),
    rowCount: table.rows.length,
  };
}

/** The run-import command. */
export interface RunImportCommand {
  readonly kind: "run-import";
  readonly mapping: ImportMapping;
  /** All or nothing, or the valid rows. */
  readonly mode: "atomic" | "partial";
}

/** Validated records waiting to be committed: what a retry commits again. */
export interface PendingCommit<TRecord> {
  readonly mode: "atomic" | "partial";
  readonly records: readonly ValidRecord<TRecord>[];
  /** The row errors validation already found (kept for the result and the report). */
  readonly errors: readonly RowError[];
}

/** What an import did. */
export type ImportResult<TRecord> =
  | {
      readonly kind: "committed";
      readonly mode: "atomic" | "partial";
      readonly committed: number;
      readonly errors: readonly RowError[];
    }
  | { readonly kind: "invalid-mapping"; readonly issues: readonly MappingIssue[] }
  | { readonly kind: "atomic-unsupported" }
  /** Nothing was saved: some rows are invalid (atomic), or the committer refused rows of an atomic batch. */
  | { readonly kind: "rejected"; readonly errors: readonly RowError[] }
  /** Saving failed; `retry` holds what to commit again, or `null` when a retry cannot succeed. */
  | { readonly kind: "failed"; readonly message: string; readonly retry: PendingCommit<TRecord> | null }
  | { readonly kind: "cancelled" };

/** The rows the committer refused, as row errors. */
function rejectedErrors(rejected: readonly { readonly sourceRow: number; readonly message: string }[]): RowError[] {
  return rejected.map((row): RowError => ({ sourceRow: row.sourceRow, fieldId: null, code: "rejected", message: row.message }));
}

/** The message of a thrown value. */
function messageOf<TThrown>(thrown: TThrown): string {
  return thrown instanceof Error ? thrown.message : String(thrown);
}

/**
 * Commits pending records: atomically, a refused row means nothing was saved; partially, refused rows join the errors.
 * A failure (thrown or reported) is a `failed` result that can be retried.
 */
export async function retryImport<TRecord>(
  pending: PendingCommit<TRecord>,
  committer: ImportCommitter<TRecord>,
  options: Pick<ValidationOptions, "signal" | "onProgress"> = {},
): Promise<ImportResult<TRecord>> {
  if (pending.records.length === 0) {
    return { kind: "committed", mode: pending.mode, committed: 0, errors: pending.errors };
  }
  options.onProgress?.({ phase: "committing", done: 0, total: pending.records.length });
  const batch: CommitBatch<TRecord> = { mode: pending.mode, records: pending.records };
  try {
    const outcome = await committer.commit(batch, options.signal);
    if (outcome.kind === "failed") {
      return { kind: "failed", message: outcome.message, retry: outcome.retryable ? pending : null };
    }
    options.onProgress?.({ phase: "committing", done: pending.records.length, total: pending.records.length });
    const refused = rejectedErrors(outcome.rejected);
    if (pending.mode === "atomic" && refused.length > 0) {
      return { kind: "rejected", errors: [...pending.errors, ...refused] };
    }
    return {
      kind: "committed",
      mode: pending.mode,
      committed: pending.records.length - refused.length,
      errors: [...pending.errors, ...refused],
    };
  } catch (error) {
    return options.signal?.aborted === true
      ? { kind: "cancelled" }
      : { kind: "failed", message: messageOf(error), retry: pending };
  }
}

/**
 * Handles the run-import command: checks the mapping, validates every row (cancellable, with progress), and commits
 * the valid records through the consumer's committer. An atomic import needs a committer that supports it, and
 * commits nothing when any row is invalid.
 *
 * **Design:** command handler over the `ImportCommitter` port.
 */
export async function runImport<TRecord>(
  command: RunImportCommand,
  table: ParsedTable,
  definition: ImportDefinition<TRecord>,
  committer: ImportCommitter<TRecord>,
  options: ValidationOptions = {},
): Promise<ImportResult<TRecord>> {
  const checked = checkMapping(command.mapping, definition.fields, table.headers.length);
  if (!checked.ok) {
    return { kind: "invalid-mapping", issues: checked.issues };
  }
  if (command.mode === "atomic" && !committer.supportsAtomic) {
    return { kind: "atomic-unsupported" };
  }
  const validated = await validateRows(table, checked.mapping, definition, options);
  if (validated.kind === "cancelled") {
    return { kind: "cancelled" };
  }
  if (command.mode === "atomic" && validated.errors.length > 0) {
    return { kind: "rejected", errors: validated.errors };
  }
  return retryImport({ mode: command.mode, records: validated.valid, errors: validated.errors }, committer, options);
}
