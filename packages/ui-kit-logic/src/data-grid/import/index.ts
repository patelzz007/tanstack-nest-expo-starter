/**
 * The import side of the grid's import and export engine: content sniffing, the limits, the JSON and XLSX parsers,
 * type inference, column mapping, row validation with the consumer's Zod schema, duplicate detection, the error
 * report and the pipeline (the preview query and the run-import command). Framework-free; the CSV module plugs in
 * as the `text` parser, and the browser adapters (file reading, the Web Worker, ExcelJS) sit behind `../ports/`.
 */
export {
  assertUniqueFieldIds,
  checkMapping,
  normalizedName,
  suggestMapping,
  type ImportField,
  type ImportMapping,
  type ImportMappingEntry,
  type MappingIssue,
  type ResolvedMapping,
} from "./column-mapping";
export { buildImportErrorReport, DEFAULT_ERROR_REPORT_LABELS, type ErrorReportLabels } from "./error-report";
export { claimedContent, claimMismatchWarning, SNIFF_BYTES, sniffContent, type SniffedContent } from "./file-sniff";
export {
  DEFAULT_PREVIEW_ROWS,
  parseImportFile,
  previewImport,
  retryImport,
  runImport,
  type ImportPreview,
  type ImportResult,
  type ParseImportOptions,
  type ParseImportResult,
  type PendingCommit,
  type PreviewOptions,
  type RunImportCommand,
} from "./import-pipeline";
export { jsonImportParser, parseJsonTable } from "./json-import";
export { textImportParser } from "./text-import";
export {
  DEFAULT_IMPORT_LIMITS,
  DEFAULT_IMPORT_MAX_BYTES,
  DEFAULT_IMPORT_MAX_COLUMNS,
  DEFAULT_IMPORT_MAX_ROWS,
  fallbackHeader,
  ImportContentKindSchema,
  ImportLimitsSchema,
  limitBreach,
  ParsedTableSchema,
  uniqueHeaders,
  type ImportContentKind,
  type ImportLimits,
  type ImportLimitsInput,
  type ParsedRow,
  type ParsedTable,
} from "./parsed-table";
export {
  coerceCell,
  DEFAULT_VALIDATION_BATCH,
  importKey,
  validateRows,
  type Coercion,
  type ImportDefinition,
  type ImportScalar,
  type RowError,
  type ValidationOptions,
  type ValidationResult,
} from "./row-validation";
export {
  IMPORT_CANCELLED,
  memoryFileSource,
  readSourceBytes,
  SOURCE_CHUNK_BYTES,
  tooLarge,
  type SourceBytes,
} from "./source-bytes";
export {
  inferColumnType,
  INFERENCE_SAMPLE_SIZE,
  parseBooleanText,
  parseInstantText,
  parseLocaleNumber,
  POINT_DECIMAL,
  type InferenceOptions,
  type NumberFormat,
} from "./type-inference";
export { sheetTable, workbookImportParser, type WorkbookImportOptions } from "./workbook-import";
