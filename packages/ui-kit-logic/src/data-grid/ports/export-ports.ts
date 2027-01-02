// The ports of exporting (hexagonal architecture): what the export use cases need from the outside world, as
// interfaces. Adapters implement them at the edges — jsPDF in `pdf/table-pdf.ts`, ExcelJS and the browser download in
// `@repo/ui`, the server export in the consumer's application. No library type appears here.

import type { PdfTableLayout } from "../export/pdf-layout";
import type { TableDocument, TransferWarning } from "../export/table-document";
import type { WorkbookDocument } from "../export/workbook-model";

/** A finished file: its name, its media type and its bytes. */
export interface ExportFile {
  readonly name: string;
  readonly mediaType: string;
  readonly bytes: Uint8Array;
}

/** Where finished files go: a browser download, a share sheet, a test's memory. */
export interface FileSink {
  save(file: ExportFile): Promise<void>;
}

/** What a renderer or a writer produced, and what it had to change to produce it. */
export interface WrittenBytes {
  readonly bytes: Uint8Array;
  readonly warnings: readonly TransferWarning[];
}

/** Draws a PDF layout. */
export interface PdfRenderer {
  render(layout: PdfTableLayout, signal?: AbortSignal): Promise<WrittenBytes>;
}

/** Writes a workbook as an XLSX file. */
export interface WorkbookWriter {
  write(workbook: WorkbookDocument, signal?: AbortSignal): Promise<Uint8Array>;
}

/** The formats the grid exports. CSV is written by the CSV module, through the same writer port. */
export type ExportFormat = "csv" | "xlsx" | "json" | "pdf";

/** How a writer writes values. */
export interface ExportWriteOptions {
  /** Typed values, or the text a person reads. */
  readonly values: "raw" | "formatted";
  /** Formulas as formulas (where the format has them), or as their results. */
  readonly formulas: "keep" | "values";
  /** The zone whose wall clock dates are written in, where a format has no zones (XLSX). */
  readonly timeZone: string;
}

/** Writes a table document in one format. The CSV module plugs in here. */
export interface TableExportWriter {
  readonly format: ExportFormat;
  readonly mediaType: string;
  /** The file-name extension, without the dot. */
  readonly extension: string;
  write(document: TableDocument, options: ExportWriteOptions, signal?: AbortSignal): Promise<WrittenBytes>;
}

/** What the grid asks the consumer's server export for: everything matching the query, in these columns. */
export interface ServerExportRequest<TQuery> {
  readonly format: ExportFormat;
  /** The grid's current query; the server applies it (and its own permissions). */
  readonly query: TQuery;
  /** Rows the person excluded from "everything matching". */
  readonly excludedIds: readonly string[];
  /** The ids of the columns the export may contain, in order: the server must not add others. */
  readonly columnIds: readonly string[];
  readonly values: "raw" | "formatted";
  readonly formulas: "keep" | "values";
  readonly fileName: string;
  readonly signal: AbortSignal | undefined;
}

/** What a server export answers: a finished file, or the rows for the grid to write. */
export type ServerExportResponse<TRow> =
  | { readonly kind: "file"; readonly file: ExportFile }
  | { readonly kind: "rows"; readonly rows: readonly TRow[] };

/**
 * The consumer's server export (answer 38): the grid never fetches every matching row itself. The consumer's
 * application calls its API, which enforces the permissions.
 */
export type ServerExport<TQuery, TRow> = (request: ServerExportRequest<TQuery>) => Promise<ServerExportResponse<TRow>>;
