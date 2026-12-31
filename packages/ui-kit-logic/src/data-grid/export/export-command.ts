// The export command and its handler (CQRS: a command in, a result out — never the read model). The command says
// what to export: the rows (current page, selected rows, or everything matching through the consumer's server export,
// answer 38), the columns (visible, or every permitted one), raw or formatted values, formulas kept or as values, the
// format and the file name. The handler resolves the rows, builds the table document, writes it with the format's
// writer and hands the file to the `FileSink`. Every failure is a value.

import { z } from "zod";

import type {
  ExportFile,
  ExportFormat,
  FileSink,
  ServerExport,
  ServerExportResponse,
  TableExportWriter,
} from "../ports/export-ports";
import {
  buildPivotDocument,
  buildTableDocument,
  ColumnScopeSchema,
  type BuildDocumentResult,
  type ExportColumnDefinition,
  type ExportContent,
  type ExportMappingEntry,
  type ExportTotalsInput,
  type PivotExportMatrix,
  type TransferError,
} from "./build-document";
import type { PageSetupInput, TableDocument, TransferWarning } from "./table-document";
import { exportFileName } from "./text-safety";

/** The formats the grid exports. */
export const ExportFormatSchema = z.enum(["csv", "xlsx", "json", "pdf"]);

/** Which rows go out. */
export const ExportRowScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("current-page") }),
  z.object({ kind: z.literal("selected"), rowIds: z.array(z.string()) }),
  z.object({ kind: z.literal("all-matching"), excludedIds: z.array(z.string()).default([]) }),
]);

/** Which rows go out. */
export type ExportRowScope = z.output<typeof ExportRowScopeSchema>;

/** The export command. */
export const ExportCommandSchema = z.object({
  kind: z.literal("export"),
  format: ExportFormatSchema,
  rows: ExportRowScopeSchema,
  columns: ColumnScopeSchema.default("visible"),
  values: z.enum(["raw", "formatted"]).default("raw"),
  formulas: z.enum(["keep", "values"]).default("values"),
  fileName: z.string().default("export"),
});

/** The export command, parsed. */
export type ExportCommand = z.output<typeof ExportCommandSchema>;

/** The export command as a caller writes it: defaults may be left out. */
export type ExportCommandInput = z.input<typeof ExportCommandSchema>;

/** What the handler needs from the grid and the outside world. */
export interface ExportContext<TRow, TQuery> {
  readonly title: string;
  readonly columns: readonly ExportColumnDefinition<TRow>[];
  readonly rowId: (row: TRow) => string;
  /** What the grid shows now: the current page, flat or grouped. */
  readonly currentPage: ExportContent<TRow>;
  /** Every row the grid has loaded, to find the selected ones. */
  readonly loadedRows: readonly TRow[];
  /** The pivot the grid shows, when it is pivoted: the current page exports it instead of the rows. */
  readonly pivot?: PivotExportMatrix;
  readonly mapping?: readonly ExportMappingEntry<TRow>[];
  readonly totals?: ExportTotalsInput;
  readonly page?: PageSetupInput;
  readonly query: TQuery;
  /** The consumer's server export; without one, "everything matching" cannot be exported. */
  readonly serverExport?: ServerExport<TQuery, TRow>;
  readonly writers: readonly TableExportWriter[];
  readonly sink: FileSink;
  /** The zone dates are written in where a format has no zones. `UTC` when left out. */
  readonly timeZone?: string;
  readonly signal?: AbortSignal;
}

/** What an export did. */
export type ExportOutcome =
  | {
      readonly ok: true;
      readonly fileName: string;
      readonly mediaType: string;
      readonly byteLength: number;
      /** The rows written; `null` when the server wrote the file. */
      readonly rowCount: number | null;
      readonly warnings: readonly TransferWarning[];
    }
  | { readonly ok: false; readonly error: TransferError };

/** A failed outcome. */
function failure(code: string, message: string): ExportOutcome {
  return { ok: false, error: { code, message } };
}

