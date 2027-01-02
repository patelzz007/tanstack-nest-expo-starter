import { describe, expect, it } from "vite-plus/test";

import { JsonTableDocumentSchema, writeJsonTable } from "../../export/json-format";
import { buildImportErrorReport, DEFAULT_ERROR_REPORT_LABELS } from "../error-report";
import type { RowError } from "../row-validation";
import { parsedTable } from "./import-fixtures";

const TABLE = parsedTable(
  ["Email", "Age"],
  [
    ["ada@example.com", "x"],
    ["=cmd()", 3],
  ],
);

const ERRORS: readonly RowError[] = [
  { sourceRow: 2, fieldId: "age", code: "not-a-number", message: '"x" is not a number.' },
  { sourceRow: 3, fieldId: null, code: "duplicate-key", message: "Row 2 has the same key." },
  { sourceRow: 99, fieldId: null, code: "rejected", message: "Refused by the server." },
];

describe("buildImportErrorReport", () => {
  it("lists each error with its row, field, problem and message, then the row's original values", () => {
    const report = buildImportErrorReport(TABLE, ERRORS);
    expect(report.title).toBe(DEFAULT_ERROR_REPORT_LABELS.title);
    expect(report.columns.map((column) => column.header)).toEqual(["Row", "Field", "Problem", "Message", "Email", "Age"]);
    expect(report.rows.map((row) => row.cells.map((cell) => cell.text))).toEqual([
      ["2", "age", "not-a-number", '"x" is not a number.', "ada@example.com", "x"],
      ["3", "", "duplicate-key", "Row 2 has the same key.", "=cmd()", "3"],
      ["99", "", "rejected", "Refused by the server.", "", ""],
    ]);
  });

  it("is a table document any export writer can write, in the consumer's language", () => {
    const report = buildImportErrorReport(TABLE, ERRORS.slice(0, 1), {
      title: "Ralat import",
      row: "Baris",
      field: "Medan",
      problem: "Masalah",
      message: "Mesej",
    });
    const json = JsonTableDocumentSchema.parse(JSON.parse(writeJsonTable(report, { values: "raw", formulas: "values" })));
    expect(json.title).toBe("Ralat import");
    expect(json.columns.map((column) => column.header).slice(0, 4)).toEqual(["Baris", "Medan", "Masalah", "Mesej"]);
    expect(json.rows.at(0)?.values).toMatchObject({ "error-row": 2, "error-field": "age", "source-2": "x" });
  });
});
