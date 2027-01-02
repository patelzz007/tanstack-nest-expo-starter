// The ExcelJS adapter against the real ExcelJS: what the domain's workbook model says is what the file holds, and
// what a file holds is what the reader gives back. Spec 11.4: an arbitrary typed table survives export and import
// through a real XLSX file.

import {
  buildWorkbook,
  createTableDocument,
  DEFAULT_IMPORT_LIMITS,
  guardFormulaText,
  memoryFileSource,
  withoutXmlUnsafeCharacters,
  workbookImportParser,
  xlsxExportWriter,
  type ColumnValueType,
  type DocumentColumn,
  type DocumentValue,
  type TableDocument,
} from "@repo/ui-kit-logic";
import ExcelJS from "exceljs";
import * as fc from "fast-check";

import { createExcelJsWorkbookReader, createExcelJsWorkbookWriter, loadExcelJs, type ExcelJsLoader } from "../exceljs-workbook";

const ISSUED = Date.UTC(2026, 11, 31, 17, 30, 15, 250);

/** A column of the test documents. */
function column(id: string, type: ColumnValueType, formulas = false): DocumentColumn {
  return { id, header: id.toUpperCase(), type, widthHint: id === "name" ? 24 : null, formulas };
}

/** A data row. */
function dataRow(id: string, values: readonly DocumentValue[], depth = 0): TableDocument["rows"][number] {
  return { kind: "data", id, depth, cells: values.map((value: DocumentValue) => ({ value, text: "" })) };
}

/** The invoices document: header groups, a group with a subtotal, every type, a formula column and totals. */
function invoicesDocument(): TableDocument {
  return createTableDocument({
    title: "Invoices",
    columns: [
      column("name", "text"),
      column("amount", "number"),
      column("paid", "boolean"),
      column("issued", "date"),
      column("calc", "number", true),
    ],
    headerGroups: [
      [
        { label: "Who", span: 1 },
        { label: "Money", span: 2 },
        { label: "When", span: 2 },
      ],
    ],
    rows: [
      { kind: "group", label: "Region A", depth: 0, cells: [] },
      dataRow(
        "1",
        [
          { kind: "text", text: '=HYPERLINK("x")' },
          { kind: "number", number: 120.5 },
          { kind: "boolean", boolean: true },
          { kind: "date", epochMs: ISSUED },
          { kind: "formula", formula: "B4*2", result: { kind: "number", number: 241 } },
        ],
        1,
      ),
      dataRow(
        "2",
        [
          { kind: "text", text: "Zeta" },
          { kind: "empty" },
          { kind: "boolean", boolean: false },
          { kind: "empty" },
          { kind: "formula", formula: "B5*2", result: { kind: "empty" } },
        ],
        1,
      ),
      {
        kind: "subtotal",
        label: "Subtotal",
        depth: 0,
        cells: [
          { value: { kind: "empty" }, text: "" },
          { value: { kind: "number", number: 120.5 }, text: "" },
        ],
      },
    ],
    totals: {
      label: "Total",
      cells: [
        { value: { kind: "empty" }, text: "" },
        { value: { kind: "number", number: 120.5 }, text: "" },
      ],
    },
  }).document;
}

/** Loads bytes into a real ExcelJS workbook. */
async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(new Uint8Array(bytes).buffer);
  return workbook;
}

/** The first worksheet of a workbook. */
function firstSheet(workbook: ExcelJS.Workbook): ExcelJS.Worksheet {
  const sheet = workbook.worksheets.at(0);
  if (sheet === undefined) {
    throw new Error("The workbook has no sheet.");
  }
  return sheet;
}

const OPTIONS = { values: "raw", formulas: "keep", timeZone: "Asia/Kuala_Lumpur" } satisfies {
  values: "raw";
  formulas: "keep";
  timeZone: string;
};

