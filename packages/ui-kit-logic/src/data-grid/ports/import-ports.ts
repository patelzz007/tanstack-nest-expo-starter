// The ports of importing (hexagonal architecture): the file being read, the parsers of each content kind (JSON and
// XLSX here, CSV from the CSV module, any of them possibly behind a Web Worker), the workbook reader (ExcelJS on the
// web) and the consumer's committer, which saves the validated records. No library type appears here.

import type { TransferError } from "../export/build-document";
import type { TransferWarning } from "../export/table-document";
import type { ReadWorkbook } from "../export/workbook-model";
import type { ImportContentKind, ImportLimits, ParsedTable } from "../import/parsed-table";

/** A file to import: a browser `File`, a phone's document, a test's bytes. Its name and media type are only claims. */
export interface FileSource {
  readonly name: string;
  readonly size: number;
  /** The media type the file claims; never trusted, only compared with what the bytes are. */
  readonly mediaType: string;
  /** The bytes from `start` up to `end` (exclusive). */
  read(start: number, end: number): Promise<Uint8Array>;
  /** The bytes in chunks of at most `chunkSize`, so a large file is never read at once. */
  chunks(chunkSize: number, signal?: AbortSignal): AsyncIterable<Uint8Array>;
}

/** How far an import has come. `total` is `null` while unknown. */
export interface ImportProgress {
  readonly phase: "reading" | "parsing" | "validating" | "committing";
  readonly done: number;
  readonly total: number | null;
}

/** What a parser is given besides the file. */
export interface ParseContext {
  readonly limits: ImportLimits;
  /** The zone a date without one is read in (a spreadsheet date, an ISO text without an offset). */
  readonly timeZone: string;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: ImportProgress) => void;
}

/** A parsed file, or why it could not be parsed. */
export type ParseOutcome =
  | { readonly ok: true; readonly table: ParsedTable; readonly warnings: readonly TransferWarning[] }
  | { readonly ok: false; readonly error: TransferError };

/** Parses files of one content kind into a parsed table. The CSV module plugs in here as `text`. */
export interface ImportRecordParser {
  readonly kind: ImportContentKind;
  parse(source: FileSource, context: ParseContext): Promise<ParseOutcome>;
}

/** Reads an XLSX file into the workbook model. */
export interface WorkbookReader {
  read(bytes: Uint8Array, signal?: AbortSignal): Promise<ReadWorkbook>;
}

/** A record that passed validation, with the row it came from. */
export interface ValidRecord<TRecord> {
  readonly sourceRow: number;
  readonly record: TRecord;
}

/** A batch of records to save: all or nothing (atomic), or each on its own (partial). */
export interface CommitBatch<TRecord> {
  readonly mode: "atomic" | "partial";
  readonly records: readonly ValidRecord<TRecord>[];
}

/** What saving a batch did: saved (with the rows the server refused), or failed (and whether a retry may succeed). */
export type CommitOutcome =
  | { readonly kind: "committed"; readonly rejected: readonly { readonly sourceRow: number; readonly message: string }[] }
  | { readonly kind: "failed"; readonly message: string; readonly retryable: boolean };

/**
 * The consumer's committer: its application saves the records (the API validates again and enforces permissions).
 * `supportsAtomic` says whether it can save a batch all or nothing; an atomic import needs it.
 */
export interface ImportCommitter<TRecord> {
  readonly supportsAtomic: boolean;
  commit(batch: CommitBatch<TRecord>, signal?: AbortSignal): Promise<CommitOutcome>;
}
