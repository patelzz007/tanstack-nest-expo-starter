import { describe, expect, it } from "vite-plus/test";

import { epochToExcelSerial } from "../../export/excel-dates";
import type { ReadWorkbook, ReadWorkbookSheet, WorkbookCell } from "../../export/workbook-model";
import type { WorkbookReader } from "../../ports/import-ports";
import { DEFAULT_IMPORT_LIMITS } from "../parsed-table";
import { memoryFileSource } from "../source-bytes";
import { sheetTable, workbookImportParser } from "../workbook-import";
import { PARSE_CONTEXT } from "./import-fixtures";

const EMPTY: WorkbookCell = { kind: "empty" };

/** A text cell. */
function text(value: string): WorkbookCell {
  return { kind: "text", text: value };
}

/** A reader that answers with a fixed workbook, or throws. */
function fixedReader(workbook: ReadWorkbook | Error): WorkbookReader {
  return {
    read: (): Promise<ReadWorkbook> => (workbook instanceof Error ? Promise.reject(workbook) : Promise.resolve(workbook)),
  };
}

/** A source with a ZIP signature (the reader is faked, so the rest does not matter). */
const XLSX_SOURCE = memoryFileSource(Uint8Array.from([0x50, 0x4b, 0x03, 0x04]), "book.xlsx", "");

const KL_NOON = Date.UTC(2027, 0, 1, 4);

const SHEET: ReadWorkbookSheet = {
  name: "Data",
  rows: [
    [],
    [
      text("Name"),
      text(" "),
      { kind: "number", number: 2027 },
      { kind: "boolean", boolean: true },
      { kind: "date", serial: 1 },
      text("Name"),
    ],
    [EMPTY, text("")],
    [
      text("Ada"),
      { kind: "number", number: 36 },
      { kind: "boolean", boolean: false },
      { kind: "date", serial: epochToExcelSerial(KL_NOON, "Asia/Kuala_Lumpur") ?? 0 },
      { kind: "formula", formula: "A4&B4", result: "Ada36" },
    ],
    [
      { kind: "formula", formula: "1/0", result: null },
      { kind: "formula", formula: "TRUE()", result: true },
      { kind: "formula", formula: "2*3", result: 6 },
      { kind: "date", serial: 99_999_999 },
    ],
  ],
};

describe("sheetTable", () => {
  it("takes the first non-empty row as the header, numbers rows as the sheet does, and pads short rows", () => {
    const { table, warnings } = sheetTable(SHEET, "Asia/Kuala_Lumpur");
    expect(table.headers).toEqual(["Name", "Column 2", "2027", "true", "Column 5", "Name (2)"]);
    expect(table.rows.map((row) => row.sourceRow)).toEqual([4, 5]);
    expect(table.rows.at(0)?.cells).toEqual([
      { kind: "text", text: "Ada" },
      { kind: "number", number: 36 },
      { kind: "boolean", boolean: false },
      { kind: "date", epochMs: KL_NOON },
      { kind: "formula", formula: "A4&B4", result: { kind: "text", text: "Ada36" } },
      { kind: "empty" },
    ]);
    expect(table.rows.at(1)?.cells.slice(0, 4)).toEqual([
      { kind: "formula", formula: "1/0", result: { kind: "empty" } },
      { kind: "formula", formula: "TRUE()", result: { kind: "boolean", boolean: true } },
      { kind: "formula", formula: "2*3", result: { kind: "number", number: 6 } },
      { kind: "empty" },
    ]);
    expect(warnings.map((warning) => warning.code)).toEqual(["headers-renamed", "date-out-of-range"]);
  });

  it("starts at the given header row, leaving the rows above out", () => {
    const grouped: ReadWorkbookSheet = {
      name: "S",
      rows: [[text("Money"), EMPTY], [text("Amount"), text("Paid")], [{ kind: "number", number: 1 }]],
    };
    const { table } = sheetTable(grouped, "UTC", 2);
    expect(table.headers).toEqual(["Amount", "Paid"]);
    expect(table.rows).toEqual([{ sourceRow: 3, cells: [{ kind: "number", number: 1 }, { kind: "empty" }] }]);
    expect(sheetTable(grouped, "UTC", 9).table.headers).toEqual([]);
  });

  it("reads an empty sheet as no columns and no rows", () => {
    expect(sheetTable({ name: "S", rows: [] }, "UTC")).toEqual({
      table: { headers: [], keys: [], columnTypes: [], rows: [] },
      warnings: [],
    });
  });
});

