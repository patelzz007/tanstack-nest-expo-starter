// What the import feature is given and what it decides from it (#51, spec §5.10). The consumer names its record's
// fields, its Zod schema and its committer (the application saves; the API validates again). Everything left out
// takes a default: the three formats parsed in the Web Worker, the limits of answer 49, the viewer's time zone, all
// or nothing when the committer can, and a browser download for the error report. Duplicate field ids throw, since
// they would key two fields as one; every other problem is a warning and a working default (ADR-0039).

import {
  assertUniqueFieldIds,
  createRuntimeGridTimeZoneSource,
  DEFAULT_ERROR_REPORT_LABELS,
  DEFAULT_IMPORT_LIMITS,
  type ErrorReportLabels,
  type FileSink,
  type GridWarning,
  gridWarning,
  type ImportCommitter,
  type ImportContentKind,
  type ImportField,
  type ImportLimits,
  type ImportLimitsInput,
  ImportLimitsSchema,
  type ImportRecordParser,
  type NumberFormat,
  POINT_DECIMAL,
} from "@repo/ui-kit-logic";
import { browserDownloadSink } from "@repo/ui/internal/data-grid/adapters/files/browser-files";
import { workerImportParser } from "@repo/ui/internal/data-grid/adapters/import/worker-import-parser";
import type { z } from "zod";

import { DEFAULT_IMPORTING_LABELS, type ImportingLabels } from "./importing-labels";

/** The formats an import takes when nobody says. */
export const DEFAULT_IMPORT_FORMATS: readonly ImportContentKind[] = ["text", "xlsx", "json"];

/** How the import feature behaves. */
export interface ImportingOptions<TRecord> {
  /** Validates one record, built with one key per field id. */
  readonly schema: z.ZodType<TRecord>;
  /** The record's fields: what a column of the file can fill. */
  readonly fields: readonly ImportField[];
  /** Saves the valid records; its application calls the API, which validates them again. */
  readonly onImport: ImportCommitter<TRecord>;
  /** The fields that together identify a record, so a repeated one is caught. */
  readonly keyFields?: readonly string[];
  /** The keys (`importKey`) of the records that exist already, read when an import runs. */
  readonly existingKeys?: () => ReadonlySet<string>;
  /** The size, row and column limits; 100 MB, 500,000 rows and 1,000 columns by default (answer 49). */
  readonly limits?: ImportLimitsInput;
  /** The formats the dialog takes; CSV and other delimited text, XLSX and JSON by default. */
  readonly formats?: readonly ImportContentKind[];
  /** What happens when some rows are invalid: save nothing (`atomic`) or the valid rows (`partial`). */
  readonly mode?: "atomic" | "partial";
  /** How numbers in text are written; a point and no grouping by default. */
  readonly number?: NumberFormat;
  /** The zone a date without one is read in; the viewer's own by default. */
  readonly timeZone?: string;
  /** The parsers, one per format; each format in the Web Worker by default. */
  readonly parsers?: readonly ImportRecordParser[];
  /** Where the error report goes; a browser download by default. */
  readonly sink?: FileSink;
  readonly labels?: Partial<ImportingLabels>;
  readonly errorReportLabels?: Partial<ErrorReportLabels>;
}

/** The import feature with every choice decided. */
export interface ImportingConfig<TRecord> {
  readonly schema: z.ZodType<TRecord>;
  readonly fields: readonly ImportField[];
  readonly committer: ImportCommitter<TRecord>;
  readonly keyFields: readonly string[];
  readonly existingKeys: () => ReadonlySet<string>;
  readonly limits: ImportLimits;
  readonly formats: readonly ImportContentKind[];
  readonly mode: "atomic" | "partial";
  readonly number: NumberFormat;
  /** The zone a date without one is read in, read when a file is. */
  readonly timeZone: () => string;
  readonly parsers: readonly ImportRecordParser[];
  /** Where the error report goes, made when one is downloaded (a browser download needs the page). */
  readonly sink: () => FileSink;
  readonly labels: ImportingLabels;
  readonly errorReportLabels: ErrorReportLabels;
}

