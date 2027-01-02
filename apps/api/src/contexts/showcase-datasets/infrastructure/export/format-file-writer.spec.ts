import ExcelJS from "exceljs";
import { describe, expect, it } from "vite-plus/test";

import type { DatasetExportCell, DatasetExportFile, DatasetExportSheet } from "../../application/ports/showcase-datasets.js";
import { excelSerial } from "./excel-serial.js";
import { exportFileName } from "./export-file-name.js";
import { FormatFileWriter } from "./format-file-writer.js";
import { drawableText } from "./pdf-file.js";
import { sheetName } from "./xlsx-file.js";

/** 2027-01-31 08:30:00 in Kuala Lumpur (UTC+8). */
const DUE_MS = Date.UTC(2027, 0, 31, 0, 30);

/** A sheet of invoices: text, money, an instant, a boolean, and text that starts like a formula. */
function sheetOf(count: number): DatasetExportSheet {
  const rows = Array.from({ length: count }, (_: undefined, index: number): readonly DatasetExportCell[] => [
    { text: `INV-${String(index + 1)}`, value: `INV-${String(index + 1)}` },
    { text: String(1000 + index), value: 1000 + index },
    { text: "2027-01-31T08:30:00.000+08:00", value: DUE_MS },
    { text: "true", value: true },
    { text: index === 0 ? "=HYPERLINK(1)" : "", value: index === 0 ? "=HYPERLINK(1)" : null },
  ]);
  return {
    columns: [
      { header: "Invoice", kind: "text", currency: null },
      { header: "Balance", kind: "number", currency: "MYR" },
      { header: "Due", kind: "instant", currency: null },
      { header: "Paid", kind: "boolean", currency: null },
      { header: "Note", kind: "text", currency: null },
    ],
    rows,
  };
}

/** The bytes of a written file. */
function bytesOf(file: DatasetExportFile): Uint8Array {
  if (file.content.kind !== "bytes") throw new Error("The file is text");
  return file.content.bytes;
}

/** The text of a written file. */
function textOf(file: DatasetExportFile): string {
  if (file.content.kind !== "text") throw new Error("The file is bytes");
  return [...file.content.chunks].join("");
}

const writer = new FormatFileWriter();
const OPTIONS = { title: "Invoices", timeZone: "Asia/Kuala_Lumpur" };