describe("createExcelJsWorkbookWriter", () => {
  it("writes a real XLSX: several sheets, typed cells, formulas only where marked, widths, header style, merges, outline", async () => {
    const { workbook } = buildWorkbook(
      [{ document: invoicesDocument() }, { name: "Invoices", document: invoicesDocument() }],
      OPTIONS,
    );
    const bytes = await createExcelJsWorkbookWriter().write(workbook);
    expect([...bytes.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);

    const read = await loadWorkbook(bytes);
    expect(read.worksheets.map((sheet) => sheet.name)).toEqual(["Invoices", "Invoices (2)"]);
    const sheet = firstSheet(read);
    expect(sheet.views.at(0)).toMatchObject({ state: "frozen", ySplit: 2 });
    expect(sheet.getColumn(1).width).toBe(24);
    expect(sheet.getCell("B1").isMerged).toBe(true);
    expect(sheet.getCell("A2").font).toMatchObject({ bold: true });
    expect(sheet.getCell("A2").fill).toMatchObject({ type: "pattern", fgColor: { argb: "FFF2F2F2" } });
    expect(sheet.getRow(3).font).toMatchObject({ bold: true });
    expect(sheet.getRow(6).font).toMatchObject({ italic: true });
    expect(sheet.getRow(7).font).toMatchObject({ bold: true });
    expect(sheet.getRow(4).outlineLevel).toBe(1);
    expect(sheet.getCell("A4").value).toBe('\'=HYPERLINK("x")');
    expect(sheet.getCell("B4").value).toBe(120.5);
    expect(sheet.getCell("C4").value).toBe(true);
    expect(sheet.getCell("D4").numFmt).toBe("yyyy-mm-dd hh:mm:ss");
    expect(sheet.getCell("D4").value).toEqual(new Date(Date.UTC(2027, 0, 1, 1, 30, 15, 250)));
    expect(sheet.getCell("E4").value).toEqual({ formula: "B4*2", result: 241 });
    expect(sheet.getCell("E5").value).toEqual({ formula: "B5*2" });
    expect(sheet.getCell("B5").value).toBeNull();
  });

  it("writes formulas as their values when the export says so", async () => {
    const { workbook } = buildWorkbook([{ document: invoicesDocument() }], { ...OPTIONS, formulas: "values" });
    const sheet = firstSheet(await loadWorkbook(await createExcelJsWorkbookWriter().write(workbook)));
    expect(sheet.getCell("E4").value).toBe(241);
  });

  it("caps outline levels at Excel's seven and leaves sheets without a header unfrozen", async () => {
    const bytes = await createExcelJsWorkbookWriter().write({
      sheets: [
        {
          name: "Deep",
          columnWidths: [null],
          rows: [{ style: "body", outlineLevel: 12, cells: [{ kind: "text", text: "x" }] }],
          merges: [],
          frozenRows: 0,
          dateFormat: "yyyy-mm-dd",
        },
      ],
    });
    const sheet = firstSheet(await loadWorkbook(bytes));
    expect(sheet.getRow(1).outlineLevel).toBe(7);
    expect(sheet.views).not.toEqual(expect.arrayContaining([expect.objectContaining({ state: "frozen" })]));
  });

  it("is the XLSX export writer's workbook writer", async () => {
    const written = await xlsxExportWriter(createExcelJsWorkbookWriter()).write(invoicesDocument(), OPTIONS);
    expect(written.bytes.byteLength).toBeGreaterThan(1000);
  });

  it("stops when cancelled before, during or after loading ExcelJS", async () => {
    const { workbook } = buildWorkbook([{ document: invoicesDocument() }], OPTIONS);
    await expect(createExcelJsWorkbookWriter().write(workbook, AbortSignal.abort())).rejects.toThrow(
      "The workbook was cancelled.",
    );
    const controller = new AbortController();
    const abortingLoad: ExcelJsLoader = async () => {
      controller.abort();
      return loadExcelJs();
    };
    await expect(createExcelJsWorkbookWriter(abortingLoad).write(workbook, controller.signal)).rejects.toThrow("cancelled");
    const late = new AbortController();
    const abortsOnWrite: ExcelJsLoader = async () => {
      const WorkbookClass = await loadExcelJs();
      return class extends WorkbookClass {
        /** A workbook that cancels the export once its bytes are written. */
        public constructor() {
          super();
          const writeBuffer = this.xlsx.writeBuffer.bind(this.xlsx);
          this.xlsx.writeBuffer = async (options?: Partial<ExcelJS.XlsxWriteOptions>): Promise<ExcelJS.Buffer> => {
            const buffer = await writeBuffer(options);
            late.abort();
            return buffer;
          };
        }
      };
    };
    await expect(createExcelJsWorkbookWriter(abortsOnWrite).write(workbook, late.signal)).rejects.toThrow("cancelled");
  });
});

describe("createExcelJsWorkbookReader", () => {
  it("reads typed cells, formulas with their results, and merged ranges as one cell", async () => {
    const { workbook } = buildWorkbook([{ document: invoicesDocument() }], OPTIONS);
    const read = await createExcelJsWorkbookReader().read(await createExcelJsWorkbookWriter().write(workbook));
    const [sheet] = read.sheets;
    expect(sheet?.name).toBe("Invoices");
    expect(sheet?.rows.at(0)).toEqual([
      { kind: "text", text: "Who" },
      { kind: "text", text: "Money" },
      { kind: "empty" },
      { kind: "text", text: "When" },
      { kind: "empty" },
    ]);
    expect(sheet?.rows.at(3)?.slice(1)).toEqual([
      { kind: "number", number: 120.5 },
      { kind: "boolean", boolean: true },
      { kind: "date", serial: expect.closeTo(46_388.062_676_5, 6) },
      { kind: "formula", formula: "B4*2", result: 241 },
    ]);
    expect(sheet?.rows.at(4)?.at(4)).toEqual({ kind: "formula", formula: "B5*2", result: null });
  });

  it("reads rich text, hyperlinks, errors, shared formulas and date results", async () => {
    const source = new ExcelJS.Workbook();
    const sheet = source.addWorksheet("Odd");
    sheet.getCell("A1").value = { richText: [{ text: "Bold" }, { text: " plain" }] };
    sheet.getCell("B1").value = { text: "Site", hyperlink: "https://example.com" };
    sheet.getCell("C1").value = { error: "#N/A" };
    sheet.getCell("D1").value = { formula: "TODAY()", result: new Date(Date.UTC(2027, 0, 1)) };
    sheet.getCell("E1").value = { formula: "1/0", result: { error: "#DIV/0!" } };
    sheet.getCell("A2").value = 1;
    sheet.getCell("B2").value = { formula: "A2+1", result: 2 };
    sheet.getCell("C2").value = { sharedFormula: "B2", result: 3 };
    const bytes = new Uint8Array(await source.xlsx.writeBuffer());

    const read = await createExcelJsWorkbookReader().read(bytes);
    expect(read.sheets.at(0)?.rows).toEqual([
      [
        { kind: "text", text: "Bold plain" },
        { kind: "text", text: "Site" },
        { kind: "text", text: "#N/A" },
        { kind: "formula", formula: "TODAY()", result: 46_388 },
        { kind: "formula", formula: "1/0", result: null },
      ],
      [
        { kind: "number", number: 1 },
        { kind: "formula", formula: "A2+1", result: 2 },
        { kind: "formula", formula: "B2+1", result: 3 },
        { kind: "empty" },
        { kind: "empty" },
      ],
    ]);
  });

  it("refuses bytes that are not a workbook, and stops when cancelled", async () => {
    await expect(createExcelJsWorkbookReader().read(new TextEncoder().encode("not a zip"))).rejects.toThrow();
    await expect(createExcelJsWorkbookReader().read(new Uint8Array(0), AbortSignal.abort())).rejects.toThrow("cancelled");
    const { workbook } = buildWorkbook([{ document: invoicesDocument() }], OPTIONS);
    const bytes = await createExcelJsWorkbookWriter().write(workbook);
    const controller = new AbortController();
    const abortingLoad: ExcelJsLoader = async () => {
      controller.abort();
      return loadExcelJs();
    };
    await expect(createExcelJsWorkbookReader(abortingLoad).read(bytes, controller.signal)).rejects.toThrow("cancelled");
  });
});

const FIRST_INSTANT = Date.UTC(1900, 0, 2);
const LAST_INSTANT = Date.UTC(9999, 11, 30);

/** An arbitrary value of a column of `type`, or empty. */
function valueOf(type: ColumnValueType): fc.Arbitrary<DocumentValue> {
  const empty = fc.constant<DocumentValue>({ kind: "empty" });
  switch (type) {
    case "text": {
      return fc.oneof(
        empty,
        fc.string({ minLength: 1, maxLength: 8 }).map((text: string): DocumentValue => ({ kind: "text", text })),
      );
    }
    case "number": {
      return fc.oneof(
        empty,
        fc
          .double({ noNaN: true, noDefaultInfinity: true })
          .map((number: number): DocumentValue => ({ kind: "number", number: number === 0 ? 0 : number })),
      );
    }
    case "boolean": {
      return fc.oneof(
        empty,
        fc.boolean().map((boolean: boolean): DocumentValue => ({ kind: "boolean", boolean })),
      );
    }
    case "date": {
      return fc.oneof(
        empty,
        fc
          .integer({ min: FIRST_INSTANT, max: LAST_INSTANT })
          .map((epochMs: number): DocumentValue => ({ kind: "date", epochMs })),
      );
    }
  }
}

/** What a real XLSX keeps of a value: text cleaned and guarded (and blank text is empty), the rest unchanged. */
function kept(value: DocumentValue): DocumentValue {
  if (value.kind !== "text") {
    return value;
  }
  const text = guardFormulaText(withoutXmlUnsafeCharacters(value.text));
  return text.length === 0 ? { kind: "empty" } : { kind: "text", text };
}

describe("export then import through a real XLSX file", () => {
  it("preserves arbitrary typed tables", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc
          .array(fc.constantFrom<ColumnValueType>("text", "number", "boolean", "date"), { minLength: 1, maxLength: 4 })
          .chain((types) => fc.tuple(fc.constant(types), fc.array(fc.tuple(...types.map(valueOf)), { maxLength: 6 }))),
        async ([types, rows]) => {
          const document = createTableDocument({
            title: "Round trip",
            columns: types.map((type: ColumnValueType, index: number) => column(`c${String(index)}`, type)),
            rows: rows.map((values, index: number) => dataRow(`r${String(index)}`, values)),
          }).document;
          const written = await xlsxExportWriter(createExcelJsWorkbookWriter()).write(document, OPTIONS);
          const parsed = await workbookImportParser(createExcelJsWorkbookReader()).parse(
            memoryFileSource(written.bytes, "r.xlsx", ""),
            {
              limits: DEFAULT_IMPORT_LIMITS,
              timeZone: OPTIONS.timeZone,
            },
          );
          const expected = rows
            .map((values) => values.map(kept))
            .filter((values) => values.some((value) => value.kind !== "empty"));
          expect(parsed.ok && parsed.table.rows.map((row) => row.cells)).toEqual(expected);
        },
      ),
      { numRuns: 25 },
    );
  });
});
