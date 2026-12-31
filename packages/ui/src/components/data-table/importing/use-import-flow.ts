"use client";

// The import dialog's work (#51, spec §5.10): reads the file the person picked through the import pipeline (sniffed
// by its bytes, parsed in the Web Worker, within the limits), previews it, runs the import with the consumer's schema
// and committer, retries a failed save, and downloads the error report. Each piece of work has its own abort signal:
// a cancel, another file or closing the dialog stops it, and an answer that arrives afterwards is dropped, so an
// obsolete read or run never overwrites what the person sees now. Each action takes what its step holds, so none can
// be called from the wrong step.

import {
  buildImportErrorReport,
  csvExportWriter,
  exportFileName,
  type ImportProgress,
  type ImportResult,
  parseImportFile,
  type PendingCommit,
  previewImport,
  retryImport,
  type RowError,
  runImport,
} from "@repo/ui-kit-logic";
import { browserFileSource } from "@repo/ui/internal/data-grid/adapters/files/browser-files";
import {
  type ImportChoices,
  type ImportFile,
  type ImportFlowState,
  initialImportFlow,
  nextImportFlow,
} from "@repo/ui/internal/data-grid/features/importing/import-flow";
import type { ImportingConfig } from "@repo/ui/internal/data-grid/features/importing/importing-options";
import * as React from "react";

/** What the dialog can do at each step. */
export interface ImportFlowHandle<TRecord> {
  readonly state: ImportFlowState<TRecord>;
  /** Reads a picked file; a file being read already is dropped. */
  choose(file: File): void;
  mapField(fieldId: string, source: number | null): void;
  setMode(mode: "atomic" | "partial"): void;
  /** Validates and saves the file's rows with the chosen columns and mode. */
  run(file: ImportFile, choices: ImportChoices): void;
  /** Saves again what a failed save left. */
  retry(pending: PendingCommit<TRecord>): void;
  /** Stops the read or the run in progress. */
  cancel(): void;
  backToMapping(): void;
  /** Stops any work and goes back to choosing a file. */
  restart(): void;
  /** Downloads the file's rows that `errors` name, with what was wrong with each. */
  downloadReport(file: ImportFile, errors: readonly RowError[]): void;
}

/** Lets the page paint between validation batches. */
function nextMacrotask(): Promise<void> {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** The row errors a result lists. */
export function importErrorsOf<TRecord>(result: ImportResult<TRecord>): readonly RowError[] {
  switch (result.kind) {
    case "committed":
    case "rejected":
      return result.errors;
    case "failed":
      return result.retry?.errors ?? [];
    default:
      return [];
  }
}

/** The import dialog's state and actions over `config`. `onFinished` hears every result of a run or a retry. */
export function useImportFlow<TRecord>(
  config: ImportingConfig<TRecord>,
  onFinished?: (result: ImportResult<TRecord>) => void,
): ImportFlowHandle<TRecord> {
  const [state, dispatch] = React.useReducer(nextImportFlow<TRecord>, undefined, initialImportFlow<TRecord>);
  const work = React.useRef<AbortController | null>(null);
  React.useEffect((): (() => void) => (): void => work.current?.abort(), []);

  /** A new signal for a new piece of work; the one before it stops. */
  const begin = (): AbortSignal => {
    work.current?.abort();
    const controller = new AbortController();
    work.current = controller;
    return controller.signal;
  };
  /** Reports progress until the work is stopped. */
  const onProgress =
    (signal: AbortSignal) =>
    (progress: ImportProgress): void => {
      if (!signal.aborted) dispatch({ type: "progress", progress });
    };
  /** Shows a run's result, unless the run was stopped. */
  const finish = (signal: AbortSignal, result: ImportResult<TRecord>): void => {
    if (signal.aborted) return;
    dispatch({ type: "finished", result });
    onFinished?.(result);
  };

  /** Reads, checks and previews `file`. */
  const choose = (file: File): void => {
    const signal = begin();
    dispatch({ type: "read-started", fileName: file.name });
    const timeZone = config.timeZone();
    void parseImportFile(browserFileSource(file), {
      parsers: config.parsers,
      accept: config.formats,
      limits: config.limits,
      timeZone,
      signal,
      onProgress: onProgress(signal),
    }).then((parsed): void => {
      if (signal.aborted) return;
      if (!parsed.ok) {
        dispatch({ type: "read-failed", error: parsed.error });
        return;
      }
      const preview = previewImport(parsed.table, config.fields, { timeZone, number: config.number });
      dispatch({
        type: "read",
        file: { name: file.name, table: parsed.table, preview, warnings: parsed.warnings },
        mode: config.mode,
      });
    });
  };

  /** Validates and commits `file` as `choices` say. */
  const run = (file: ImportFile, choices: ImportChoices): void => {
    const signal = begin();
    dispatch({ type: "run-started" });
    void runImport(
      { kind: "run-import", mapping: choices.mapping, mode: choices.mode },
      file.table,
      {
        fields: config.fields,
        schema: config.schema,
        keyFields: config.keyFields,
        existingKeys: config.existingKeys(),
        timeZone: config.timeZone(),
        number: config.number,
      },
      config.committer,
      { signal, onProgress: onProgress(signal), yieldToHost: nextMacrotask },
    ).then((result: ImportResult<TRecord>): void => finish(signal, result));
  };

  /** Commits again what a failed commit left. */
  const retry = (pending: PendingCommit<TRecord>): void => {
    const signal = begin();
    dispatch({ type: "run-started" });
    void retryImport(pending, config.committer, { signal, onProgress: onProgress(signal) }).then(
      (result: ImportResult<TRecord>): void => finish(signal, result),
    );
  };

  /** Writes the error report as CSV and hands it to the sink. */
  const downloadReport = (file: ImportFile, errors: readonly RowError[]): void => {
    const writer = csvExportWriter();
    const report = buildImportErrorReport(file.table, errors, config.errorReportLabels);
    void writer.write(report, { values: "raw", formulas: "values", timeZone: config.timeZone() }).then((written) =>
      config.sink().save({
        name: exportFileName(config.errorReportLabels.title, writer.extension),
        mediaType: writer.mediaType,
        bytes: written.bytes,
      }),
    );
  };

  return {
    state,
    choose,
    mapField: (fieldId: string, source: number | null): void => dispatch({ type: "map-field", fieldId, source }),
    setMode: (mode: "atomic" | "partial"): void => dispatch({ type: "set-mode", mode }),
    run,
    retry,
    cancel: (): void => {
      work.current?.abort();
      dispatch({ type: "cancel" });
    },
    backToMapping: (): void => dispatch({ type: "back-to-mapping" }),
    restart: (): void => {
      work.current?.abort();
      dispatch({ type: "restart" });
    },
    downloadReport,
  };
}
