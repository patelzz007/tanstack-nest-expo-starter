// The import dialog's copy (#51, spec §5.10). English by default; a consumer replaces any string through the
// feature's `labels` option. Counts and names are passed in, so another language can order the words its own way.

import type { ImportContentKind, ImportProgress } from "@repo/ui-kit-logic";

/** Every string the import dialog shows. */
export interface ImportingLabels {
  /** The toolbar button, and the dialog's title. */
  readonly trigger: string;
  readonly title: string;
  readonly chooseDescription: string;
  readonly fileLabel: string;
  /** Each format's name, as the hint under the file field lists them. */
  readonly formatNames: Readonly<Record<ImportContentKind, string>>;
  /** What files the dialog takes and how large: the formats and the row limit, in the reader's words. */
  readonly limits: (formats: string, maxRows: number) => string;
  readonly reading: (fileName: string) => string;
  readonly progress: (progress: ImportProgress) => string;
  readonly cancel: string;
  readonly chooseAnother: string;
  readonly readFailed: string;
  readonly previewTitle: (fileName: string, rows: number) => string;
  readonly sampleCaption: (shown: number, rows: number) => string;
  readonly mappingTitle: string;
  readonly mappingDescription: string;
  readonly notImported: string;
  readonly required: string;
  readonly fileWarnings: string;
  readonly modeLabel: string;
  readonly atomic: string;
  readonly atomicDescription: string;
  readonly atomicUnsupported: string;
  readonly partial: string;
  readonly partialDescription: string;
  readonly run: (rows: number) => string;
  readonly running: string;
  readonly committed: (count: number) => string;
  readonly skipped: (count: number) => string;
  readonly rejected: (count: number) => string;
  readonly failed: string;
  readonly cancelled: string;
  readonly invalidMapping: string;
  readonly errorsTitle: string;
  readonly errorRow: (row: number, field: string | null, message: string) => string;
  readonly moreErrors: (count: number) => string;
  readonly downloadReport: string;
  readonly retry: string;
  readonly backToMapping: string;
  readonly done: string;
  /** What the live region says when an import ends. */
  readonly announceCommitted: (count: number) => string;
}

/** The phase of an import, as a person reads it. */
const PHASE_TEXT: Readonly<Record<ImportProgress["phase"], string>> = {
  reading: "Reading the file",
  parsing: "Reading the rows",
  validating: "Checking the rows",
  committing: "Saving the records",
};

/** "rows" or "row". */
function rowsWord(count: number): string {
  return count === 1 ? "row" : "rows";
}

/** The English copy. */
export const DEFAULT_IMPORTING_LABELS: ImportingLabels = {
  trigger: "Import",
  title: "Import records",
  chooseDescription: "Choose a file. You will see its rows and choose which column fills which field before anything is saved.",
  fileLabel: "File to import",
  formatNames: { text: "CSV", xlsx: "Excel (.xlsx)", json: "JSON" },
  limits: (formats: string, maxRows: number): string => `${formats} files, up to ${maxRows.toLocaleString("en")} rows.`,
  reading: (fileName: string): string => `Reading ${fileName}`,
  progress: (progress: ImportProgress): string =>
    progress.total === null
      ? `${PHASE_TEXT[progress.phase]}…`
      : `${PHASE_TEXT[progress.phase]}: ${progress.done.toLocaleString("en")} of ${progress.total.toLocaleString("en")}`,
  cancel: "Cancel",
  chooseAnother: "Choose another file",
  readFailed: "The file could not be read",
  previewTitle: (fileName: string, rows: number): string => `${fileName}: ${rows.toLocaleString("en")} ${rowsWord(rows)}`,
  sampleCaption: (shown: number, rows: number): string => `The first ${String(shown)} of ${rows.toLocaleString("en")} rows`,
  mappingTitle: "Columns",
  mappingDescription: "Choose the column of the file that fills each field.",
  notImported: "Not imported",
  required: "required",
  fileWarnings: "Read with changes",
  modeLabel: "When some rows have problems",
  atomic: "Import nothing",
  atomicDescription: "Save the records only if every row is valid.",
  atomicUnsupported: "This list cannot save all or nothing.",
  partial: "Import the valid rows",
  partialDescription: "Save the valid rows and list the others.",
  run: (rows: number): string => `Import ${rows.toLocaleString("en")} ${rowsWord(rows)}`,
  running: "Importing",
  committed: (count: number): string => `Imported ${count.toLocaleString("en")} ${count === 1 ? "record" : "records"}.`,
  skipped: (count: number): string =>
    `${count.toLocaleString("en")} ${rowsWord(count)} ${count === 1 ? "was" : "were"} not imported.`,
  rejected: (count: number): string =>
    `Nothing was imported: ${count.toLocaleString("en")} ${rowsWord(count)} ${count === 1 ? "has" : "have"} problems. Fix the file, or import the valid rows.`,
  failed: "The records could not be saved",
  cancelled: "The import was cancelled. Records already saved are kept.",
  invalidMapping: "The columns do not fit the fields",
  errorsTitle: "Problems",
  errorRow: (row: number, field: string | null, message: string): string =>
    field === null ? `Row ${String(row)}: ${message}` : `Row ${String(row)}, ${field}: ${message}`,
  moreErrors: (count: number): string => `And ${count.toLocaleString("en")} more in the report.`,
  downloadReport: "Download the problems",
  retry: "Try again",
  backToMapping: "Back to the columns",
  done: "Done",
  announceCommitted: (count: number): string => `Imported ${count.toLocaleString("en")} ${count === 1 ? "record" : "records"}`,
};
