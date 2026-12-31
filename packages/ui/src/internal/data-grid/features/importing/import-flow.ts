// The import dialog's steps as a pure state machine (#51, spec §5.10): choose a file, read it, check its columns,
// run the import, see what happened. Every step can be left: a read can be cancelled or fail back to choosing, a run
// can be cancelled or fail back to its result with a retry, and a result goes back to the columns. The async work
// (reading in the Web Worker, validating, committing) happens outside; it reports here with events, so the dialog's
// behaviour is tested without timers or files.

import {
  checkMapping,
  type ImportField,
  type ImportMapping,
  type ImportMappingEntry,
  type ImportPreview,
  type ImportProgress,
  type ImportResult,
  type MappingIssue,
  type ParsedTable,
  type TransferError,
  type TransferWarning,
} from "@repo/ui-kit-logic";

/** A file read and previewed: what the columns step and everything after it work on. */
export interface ImportFile {
  readonly name: string;
  readonly table: ParsedTable;
  readonly preview: ImportPreview;
  readonly warnings: readonly TransferWarning[];
}

/** What the person has chosen on the columns step. */
export interface ImportChoices {
  readonly mapping: ImportMapping;
  readonly mode: "atomic" | "partial";
}

/** Where the dialog is. */
export type ImportFlowState<TRecord> =
  | { readonly step: "choose"; readonly error: TransferError | null }
  | { readonly step: "reading"; readonly fileName: string; readonly progress: ImportProgress | null }
  | { readonly step: "map"; readonly file: ImportFile; readonly choices: ImportChoices }
  | {
      readonly step: "running";
      readonly file: ImportFile;
      readonly choices: ImportChoices;
      readonly progress: ImportProgress | null;
    }
  | {
      readonly step: "result";
      readonly file: ImportFile;
      readonly choices: ImportChoices;
      readonly result: ImportResult<TRecord>;
    };

/** What happens to the dialog. */
export type ImportFlowEvent<TRecord> =
  | { readonly type: "read-started"; readonly fileName: string }
  | { readonly type: "progress"; readonly progress: ImportProgress }
  | { readonly type: "read-failed"; readonly error: TransferError }
  | { readonly type: "read"; readonly file: ImportFile; readonly mode: "atomic" | "partial" }
  | { readonly type: "map-field"; readonly fieldId: string; readonly source: number | null }
  | { readonly type: "set-mode"; readonly mode: "atomic" | "partial" }
  | { readonly type: "run-started" }
  | { readonly type: "finished"; readonly result: ImportResult<TRecord> }
  | { readonly type: "cancel" }
  | { readonly type: "back-to-mapping" }
  | { readonly type: "restart" };

/** The first step. */
export function initialImportFlow<TRecord>(): ImportFlowState<TRecord> {
  return { step: "choose", error: null };
}

/** The mapping with one field's column changed. */
function remapped(mapping: ImportMapping, fieldId: string, source: number | null): ImportMapping {
  return mapping.map((entry: ImportMappingEntry): ImportMappingEntry =>
    entry.fieldId === fieldId ? { fieldId, source } : entry,
  );
}

/** The cancelled result of a run. */
const CANCELLED = { kind: "cancelled" } satisfies ImportResult<null>;

/**
 * The dialog after `event`. An event that does not fit the step (a late progress report after a cancel, a run's end
 * after the dialog moved on) leaves it as it is, so an obsolete answer never overwrites a newer state.
 */
export function nextImportFlow<TRecord>(
  state: ImportFlowState<TRecord>,
  event: ImportFlowEvent<TRecord>,
): ImportFlowState<TRecord> {
  switch (event.type) {
    case "read-started":
      return { step: "reading", fileName: event.fileName, progress: null };
    case "restart":
      return initialImportFlow();
    case "progress":
      return state.step === "reading" || state.step === "running" ? { ...state, progress: event.progress } : state;
    case "read-failed":
      return state.step === "reading" ? { step: "choose", error: event.error } : state;
    case "read":
      return state.step === "reading"
        ? { step: "map", file: event.file, choices: { mapping: event.file.preview.suggestedMapping, mode: event.mode } }
        : state;
    case "map-field":
      return state.step === "map"
        ? { ...state, choices: { ...state.choices, mapping: remapped(state.choices.mapping, event.fieldId, event.source) } }
        : state;
    case "set-mode":
      return state.step === "map" ? { ...state, choices: { ...state.choices, mode: event.mode } } : state;
    case "run-started":
      return state.step === "map" || state.step === "result"
        ? { step: "running", file: state.file, choices: state.choices, progress: null }
        : state;
    case "finished":
      return state.step === "running"
        ? { step: "result", file: state.file, choices: state.choices, result: event.result }
        : state;
    case "cancel":
      if (state.step === "reading") return initialImportFlow();
      return state.step === "running" ? { step: "result", file: state.file, choices: state.choices, result: CANCELLED } : state;
    case "back-to-mapping":
      return state.step === "result" ? { step: "map", file: state.file, choices: state.choices } : state;
  }
}

/** What stops the columns step from running: the mapping's issues against the fields and the file's columns. */
export function importMappingIssues(
  file: ImportFile,
  choices: ImportChoices,
  fields: readonly ImportField[],
): readonly MappingIssue[] {
  const checked = checkMapping(choices.mapping, fields, file.table.headers.length);
  return checked.ok ? [] : checked.issues;
}

/** How far `progress` is, as a whole percentage, or `null` while it is not known. */
export function importPercent(progress: ImportProgress | null): number | null {
  if (progress === null || progress.total === null || progress.total <= 0) return null;
  return Math.min(100, Math.round((progress.done / progress.total) * 100));
}