describe("workbookImportParser", () => {
  it("parses the first sheet, or the one named", async () => {
    const other: ReadWorkbookSheet = { name: "Other", rows: [[text("X")], [text("1")]] };
    const first = await workbookImportParser(fixedReader({ sheets: [other, SHEET] })).parse(XLSX_SOURCE, PARSE_CONTEXT);
    expect(first.ok && first.table.headers).toEqual(["X"]);
    const named = await workbookImportParser(fixedReader({ sheets: [other, SHEET] }), { sheet: "data", headerRow: 4 }).parse(
      XLSX_SOURCE,
      PARSE_CONTEXT,
    );
    expect(named.ok && named.table.headers.at(0)).toBe("Ada");
    expect(workbookImportParser(fixedReader({ sheets: [] })).kind).toBe("xlsx");
  });

  it("reports a missing sheet, an unreadable workbook, a file over the byte limit and too many rows", async () => {
    expect(await workbookImportParser(fixedReader({ sheets: [] })).parse(XLSX_SOURCE, PARSE_CONTEXT)).toMatchObject({
      ok: false,
      error: { code: "no-worksheet" },
    });
    expect(
      await workbookImportParser(fixedReader({ sheets: [SHEET] }), { sheet: "Nope" }).parse(XLSX_SOURCE, PARSE_CONTEXT),
    ).toMatchObject({
      ok: false,
      error: { code: "no-worksheet" },
    });
    expect(await workbookImportParser(fixedReader(new Error("bad zip"))).parse(XLSX_SOURCE, PARSE_CONTEXT)).toEqual({
      ok: false,
      error: { code: "invalid-workbook", message: "The workbook could not be read (bad zip)." },
    });
    const limits = { ...DEFAULT_IMPORT_LIMITS, maxBytes: 2 };
    expect(
      await workbookImportParser(fixedReader({ sheets: [SHEET] })).parse(XLSX_SOURCE, { ...PARSE_CONTEXT, limits }),
    ).toMatchObject({
      ok: false,
      error: { code: "too-large" },
    });
    const fewRows = { ...PARSE_CONTEXT, limits: { ...DEFAULT_IMPORT_LIMITS, maxRows: 1 } };
    expect(await workbookImportParser(fixedReader({ sheets: [SHEET] })).parse(XLSX_SOURCE, fewRows)).toMatchObject({
      ok: false,
      error: { code: "too-many-rows" },
    });
    const twoRows: ReadWorkbookSheet = { name: "S", rows: [[text("H")], [text("1")], [text("2")]] };
    expect(await workbookImportParser(fixedReader({ sheets: [twoRows] })).parse(XLSX_SOURCE, fewRows)).toMatchObject({
      ok: false,
      error: { code: "too-many-rows" },
    });
    const narrow = { ...PARSE_CONTEXT, limits: { ...DEFAULT_IMPORT_LIMITS, maxColumns: 1 } };
    expect(await workbookImportParser(fixedReader({ sheets: [SHEET] })).parse(XLSX_SOURCE, narrow)).toMatchObject({
      ok: false,
      error: { code: "too-many-columns" },
    });
  });

  it("explains a reader that throws something other than an Error", async () => {
    const throwsText: WorkbookReader = { read: (): Promise<ReadWorkbook> => Promise.reject("corrupt") };
    expect(await workbookImportParser(throwsText).parse(XLSX_SOURCE, PARSE_CONTEXT)).toMatchObject({
      error: { message: "The workbook could not be read (corrupt)." },
    });
  });
});
