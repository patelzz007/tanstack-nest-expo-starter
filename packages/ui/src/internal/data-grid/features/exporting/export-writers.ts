// The writers an export uses, one per format, loaded when a file of that format is first asked for. CSV and JSON are
// small and part of the kit's domain; XLSX (ExcelJS) and PDF (jsPDF) are large, so their adapters are imported only
// then (answer 40, ADR-0042), keeping them out of a grid's first load. A loader is a port, so a test or an app can
// give its own.

import {
  csvExportWriter,
  type ExportFormat,
  jsonExportWriter,
  pdfExportWriter,
  type TableExportWriter,
  xlsxExportWriter,
} from "@repo/ui-kit-logic";

/** Loads the writer of one format. */
export type ExportWriterLoader = () => Promise<TableExportWriter>;

/** A loader per format. */
export type ExportWriterLoaders = Readonly<Record<ExportFormat, ExportWriterLoader>>;

/** The XLSX writer over ExcelJS, whose adapter (and ExcelJS itself) load on demand. */
async function loadXlsxWriter(): Promise<TableExportWriter> {
  const { createExcelJsWorkbookWriter } = await import("../../adapters/xlsx/exceljs-workbook");
  return xlsxExportWriter(createExcelJsWorkbookWriter());
}

/** The PDF writer over jsPDF, from its own entry so the phone never bundles it. */
async function loadPdfWriter(): Promise<TableExportWriter> {
  const { createTablePdfRenderer } = await import("@repo/ui-kit-logic/table-pdf");
  return pdfExportWriter(createTablePdfRenderer());
}

/** The kit's writers: CSV and JSON at once, XLSX and PDF on demand. */
export const DEFAULT_EXPORT_WRITER_LOADERS: ExportWriterLoaders = {
  csv: (): Promise<TableExportWriter> => Promise.resolve(csvExportWriter()),
  json: (): Promise<TableExportWriter> => Promise.resolve(jsonExportWriter()),
  xlsx: loadXlsxWriter,
  pdf: loadPdfWriter,
};
