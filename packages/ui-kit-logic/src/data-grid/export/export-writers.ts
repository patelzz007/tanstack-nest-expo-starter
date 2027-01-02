// The built-in export writers, each a `TableExportWriter`: JSON (pure), XLSX (the workbook model, written by a
// `WorkbookWriter` adapter) and PDF (the PDF layout, drawn by a `PdfRenderer` adapter, with the zero-dependency text
// PDF as the fallback when the renderer cannot load). The CSV module adds its writer through the same port.

import { PDF_MEDIA_TYPE } from "../../pdf/pdf-file";
import { buildTextPdf } from "../../pdf/text-pdf";
import type { ExportWriteOptions, PdfRenderer, TableExportWriter, WorkbookWriter, WrittenBytes } from "../ports/export-ports";
import { writeJsonTable } from "./json-format";
import { layoutTextPages, tableDocumentToPdfLayout } from "./pdf-layout";
import type { TableDocument } from "./table-document";
import { buildWorkbook } from "./workbook-model";

/** The media type of an XLSX file. */
export const XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
/** The media type of a JSON file. */
export const JSON_MEDIA_TYPE = "application/json";

/** UTF-8 bytes of `text`. */
function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** The JSON writer: the versioned envelope of `json-format.ts`, as UTF-8. */
export function jsonExportWriter(): TableExportWriter {
  return {
    format: "json",
    mediaType: JSON_MEDIA_TYPE,
    extension: "json",
    write: (document: TableDocument, options: ExportWriteOptions): Promise<WrittenBytes> =>
      Promise.resolve({ bytes: utf8(writeJsonTable(document, options)), warnings: [] }),
  };
}

/** The XLSX writer: one sheet named after the document, written by `workbookWriter` (ExcelJS on the web). */
export function xlsxExportWriter(workbookWriter: WorkbookWriter): TableExportWriter {
  return {
    format: "xlsx",
    mediaType: XLSX_MEDIA_TYPE,
    extension: "xlsx",
    write: async (document: TableDocument, options: ExportWriteOptions, signal?: AbortSignal): Promise<WrittenBytes> => {
      const { workbook, warnings } = buildWorkbook([{ document }], options);
      return { bytes: await workbookWriter.write(workbook, signal), warnings };
    },
  };
}

/** Why the renderer's failure is only a warning: the text PDF still gives the person their data. */
function rendererFailureMessage(error: Error): string {
  return `The PDF renderer could not run (${error.message}), so a plain-text PDF was written instead.`;
}

/**
 * The PDF writer: the layout drawn by `renderer` (jsPDF and jspdf-autotable). When the renderer fails — it is loaded
 * on demand, so a network or bundling failure is possible — the plain-text `buildTextPdf` writes the same rows, ASCII
 * only, and a warning says so. An abort is not a failure: it is passed on.
 */
export function pdfExportWriter(renderer: PdfRenderer): TableExportWriter {
  return {
    format: "pdf",
    mediaType: PDF_MEDIA_TYPE,
    extension: "pdf",
    write: async (document: TableDocument, options: ExportWriteOptions, signal?: AbortSignal): Promise<WrittenBytes> => {
      const layout = tableDocumentToPdfLayout(document, options);
      try {
        return await renderer.render(layout, signal);
      } catch (error) {
        if (signal?.aborted === true) {
          throw error;
        }
        const reason = error instanceof Error ? error : new Error(String(error));
        return {
          bytes: utf8(buildTextPdf(layoutTextPages(layout))),
          warnings: [{ code: "pdf-text-fallback", message: rendererFailureMessage(reason) }],
        };
      }
    },
  };
}