/** No records exist yet, as far as the import knows. */
const NO_KEYS: ReadonlySet<string> = new Set<string>();

/** The parsers of each format, each in its own Web Worker, made when a file is read. */
export function workerImportParsers(): readonly ImportRecordParser[] {
  return [workerImportParser("text"), workerImportParser("xlsx"), workerImportParser("json")];
}

/** The key fields that name a field, with a warning for each that does not. */
function knownKeyFields(keyFields: readonly string[], fields: readonly ImportField[], warnings: GridWarning[]): string[] {
  const ids = new Set(fields.map((field: ImportField): string => field.id));
  return keyFields.filter((id: string): boolean => {
    if (ids.has(id)) return true;
    warnings.push(
      gridWarning("invalid-option", "importing.keyFields", `The key field "${id}" is not a field of the import; it is ignored`),
    );
    return false;
  });
}

/** The limits given, or the defaults with a warning when they are not limits. */
function limitsOf(limits: ImportLimitsInput | undefined, warnings: GridWarning[]): ImportLimits {
  const parsed = ImportLimitsSchema.safeParse(limits ?? {});
  if (parsed.success) return parsed.data;
  warnings.push(
    gridWarning("invalid-option", "importing.limits", "The import limits are not positive whole numbers; the defaults are used"),
  );
  return DEFAULT_IMPORT_LIMITS;
}

/** The formats to take: the ones given, or every format when none is. */
function formatsOf(formats: readonly ImportContentKind[] | undefined, warnings: GridWarning[]): readonly ImportContentKind[] {
  if (formats === undefined) return DEFAULT_IMPORT_FORMATS;
  if (formats.length > 0) return [...new Set(formats)];
  warnings.push(gridWarning("invalid-option", "importing.formats", "An import needs at least one format; every format is taken"));
  return DEFAULT_IMPORT_FORMATS;
}

/** The mode to start in: the one asked for when the committer allows it, else the valid rows. */
function modeOf(mode: "atomic" | "partial" | undefined, supportsAtomic: boolean, warnings: GridWarning[]): "atomic" | "partial" {
  if (!supportsAtomic) {
    if (mode === "atomic") {
      warnings.push(
        gridWarning("invalid-option", "importing.mode", "The committer cannot save all or nothing; the valid rows are saved"),
      );
    }
    return "partial";
  }
  return mode ?? "atomic";
}

/** The zone to read dates in: the one given, or the viewer's own at the time. */
function timeZoneOf(timeZone: string | undefined): () => string {
  if (timeZone !== undefined) return (): string => timeZone;
  const source = createRuntimeGridTimeZoneSource();
  return (): string => source.current();
}

/** The import feature's configuration, and what was wrong with its options. Duplicate field ids throw. */
export function resolveImportingOptions<TRecord>(options: ImportingOptions<TRecord>): {
  readonly config: ImportingConfig<TRecord>;
  readonly warnings: readonly GridWarning[];
} {
  assertUniqueFieldIds(options.fields);
  const warnings: GridWarning[] = [];
  const { sink } = options;
  const config: ImportingConfig<TRecord> = {
    schema: options.schema,
    fields: options.fields,
    committer: options.onImport,
    keyFields: knownKeyFields(options.keyFields ?? [], options.fields, warnings),
    existingKeys: options.existingKeys ?? ((): ReadonlySet<string> => NO_KEYS),
    limits: limitsOf(options.limits, warnings),
    formats: formatsOf(options.formats, warnings),
    mode: modeOf(options.mode, options.onImport.supportsAtomic, warnings),
    number: options.number ?? POINT_DECIMAL,
    timeZone: timeZoneOf(options.timeZone),
    parsers: options.parsers ?? workerImportParsers(),
    sink: sink === undefined ? (): FileSink => browserDownloadSink() : (): FileSink => sink,
    labels: { ...DEFAULT_IMPORTING_LABELS, ...options.labels },
    errorReportLabels: { ...DEFAULT_ERROR_REPORT_LABELS, ...options.errorReportLabels },
  };
  return { config, warnings };
}