describe("FormatFileWriter", () => {
  it("writes CSV as text chunks, the texts of the cells, guarded", async () => {
    const file = await writer.write(sheetOf(2), { ...OPTIONS, format: "csv" });

    expect(file).toMatchObject({ mediaType: "text/csv", fileName: "Invoices.csv" });
    expect(textOf(file)).toBe(
      "\uFEFFInvoice,Balance,Due,Paid,Note\r\nINV-1,1000,2027-01-31T08:30:00.000+08:00,true,'=HYPERLINK(1)\r\nINV-2,1001,2027-01-31T08:30:00.000+08:00,true,\r\n",
    );
  });

  it("writes a workbook whose one sheet reads back with the headings, numbers, dates and booleans", async () => {
    const file = await writer.write(sheetOf(60), { ...OPTIONS, format: "xlsx" });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(bytesOf(file)).buffer);
    const [sheet] = workbook.worksheets;

    expect(file).toMatchObject({
      mediaType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileName: "Invoices.xlsx",
    });
    expect(sheet?.name).toBe("Invoices");
    expect(sheet?.rowCount).toBe(61);
    expect(sheet?.getRow(1).values).toEqual([undefined, "Invoice", "Balance", "Due", "Paid", "Note"]);
    expect(sheet?.getRow(1).font).toMatchObject({ bold: true });
    expect(sheet?.views).toMatchObject([{ state: "frozen", ySplit: 1 }]);
    const first = sheet?.getRow(2);
    expect(first?.getCell(1).value).toBe("INV-1");
    expect(first?.getCell(2).value).toBe(1000);
    // A date comes back as the wall clock in UTC fields, as a spreadsheet's dates have no zone.
    expect(first?.getCell(3).value).toEqual(new Date(Date.UTC(2027, 0, 31, 8, 30)));
    expect(first?.getCell(3).numFmt).toBe("yyyy-mm-dd hh:mm:ss");
    expect(first?.getCell(4).value).toBe(true);
    expect(first?.getCell(5).value).toBe("'=HYPERLINK(1)");
    expect(sheet?.getRow(3).getCell(5).value).toBeNull();
    expect(sheet?.getRow(61).getCell(1).value).toBe("INV-60");
  });

  it("writes a PDF of pages, landscape past six columns, with the rows across as many pages as they need", async () => {
    const few = bytesOf(await writer.write(sheetOf(3), { ...OPTIONS, format: "pdf" }));
    const many = await writer.write(sheetOf(200), { ...OPTIONS, format: "pdf" });
    const text = new TextDecoder("latin1").decode(bytesOf(many));

    expect(many).toMatchObject({ mediaType: "application/pdf", fileName: "Invoices.pdf" });
    expect(new TextDecoder("latin1").decode(few.slice(0, 5))).toBe("%PDF-");
    expect(text.match(/\/Type \/Page\b/gu)?.length).toBeGreaterThan(1);
    const wide: DatasetExportSheet = {
      columns: Array.from({ length: 7 }, () => ({ header: "C", kind: "text", currency: null })),
      rows: [],
    };
    const landscape = new TextDecoder("latin1").decode(bytesOf(await writer.write(wide, { ...OPTIONS, format: "pdf" })));
    expect(landscape).toMatch(/\/MediaBox \[0 0 841\.8\d* 595\.2\d*\]/u);
  });

  it("writes a cell of an empty row as nothing, past its last cell", async () => {
    const short: DatasetExportSheet = { ...sheetOf(0), rows: [[{ text: "only", value: "only" }]] };
    const file = await writer.write(short, { ...OPTIONS, format: "xlsx" });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(bytesOf(file)).buffer);

    expect(workbook.worksheets.at(0)?.getRow(2).values).toEqual([undefined, "only"]);
    const pdf = new TextDecoder("latin1").decode(bytesOf(await writer.write(short, { ...OPTIONS, format: "pdf" })));
    expect(pdf.startsWith("%PDF-")).toBe(true);
  });
});

describe("the pieces of an export file", () => {
  it("name the file in safe ASCII, or export", () => {
    expect(exportFileName("Q3: sales / ringgit", "xlsx")).toBe("Q3 sales ringgit.xlsx");
    expect(exportFileName("...hidden", "pdf")).toBe("hidden.pdf");
    expect(exportFileName("売上", "csv")).toBe("export.csv");
  });

  it("name the sheet as a spreadsheet allows", () => {
    expect(sheetName("Invoices [2027]: all")).toBe("Invoices  2027   all");
    expect(sheetName("a".repeat(40))).toHaveLength(31);
    expect(sheetName("[]")).toBe("Export");
  });

  it("draw only what the built-in font can, tabs as spaces", () => {
    expect(drawableText("Café\t€5 — ok")).toBe("Café €5 — ok");
    expect(drawableText("売上\r\nx\ry")).toBe("??\nx\ny");
  });

  it("write an instant as the wall clock's serial, and none outside a spreadsheet's years", () => {
    expect(excelSerial(Date.UTC(1970, 0, 1), "UTC")).toBe(25_569);
    expect(excelSerial(Date.UTC(2027, 0, 1, 12), "Asia/Kuala_Lumpur")).toBeCloseTo(46_388 + 20 / 24, 9);
    expect(excelSerial(Date.UTC(1970, 0, 1, 0, 0, 0, 500), "UTC")).toBeCloseTo(25_569 + 0.5 / 86_400, 12);
    expect(excelSerial(Date.UTC(1800, 0, 1), "UTC")).toBeNull();
  });

  it("write an instant outside a spreadsheet's years as its text", async () => {
    const old: DatasetExportSheet = {
      columns: [{ header: "At", kind: "instant", currency: null }],
      rows: [[{ text: "1800-01-01T00:00:00.000Z", value: Date.UTC(1800, 0, 1) }]],
    };
    const file = await writer.write(old, { ...OPTIONS, format: "xlsx" });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(bytesOf(file)).buffer);

    expect(workbook.worksheets.at(0)?.getRow(2).getCell(1).value).toBe("1800-01-01T00:00:00.000Z");
  });
});
