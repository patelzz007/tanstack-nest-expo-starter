import { describe, expect, it } from "vite-plus/test";

import type { DocumentValue } from "../document-value";
import {
  createTableDocument,
  type DocumentCell,
  type DocumentColumn,
  type TableDocument,
  type TableDocumentInput,
} from "../table-document";
import {
  buildWorkbook,
  DEFAULT_WORKBOOK_DATE_FORMAT,
  MAX_WORKBOOK_TEXT_LENGTH,
  tableDocumentToSheet,
  workbookSheetName,
  type WorkbookSheetOptions,
} from "../workbook-model";

const RAW: WorkbookSheetOptions = { values: "raw", formulas: "keep", timeZone: "UTC" };

/** A cell of `value` whose text is `text`. */
function cell(value: DocumentValue, text = ""): DocumentCell {
  return { value, text };
}

const FORMULA_COLUMN: DocumentColumn = { id: "f", header: "Formula", type: "number", widthHint: 14, formulas: true };
const PLAIN_COLUMN: DocumentColumn = { id: "p", header: "=Header", type: "text", widthHint: null, formulas: false };

/** A document of the two columns and `rows`' cells. */
function document(rows: readonly (readonly DocumentCell[])[], extra: Partial<TableDocumentInput> = {}): TableDocument {
  return createTableDocument({
    title: "Sheet",
    columns: [FORMULA_COLUMN, PLAIN_COLUMN],
    rows: rows.map((cells, index) => ({ kind: "data", id: `r${String(index)}`, depth: 0, cells })),
    ...extra,
  }).document;
}

describe("tableDocumentToSheet: cells", () => {
  it("writes typed cells, dates as serials in the chosen zone", () => {
    const { sheet, warnings } = tableDocumentToSheet(
      document([
        [cell({ kind: "number", number: -5 }), cell({ kind: "boolean", boolean: true })],
        [cell({ kind: "date", epochMs: Date.UTC(2027, 0, 1) }), cell({ kind: "empty" })],
      ]),
      "Data",
      { ...RAW, timeZone: "Asia/Kuala_Lumpur" },
    );
    expect(sheet.rows.at(1)).toEqual({
      style: "body",
      outlineLevel: 0,
      cells: [
        { kind: "number", number: -5 },
        { kind: "boolean", boolean: true },
      ],
    });
    const dateRow = sheet.rows.at(2)?.cells;
    expect(dateRow?.at(1)).toEqual({ kind: "empty" });
    const date = dateRow?.at(0);
    expect(date?.kind === "date" ? date.serial : 0).toBeCloseTo(46_388 + 8 / 24, 9);
    expect(sheet.dateFormat).toBe(DEFAULT_WORKBOOK_DATE_FORMAT);
    expect(warnings).toEqual([]);
  });

  it("guards text cells against formula injection, cleans XML-unsafe characters and caps the length", () => {
    const long = `${"a".repeat(MAX_WORKBOOK_TEXT_LENGTH - 1)}😀`;
    const { sheet, warnings } = tableDocumentToSheet(
      document([
        [cell({ kind: "text", text: "=1+1" }), cell({ kind: "text", text: "ok\u0000" })],
        [cell({ kind: "text", text: long }), cell({ kind: "text", text: "-5x" })],
      ]),
      "Data",
      RAW,
    );
    expect(sheet.rows.at(0)?.cells).toEqual([
      { kind: "text", text: "Formula" },
      { kind: "text", text: "'=Header" },
    ]);
    expect(sheet.rows.at(1)?.cells).toEqual([
      { kind: "text", text: "'=1+1" },
      { kind: "text", text: "ok" },
    ]);
    const capped = sheet.rows.at(2)?.cells.at(0);
    expect(capped).toEqual({ kind: "text", text: "a".repeat(MAX_WORKBOOK_TEXT_LENGTH - 1) });
    expect(sheet.rows.at(2)?.cells.at(1)).toEqual({ kind: "text", text: "'-5x" });
    const plainNumber = tableDocumentToSheet(document([[cell({ kind: "text", text: "-5" })]]), "S", RAW);
    expect(plainNumber.sheet.rows.at(1)?.cells.at(0)).toEqual({ kind: "text", text: "-5" });
    expect(warnings).toEqual([expect.objectContaining({ code: "text-truncated" })]);
    const plainLong = tableDocumentToSheet(
      document([[cell({ kind: "text", text: "b".repeat(MAX_WORKBOOK_TEXT_LENGTH + 5) })]]),
      "S",
      RAW,
    );
    expect(plainLong.sheet.rows.at(1)?.cells.at(0)).toEqual({ kind: "text", text: "b".repeat(MAX_WORKBOOK_TEXT_LENGTH) });
  });

  it("writes a formula as a formula only in a formula column, when formulas are kept and the formula is safe", () => {
    const formula: DocumentValue = { kind: "formula", formula: "SUM(A1:A2)", result: { kind: "number", number: 3 } };
    const unsafe: DocumentValue = { kind: "formula", formula: 'WEBSERVICE("http://x")', result: { kind: "empty" } };
    const kept = tableDocumentToSheet(
      document([
        [cell(formula), cell(formula)],
        [cell(unsafe), cell({ kind: "empty" })],
      ]),
      "S",
      RAW,
    );
    expect(kept.sheet.rows.at(1)?.cells).toEqual([
      { kind: "formula", formula: "SUM(A1:A2)", result: 3 },
      { kind: "number", number: 3 },
    ]);
    expect(kept.sheet.rows.at(2)?.cells.at(0)).toEqual({ kind: "text", text: '\'=WEBSERVICE("http://x")' });
    expect(kept.warnings).toEqual([expect.objectContaining({ code: "formula-unsafe" })]);
    const values = tableDocumentToSheet(document([[cell(formula), cell(formula)]]), "S", { ...RAW, formulas: "values" });
    expect(values.sheet.rows.at(1)?.cells.at(0)).toEqual({ kind: "number", number: 3 });
  });

  it("caches every kind of formula result, dates as serials", () => {
    const results: DocumentValue[] = [
      { kind: "formula", formula: "A1", result: { kind: "empty" } },
      { kind: "formula", formula: "A1", result: { kind: "text", text: "x\u0001" } },
      { kind: "formula", formula: "A1", result: { kind: "boolean", boolean: false } },
      { kind: "formula", formula: "A1", result: { kind: "date", epochMs: Date.UTC(1970, 0, 1) } },
    ];
    const { sheet } = tableDocumentToSheet(document(results.map((value) => [cell(value)])), "S", RAW);
    expect(sheet.rows.slice(1).map((row) => row.cells.at(0))).toEqual([
      { kind: "formula", formula: "A1", result: null },
      { kind: "formula", formula: "A1", result: "x" },
      { kind: "formula", formula: "A1", result: false },
      { kind: "formula", formula: "A1", result: 25_569 },
    ]);
  });

  it("writes dates outside 1900–9999 as ISO text, and formatted exports as text", () => {
    const early = tableDocumentToSheet(document([[cell({ kind: "date", epochMs: Date.UTC(1800, 0, 1) })]]), "S", RAW);
    expect(early.sheet.rows.at(1)?.cells.at(0)).toEqual({ kind: "text", text: "1800-01-01T00:00:00.000Z" });
    expect(early.warnings).toEqual([expect.objectContaining({ code: "date-out-of-range" })]);
    const formatted = tableDocumentToSheet(document([[cell({ kind: "number", number: 5 }, "RM 5.00")]]), "S", {
      ...RAW,
      values: "formatted",
    });
    expect(formatted.sheet.rows.at(1)?.cells.at(0)).toEqual({ kind: "text", text: "RM 5.00" });
  });
});

