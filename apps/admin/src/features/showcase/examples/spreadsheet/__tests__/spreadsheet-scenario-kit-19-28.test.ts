import { describe, expect, it } from "vite-plus/test";

import {
  datasetWorkbook,
  hintFormat,
  recordColumns,
  sheetInput,
  sheetOf,
  workbookRecordId,
  workbookSheets,
} from "@/features/showcase/examples/spreadsheet/spreadsheet-scenario-kit-19-28";
import type { SampleColumnHint, SampleWorkbook } from "@/features/showcase/sample-data/data-grid";

/** A two-sheet workbook: a number, a text, an empty input and a formula that reads the other sheet. */
const WORKBOOK: SampleWorkbook = {
  sheets: [
    { id: "s1", name: "Plan", rowIds: ["r1", "r2"], columnIds: ["label", "amount"] },
    { id: "s2", name: "Rates", rowIds: ["x"], columnIds: ["rate"] },
  ],
  cells: [
    { cell: { sheetId: "s1", rowId: "r1", columnId: "label" }, input: { kind: "text", value: "Rent" } },
    { cell: { sheetId: "s1", rowId: "r1", columnId: "amount" }, input: { kind: "number", value: 12.5 } },
    { cell: { sheetId: "s1", rowId: "r2", columnId: "label" }, input: { kind: "empty" } },
    { cell: { sheetId: "s1", rowId: "r2", columnId: "amount" }, input: { kind: "formula", text: "=B1*Rates!A1" } },
  ],
  names: [],
  checks: [],
};

describe("the workbook scenarios' sheet kit", () => {
  it("reads each sheet's cells in order, formulas as their text, and knows which columns hold formulas", () => {
    const [plan, rates] = workbookSheets(WORKBOOK);
    expect(plan?.records.map((record) => [workbookRecordId(record), [...record.values]])).toEqual([
      [
        "r1",
        [
          ["label", "Rent"],
          ["amount", 12.5],
        ],
      ],
      [
        "r2",
        [
          ["label", null],
          ["amount", "=B1*Rates!A1"],
        ],
      ],
    ]);
    expect([...(plan?.formulaColumns ?? [])]).toEqual(["amount"]);
    expect(rates?.records).toEqual([{ id: "x", values: new Map() }]);
    expect(rates?.formulaColumns.size).toBe(0);
  });

  it("makes the records' columns and the other sheets, headed by their specs or else their ids", () => {
    const sheets = workbookSheets(WORKBOOK);
    const columns = recordColumns(sheetOf(sheets, "s1"), new Map([["amount", { header: "Amount", type: "number" }]]));
    expect(columns.map((column) => [column.header, column.formulas, column.pin])).toEqual([
      ["label", false, "start"],
      ["Amount", true, undefined],
    ]);
    const [first] = sheetOf(sheets, "s1").records;
    expect(first === undefined ? null : columns.map((column) => column.accessor(first, { rowNumber: 1 }))).toEqual([
      "Rent",
      12.5,
    ]);
    const rates = sheetInput(sheetOf(sheets, "s2"), new Map([["rate", { header: "Rate", readOnly: true }]]));
    expect(rates.columns.map((column) => [column.label, column.readOnly, column.type])).toEqual([["Rate", true, "general"]]);
    expect(rates.rows).toEqual([{ rowId: "x", values: [{ columnId: "rate", value: null }] }]);
    expect(sheetInput(sheetOf(sheets, "s1"), new Map()).columns.map((column) => column.label)).toEqual(["label", "amount"]);
  });

  it("finds a sheet, a dataset's workbook and a hint's format, and fails loudly on a missing one", () => {
    expect(() => sheetOf(workbookSheets(WORKBOOK), "nope")).toThrow('The workbook has no sheet "nope".');
    expect(datasetWorkbook({ workbook: () => WORKBOOK })).toBe(WORKBOOK);
    expect(() => datasetWorkbook({ workbook: null })).toThrow("The dataset has no workbook.");
    const hints: SampleColumnHint[] = [
      { id: "amount", header: "Amount", renderer: "currency", format: { type: "text" }, editable: false },
    ];
    expect(hintFormat(hints, "amount")).toEqual({ type: "text" });
    expect(hintFormat(hints, "other")).toBeUndefined();
  });
});
