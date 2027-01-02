import { describe, expect, it } from "vite-plus/test";

import { hasPdfHeader } from "../../../pdf/pdf-file";
import type { ExportWriteOptions, PdfRenderer, WorkbookWriter } from "../../ports/export-ports";
import { JSON_MEDIA_TYPE, jsonExportWriter, pdfExportWriter, XLSX_MEDIA_TYPE, xlsxExportWriter } from "../export-writers";
import { JsonTableDocumentSchema } from "../json-format";
import type { PdfTableLayout } from "../pdf-layout";
import { createTableDocument, type TableDocument } from "../table-document";
import type { WorkbookDocument } from "../workbook-model";

const OPTIONS: ExportWriteOptions = { values: "raw", formulas: "values", timeZone: "UTC" };

/** A one-row document with a formula-like text. */
function document(): TableDocument {
  return createTableDocument({
    title: "Data",
    columns: [{ id: "a", header: "A", type: "text", widthHint: null, formulas: false }],
    rows: [{ kind: "data", id: "r", depth: 0, cells: [{ value: { kind: "text", text: "=1" }, text: "=1" }] }],
  }).document;
}

describe("jsonExportWriter", () => {
  it("writes the JSON envelope as UTF-8", async () => {
    const writer = jsonExportWriter();
    expect([writer.format, writer.mediaType, writer.extension]).toEqual(["json", JSON_MEDIA_TYPE, "json"]);
    const { bytes } = await writer.write(document(), OPTIONS);
    expect(JsonTableDocumentSchema.parse(JSON.parse(new TextDecoder().decode(bytes))).rows).toHaveLength(1);
  });
});

describe("xlsxExportWriter", () => {
  it("hands the guarded workbook model to the workbook writer", async () => {
    const written: WorkbookDocument[] = [];
    const workbookWriter: WorkbookWriter = {
      write: (workbook: WorkbookDocument) => {
        written.push(workbook);
        return Promise.resolve(new Uint8Array([1, 2]));
      },
    };
    const writer = xlsxExportWriter(workbookWriter);
    expect([writer.format, writer.mediaType, writer.extension]).toEqual(["xlsx", XLSX_MEDIA_TYPE, "xlsx"]);
    const result = await writer.write(document(), OPTIONS);
    expect(result.bytes).toEqual(new Uint8Array([1, 2]));
    expect(written.at(0)?.sheets.at(0)?.name).toBe("Data");
    expect(written.at(0)?.sheets.at(0)?.rows.at(1)?.cells).toEqual([{ kind: "text", text: "'=1" }]);
  });
});

describe("pdfExportWriter", () => {
  it("draws the layout with the renderer", async () => {
    const layouts: PdfTableLayout[] = [];
    const renderer: PdfRenderer = {
      render: (layout: PdfTableLayout) => {
        layouts.push(layout);
        return Promise.resolve({ bytes: new Uint8Array([9]), warnings: [{ code: "w", message: "m" }] });
      },
    };
    const writer = pdfExportWriter(renderer);
    expect([writer.format, writer.extension]).toEqual(["pdf", "pdf"]);
    expect(await writer.write(document(), OPTIONS)).toEqual({
      bytes: new Uint8Array([9]),
      warnings: [{ code: "w", message: "m" }],
    });
    expect(layouts.at(0)?.body.at(0)?.cells.at(0)?.text).toBe("=1");
  });

  it("falls back to the plain-text PDF when the renderer cannot run", async () => {
    const failing: PdfRenderer = { render: () => Promise.reject(new Error("chunk failed to load")) };
    const result = await pdfExportWriter(failing).write(document(), OPTIONS);
    expect(hasPdfHeader(result.bytes)).toBe(true);
    expect(new TextDecoder().decode(result.bytes)).toContain("(=1) Tj");
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: "pdf-text-fallback", message: expect.stringContaining("chunk failed") }),
    ]);
    const thrower: PdfRenderer = { render: () => Promise.reject("plain string") };
    expect((await pdfExportWriter(thrower).write(document(), OPTIONS)).warnings.at(0)?.message).toContain("plain string");
  });

  it("passes an abort on instead of falling back", async () => {
    const controller = new AbortController();
    controller.abort();
    const aborted: PdfRenderer = { render: () => Promise.reject(new Error("cancelled")) };
    await expect(pdfExportWriter(aborted).write(document(), OPTIONS, controller.signal)).rejects.toThrow("cancelled");
  });
});