describe("tableDocumentToSheet: structure", () => {
  it("writes merged header groups, a frozen header row, styled group, subtotal and total rows with outline levels", () => {
    const { document: grouped } = createTableDocument({
      title: "Grouped",
      columns: [FORMULA_COLUMN, PLAIN_COLUMN, { ...PLAIN_COLUMN, id: "q", header: "Q" }],
      headerGroups: [
        [
          { label: "Both", span: 2 },
          { label: "", span: 1 },
        ],
      ],
      rows: [
        { kind: "group", label: "G", depth: 0, cells: [] },
        { kind: "data", id: "r", depth: 1, cells: [cell({ kind: "number", number: 1 })] },
        { kind: "subtotal", label: "G total", depth: 0, cells: [cell({ kind: "empty" }), cell({ kind: "number", number: 1 })] },
      ],
      totals: { label: "Total", cells: [cell({ kind: "empty" }), cell({ kind: "number", number: 1 })] },
    });
    const { sheet } = tableDocumentToSheet(grouped, "S", RAW);
    expect(sheet.merges).toEqual([{ row: 0, column: 0, columnSpan: 2 }]);
    expect(sheet.frozenRows).toBe(2);
    expect(sheet.columnWidths).toEqual([14, null, null]);
    expect(sheet.rows.map((row) => [row.style, row.outlineLevel])).toEqual([
      ["header-group", 0],
      ["header", 0],
      ["group", 0],
      ["body", 1],
      ["subtotal", 0],
      ["total", 0],
    ]);
    expect(sheet.rows.at(0)?.cells).toEqual([{ kind: "text", text: "Both" }, { kind: "empty" }, { kind: "text", text: "" }]);
    expect(sheet.rows.at(2)?.cells).toEqual([{ kind: "text", text: "G" }, { kind: "empty" }, { kind: "empty" }]);
    expect(sheet.rows.at(4)?.cells).toEqual([
      { kind: "text", text: "G total" },
      { kind: "number", number: 1 },
      { kind: "empty" },
    ]);
  });
});

describe("sheet names and workbooks", () => {
  it("makes sheet names safe and unique", () => {
    expect(workbookSheetName("Q1/Q2: [sales]?", new Set(), 0)).toBe("Q1 Q2 sales");
    expect(workbookSheetName("'quoted'", new Set(), 0)).toBe("quoted");
    expect(workbookSheetName("", new Set(), 2)).toBe("Sheet 3");
    expect(workbookSheetName("x".repeat(40), new Set(), 0)).toBe("x".repeat(31));
    expect(workbookSheetName("Data", new Set(["data", "data (2)"]), 0)).toBe("Data (3)");
    expect(workbookSheetName("y".repeat(31), new Set(["y".repeat(31)]), 0)).toBe(`${"y".repeat(27)} (2)`);
  });

  it("builds several sheets, named after their documents unless named", () => {
    const first = document([[cell({ kind: "text", text: "=x" })]]);
    const { workbook, warnings } = buildWorkbook(
      [{ document: first }, { name: "Sheet", document: first }, { name: "Pivot", document: first }],
      RAW,
    );
    expect(workbook.sheets.map((sheet) => sheet.name)).toEqual(["Sheet", "Sheet (2)", "Pivot"]);
    expect(warnings).toEqual([]);
  });
});
