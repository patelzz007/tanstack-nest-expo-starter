// Runs one export from a grid (CQRS: the export command in, an outcome out). It loads the format's writer only when
// the grid writes the file itself (a server export answers with its own file), builds the command from the person's
// choices and hands both to the domain's `executeExport` with the file sink. Every failure, a cancel included, is an
// outcome, never a throw, so the dialog can always say what happened.

import { type ExportContent, type ExportOutcome, executeExport, type FileSink, type TableExportWriter } from "@repo/ui-kit-logic";

import { type DataTableExportSource, type DataTableServerExport, type ExportChoices, exportCommandOf } from "./export-plan";
import type { ExportWriterLoaders } from "./export-writers";

/** One export to run. */
export interface DataTableExportRun<TRow> {
  readonly choices: ExportChoices;
  readonly source: DataTableExportSource<TRow>;
  readonly serverExport: DataTableServerExport | undefined;
  readonly loaders: ExportWriterLoaders;
  readonly sink: FileSink;
  readonly signal: AbortSignal;
}

/** The message of a thrown value. */
function messageOf<TThrown>(error: TThrown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The page as the export writes it: what the grid says it draws (a grouped view's groups), an outline when it says how
 * deep each row sits, flat rows otherwise.
 */
function pageContent<TRow>(source: DataTableExportSource<TRow>): ExportContent<TRow> {
  const { depthOf } = source;
  if (source.content !== undefined) return source.content;
  return depthOf === undefined
    ? { kind: "rows", rows: source.currentPage }
    : { kind: "outline", rows: source.currentPage.map((row: TRow) => ({ row, depth: depthOf(row) })) };
}

/** Exports what the person chose. */
export async function runDataTableExport<TRow>(run: DataTableExportRun<TRow>): Promise<ExportOutcome> {
  const { choices, source, serverExport, loaders, sink, signal } = run;
  const command = exportCommandOf(choices, source, source.title);
  let writers: readonly TableExportWriter[] = [];
  if (command.rows.kind !== "all-matching") {
    try {
      writers = [await loaders[choices.format]()];
    } catch (error) {
      return { ok: false, error: { code: "writer-unavailable", message: messageOf(error) } };
    }
  }
  return executeExport(command, {
    title: source.title,
    columns: source.columns,
    rowId: source.rowId,
    currentPage: pageContent(source),
    loadedRows: source.loadedRows,
    ...(source.pivot === undefined ? {} : { pivot: source.pivot }),
    // The grand total belongs to what the grid shows, so it goes under "this page" only.
    ...(source.totals === undefined || command.rows.kind !== "current-page" ? {} : { totals: source.totals }),
    query: source.query,
    ...(serverExport === undefined ? {} : { serverExport }),
    writers,
    sink,
    timeZone: source.timeZone,
    signal,
  });
}