/** The message of a thrown value. */
function messageOf<TThrown>(error: TThrown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether the export was aborted (read through a call, so a check after an await is not narrowed away). */
function isAborted(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true;
}

/** The outcome of an aborted export. */
const CANCELLED: ExportOutcome = { ok: false, error: { code: "cancelled", message: "The export was cancelled." } };

/** The selected rows among the loaded ones, in the grid's order, and how many selected ids were not loaded. */
function selectedRows<TRow, TQuery>(
  context: ExportContext<TRow, TQuery>,
  rowIds: readonly string[],
): { readonly rows: readonly TRow[]; readonly missing: number } {
  const wanted = new Set(rowIds);
  const rows = context.loadedRows.filter((row: TRow): boolean => wanted.has(context.rowId(row)));
  return { rows, missing: wanted.size - rows.length };
}

/** The document of `content` under the command. */
function documentOf<TRow, TQuery>(
  command: ExportCommand,
  context: ExportContext<TRow, TQuery>,
  content: ExportContent<TRow>,
): BuildDocumentResult {
  return buildTableDocument({
    title: context.title,
    columns: context.columns,
    scope: command.columns,
    mapping: context.mapping,
    content,
    rowId: context.rowId,
    totals: context.totals,
    page: context.page,
  });
}

/** The ids of the columns an export may contain, for the server: what the document would hold. */
function exportedColumnIds<TRow, TQuery>(command: ExportCommand, context: ExportContext<TRow, TQuery>): readonly string[] {
  const built = documentOf(command, context, { kind: "rows", rows: [] });
  return built.ok ? built.document.columns.map((column): string => column.id) : [];
}

/** Writes a document with `writer` and saves it. */
async function writeAndSave<TRow, TQuery>(
  command: ExportCommand,
  context: ExportContext<TRow, TQuery>,
  writer: TableExportWriter,
  document: TableDocument,
  warnings: readonly TransferWarning[],
): Promise<ExportOutcome> {
  const written = await writer.write(
    document,
    { values: command.values, formulas: command.formulas, timeZone: context.timeZone ?? "UTC" },
    context.signal,
  );
  if (isAborted(context.signal)) {
    return CANCELLED;
  }
  const file: ExportFile = {
    name: exportFileName(command.fileName, writer.extension),
    mediaType: writer.mediaType,
    bytes: written.bytes,
  };
  await context.sink.save(file);
  return {
    ok: true,
    fileName: file.name,
    mediaType: file.mediaType,
    byteLength: file.bytes.byteLength,
    rowCount: document.rows.length,
    warnings: [...warnings, ...written.warnings],
  };
}

/** Saves the file a server export wrote, under a safe name. */
async function saveServerFile<TRow, TQuery>(
  command: ExportCommand,
  context: ExportContext<TRow, TQuery>,
  file: ExportFile,
  extension: string,
): Promise<ExportOutcome> {
  const safe: ExportFile = { ...file, name: exportFileName(file.name.length > 0 ? file.name : command.fileName, extension) };
  await context.sink.save(safe);
  return {
    ok: true,
    fileName: safe.name,
    mediaType: safe.mediaType,
    byteLength: safe.bytes.byteLength,
    rowCount: null,
    warnings: [],
  };
}

/** The extension of a format. */
function extensionOf(format: ExportFormat): string {
  return format;
}

/** Asks the consumer's server export for everything matching, and writes or saves what it answers. */
async function exportAllMatching<TRow, TQuery>(
  command: ExportCommand,
  context: ExportContext<TRow, TQuery>,
  excludedIds: readonly string[],
  writer: TableExportWriter | undefined,
): Promise<ExportOutcome> {
  const serverExport = context.serverExport;
  if (serverExport === undefined) {
    return failure("server-export-missing", "Exporting everything that matches needs the consumer's server export.");
  }
  let response: ServerExportResponse<TRow>;
  try {
    response = await serverExport({
      format: command.format,
      query: context.query,
      excludedIds,
      columnIds: exportedColumnIds(command, context),
      values: command.values,
      formulas: command.formulas,
      fileName: command.fileName,
      signal: context.signal,
    });
  } catch (error) {
    return isAborted(context.signal) ? CANCELLED : failure("server-export-failed", messageOf(error));
  }
  if (response.kind === "file") {
    return saveServerFile(command, context, response.file, writer?.extension ?? extensionOf(command.format));
  }
  if (writer === undefined) {
    return writerMissing(command.format);
  }
  const built = documentOf(command, context, { kind: "rows", rows: response.rows });
  return built.ok ? writeAndSave(command, context, writer, built.document, built.warnings) : { ok: false, error: built.error };
}

/** The outcome when no writer handles a format. */
function writerMissing(format: ExportFormat): ExportOutcome {
  return failure("writer-missing", `No writer for ${format} is registered.`);
}

/** Exports the current page or the selected rows. */
async function exportLoaded<TRow, TQuery>(
  command: ExportCommand,
  context: ExportContext<TRow, TQuery>,
  writer: TableExportWriter,
): Promise<ExportOutcome> {
  const warnings: TransferWarning[] = [];
  let built: BuildDocumentResult;
  if (command.rows.kind === "selected") {
    const { rows, missing } = selectedRows(context, command.rows.rowIds);
    if (rows.length === 0) {
      return failure("nothing-selected", "None of the selected rows is loaded, so there is nothing to export.");
    }
    if (missing > 0) {
      warnings.push({
        code: "selected-rows-not-loaded",
        message: `${String(missing)} selected row(s) are not loaded and were left out. Export everything matching to include them.`,
      });
    }
    built = documentOf(command, context, { kind: "rows", rows });
  } else {
    built = context.pivot === undefined ? documentOf(command, context, context.currentPage) : buildPivotDocument(context.pivot);
  }
  if (!built.ok) {
    return { ok: false, error: built.error };
  }
  return writeAndSave(command, context, writer, built.document, [...warnings, ...built.warnings]);
}

/**
 * Handles the export command: resolves the rows, builds the document, writes it and saves the file.
 *
 * **How to use:** `await executeExport({ kind: "export", format: "xlsx", rows: { kind: "current-page" } }, context)`.
 * **Design:** command handler; its ports are the writers, the sink and the consumer's server export.
 */
export async function executeExport<TRow, TQuery>(
  input: ExportCommandInput,
  context: ExportContext<TRow, TQuery>,
): Promise<ExportOutcome> {
  const parsed = ExportCommandSchema.safeParse(input);
  if (!parsed.success) {
    return failure("invalid-command", parsed.error.message);
  }
  const command = parsed.data;
  if (isAborted(context.signal)) {
    return CANCELLED;
  }
  const writer = context.writers.find((candidate: TableExportWriter): boolean => candidate.format === command.format);
  try {
    if (command.rows.kind === "all-matching") {
      return await exportAllMatching(command, context, command.rows.excludedIds, writer);
    }
    return writer === undefined ? writerMissing(command.format) : await exportLoaded(command, context, writer);
  } catch (error) {
    return isAborted(context.signal) ? CANCELLED : failure("export-failed", messageOf(error));
  }
}
